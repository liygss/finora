"""Ubah file unggahan menjadi jurnal, atau menjadi pengetahuan asisten kalau isinya bukan transaksi."""

import threading
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from sqlalchemy.orm import Session

from app.config.logging import get_logger
from app.database.database import SessionLocal
from app.database.models import DocumentChunk, JurnalUmum, StatusUpload, UploadedFile
from app.llm.embedding_service import EmbeddingUnavailableError, uses_qdrant_inference
from app.services.ingestion import qdrant_service
from app.services.ingestion.chunking import chunk_markdown, tebak_kategori
from app.services.ingestion.embedding import embed_chunks
from app.services.ingestion.file_loader import FileTidakTerbaca, LoadedDocument, load_file
from app.services.ingestion.jurnal_dari_tabel import ringkas_catatan, simpan_jurnal, susun_jurnal
from app.services.ingestion.markdown_generator import generate_markdown
from app.services.ingestion.normalizer import normalize_document, unescape_markdown
from app.services.ingestion.pdf_transactions import extract_transaction_dataframe

logger = get_logger(__name__)

CATATAN_DI_STATUS = 8
CATATAN_DI_TINJAUAN = 40


def pesan_gagal(exc: Exception) -> str:
    """Pesan untuk pengguna; rincian teknis (path, errno) hanya masuk log."""
    if isinstance(exc, FileTidakTerbaca):
        return str(exc)
    if isinstance(exc, OSError):
        return "Isi file tidak ditemukan. Unggah ulang file ini."
    if isinstance(exc, EmbeddingUnavailableError):
        return "Asisten masih menyiapkan model pencarian dokumen. Coba lagi beberapa menit lagi."
    return "File tidak bisa diproses. Periksa formatnya, lalu coba lagi."


def _ubah_status(db: Session, berkas: UploadedFile, status: StatusUpload, pesan: str | None = None) -> None:
    berkas.status = status
    berkas.error_message = pesan
    db.commit()


def _catat_gagal(db: Session, berkas: UploadedFile, exc: Exception) -> None:
    db.rollback()
    logger.exception("File '%s' gagal diproses", berkas.original_filename)
    _ubah_status(db, berkas, StatusUpload.FAILED, pesan_gagal(exc))


def baca_unggahan(berkas: UploadedFile) -> LoadedDocument:
    """Isi file dibaca dari database; salinan di disk hanya cadangan untuk file lama."""
    return load_file(berkas.file_bytes or berkas.stored_path, berkas.file_type)


def ambil_tabel_transaksi(dokumen: LoadedDocument) -> pd.DataFrame | None:
    """Indeks tabel adalah nomor baris yang ditunjukkan ke pengguna; judul kolom PDF dihitung sebagai baris 1."""
    if dokumen.file_type != "pdf":
        return dokumen.get_transaction_dataframe()
    tabel = extract_transaction_dataframe(dokumen)
    return None if tabel is None else tabel.set_axis(range(2, len(tabel) + 2))


def _ingest_markdown_text(
    db: Session, berkas: UploadedFile, markdown: str, kategori: str | None = None, pemilik: str | None = None
) -> None:
    """Simpan potongan teks ke Qdrant dan database. Tanpa `pemilik`, hanya pengunggah yang bisa mencarinya."""
    potongan = chunk_markdown(unescape_markdown(markdown))
    if not potongan:
        raise FileTidakTerbaca("Tidak ada teks yang bisa dibaca dari file ini.")

    isi = [p.content for p in potongan]
    diunggah = datetime.now(timezone.utc).isoformat()
    keterangan = [
        {
            "content": p.content,
            "heading": p.heading,
            "owner_id": pemilik or berkas.uploaded_by_id,
            "source_file_id": berkas.id,
            "source_filename": berkas.original_filename,
            "chunk_index": p.index,
            "category": kategori or tebak_kategori(berkas.original_filename),
            "uploaded_at": diunggah,
        }
        for p in potongan
    ]
    if uses_qdrant_inference():
        id_titik = qdrant_service.upsert_documents(isi, keterangan)
    else:
        id_titik = qdrant_service.upsert_chunks(embed_chunks(isi), keterangan)

    db.add_all(
        DocumentChunk(
            source_file_id=berkas.id,
            chunk_index=p.index,
            content=p.content,
            qdrant_point_id=titik,
            token_count=len(p.content.split()),
        )
        for p, titik in zip(potongan, id_titik)
    )
    db.commit()
    logger.info("%d potongan teks dari '%s' tersimpan.", len(potongan), berkas.original_filename)


def _ingest_dokumen(db: Session, berkas: UploadedFile, dokumen: LoadedDocument) -> None:
    judul = Path(berkas.original_filename).stem
    _ingest_markdown_text(db, berkas, generate_markdown(normalize_document(dokumen), judul))


def _rag_background(upload_id: str, dokumen: LoadedDocument) -> None:
    """Status tidak diubah: jurnalnya sudah tersimpan walau asisten gagal mempelajari isi file."""
    with SessionLocal() as db:
        berkas = db.get(UploadedFile, upload_id)
        if berkas is None:
            return
        try:
            _ingest_dokumen(db, berkas, dokumen)
        except Exception as exc:  # noqa: BLE001 - pelengkap, tidak boleh menjatuhkan thread
            logger.warning("Isi '%s' tidak masuk ke pengetahuan asisten: %s", berkas.original_filename, exc)


def tinjau_uploaded_file(db: Session, berkas: UploadedFile) -> tuple[list[JurnalUmum], list[str]] | None:
    """Jurnal yang akan terbentuk dari file, tanpa disimpan. None kalau file bukan data transaksi."""
    tabel = ambil_tabel_transaksi(baca_unggahan(berkas))
    if tabel is None:
        return None
    daftar_jurnal, catatan = susun_jurnal(db, tabel, berkas)
    return daftar_jurnal, ringkas_catatan(catatan, CATATAN_DI_TINJAUAN)


def process_uploaded_file(db: Session, berkas: UploadedFile) -> UploadedFile:
    try:
        _ubah_status(db, berkas, StatusUpload.PROCESSING)
        dokumen = baca_unggahan(berkas)
        tabel = ambil_tabel_transaksi(dokumen)
        if tabel is None:
            if dokumen.file_type == "pdf" and not "".join(dokumen.raw_text_pages).strip():
                raise FileTidakTerbaca(
                    "PDF ini berisi gambar hasil scan atau foto, jadi teksnya tidak bisa dibaca. "
                    "Untuk data transaksi, unggah CSV, Excel, atau PDF yang berisi teks."
                )
            _ingest_dokumen(db, berkas, dokumen)
            _ubah_status(db, berkas, StatusUpload.INGESTED)
            return berkas

        catatan = simpan_jurnal(db, tabel, berkas)
        pesan = "\n".join(ringkas_catatan(catatan, CATATAN_DI_STATUS)) or None
        _ubah_status(db, berkas, StatusUpload.POSTED, pesan)
    except Exception as exc:
        _catat_gagal(db, berkas, exc)
        raise

    threading.Thread(target=_rag_background, args=(berkas.id, dokumen), daemon=True).start()
    return berkas


def ingest_static_markdown(
    db: Session, berkas: UploadedFile, markdown: str, category: str | None = None
) -> UploadedFile:
    """Dokumen pengetahuan yang boleh dicari semua pengguna."""
    try:
        _ubah_status(db, berkas, StatusUpload.PROCESSING)
        _ingest_markdown_text(db, berkas, markdown, kategori=category, pemilik=qdrant_service.OWNER_PUBLIC)
        _ubah_status(db, berkas, StatusUpload.INGESTED)
    except Exception as exc:
        _catat_gagal(db, berkas, exc)
        raise
    return berkas

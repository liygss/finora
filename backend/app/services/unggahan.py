"""Simpan, tinjau, dan hapus file unggahan beserta jurnal yang terbentuk darinya."""

import uuid
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config.logging import get_logger
from app.config.settings import resolve_writable_dir, settings
from app.database.models import Akun, DocumentChunk, JurnalDetail, JurnalUmum, TutupBuku, UploadedFile
from app.schemas.upload_schema import JurnalTinjauan, TinjauanUploadResponse
from app.services.ingestion.ingestion_pipeline import tinjau_uploaded_file
from app.services.ingestion.qdrant_service import delete_by_source_file

logger = get_logger(__name__)


def simpan_ke_disk(isi: bytes, nama: str) -> str:
    """Salinan untuk aplikasi desktop. Di server read-only hasilnya "" dan file dibaca dari database."""
    try:
        folder = Path(resolve_writable_dir(settings.UPLOAD_DIR, "uploads"))
        folder.mkdir(parents=True, exist_ok=True)
        tujuan = folder / f"{uuid.uuid4()}_{Path(nama).name}"
        tujuan.write_bytes(isi)
    except OSError as exc:
        logger.warning("File tidak bisa disalin ke disk, isinya tetap ada di database: %s", exc)
        return ""
    return str(tujuan)


def lepas_isi(db: Session, berkas: UploadedFile) -> None:
    """Setelah diproses, isi file dibuang supaya database tidak menghabiskan kuota penyimpanan."""
    berkas.file_bytes = None
    db.commit()


def tinjau(db: Session, berkas: UploadedFile) -> TinjauanUploadResponse:
    hasil = tinjau_uploaded_file(db, berkas)
    if hasil is None:
        return TinjauanUploadResponse(berisi_transaksi=False)

    daftar_jurnal, baris_dilewati = hasil
    daftar_akun = db.query(Akun).filter(Akun.user_id == berkas.uploaded_by_id)
    nama_akun = {akun.id: f"{akun.kode_akun} {akun.nama_akun}" for akun in daftar_akun}
    return TinjauanUploadResponse(
        berisi_transaksi=True,
        jurnal=[
            JurnalTinjauan(
                no_bukti=jurnal.no_bukti,
                tanggal=jurnal.tanggal,
                deskripsi=jurnal.deskripsi,
                akun_debit=nama_akun[jurnal.detail[0].akun_id],
                akun_kredit=nama_akun[jurnal.detail[1].akun_id],
                jumlah=jurnal.detail[0].debit,
            )
            for jurnal in daftar_jurnal
        ],
        baris_dilewati=baris_dilewati,
    )


def jurnal_terkunci(db: Session, berkas: UploadedFile) -> JurnalUmum | None:
    return (
        db.query(JurnalUmum)
        .filter(JurnalUmum.sumber_upload_id == berkas.id, JurnalUmum.is_locked.is_(True))
        .first()
    )


def _hapus_jurnal(db: Session, syarat) -> None:
    id_jurnal = select(JurnalUmum.id).where(syarat)
    db.query(JurnalDetail).filter(JurnalDetail.jurnal_id.in_(id_jurnal)).delete(synchronize_session=False)
    db.query(JurnalUmum).filter(syarat).delete(synchronize_session=False)


def _hapus_berkas(db: Session, berkas: UploadedFile) -> None:
    try:
        delete_by_source_file(berkas.id)
    except Exception as exc:  # noqa: BLE001 - Qdrant mati tidak boleh menahan penghapusan data
        logger.warning("Potongan teks '%s' tidak terhapus dari Qdrant: %s", berkas.original_filename, exc)
    if berkas.stored_path:
        try:
            Path(berkas.stored_path).unlink(missing_ok=True)
        except OSError as exc:
            logger.warning("Salinan '%s' di disk tidak terhapus: %s", berkas.original_filename, exc)
    db.query(DocumentChunk).filter(DocumentChunk.source_file_id == berkas.id).delete(synchronize_session=False)
    db.delete(berkas)


def hapus(db: Session, berkas: UploadedFile) -> None:
    _hapus_jurnal(db, JurnalUmum.sumber_upload_id == berkas.id)
    _hapus_berkas(db, berkas)
    db.commit()


def kosongkan_pembukuan(db: Session, user_id: str) -> None:
    """Hapus semua jurnal dan file milik pengguna, termasuk tanda tutup buku supaya tahunnya bisa diisi lagi."""
    db.query(TutupBuku).filter(TutupBuku.user_id == user_id).delete(synchronize_session=False)
    _hapus_jurnal(db, JurnalUmum.created_by_id == user_id)
    for berkas in db.query(UploadedFile).filter(UploadedFile.uploaded_by_id == user_id).all():
        _hapus_berkas(db, berkas)
    db.commit()
    logger.warning("Pembukuan pengguna %s dikosongkan.", user_id)

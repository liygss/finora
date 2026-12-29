"""Ringkasan jurnal yang terbentuk dari satu file unggahan, untuk ditampilkan asisten."""

from collections import defaultdict

from sqlalchemy.orm import Session, joinedload

from app.database.models import DocumentChunk, JurnalDetail, JurnalUmum, UploadedFile
from app.schemas.chatbot_schema import FollowUpSuggestion, UploadResultResponse


def rangkum_unggahan(db: Session, berkas: UploadedFile) -> UploadResultResponse:
    daftar_jurnal = (
        db.query(JurnalUmum)
        .options(joinedload(JurnalUmum.detail).joinedload(JurnalDetail.akun))
        .filter(JurnalUmum.sumber_upload_id == berkas.id)
        .order_by(JurnalUmum.tanggal.asc())
        .all()
    )
    transaksi = [
        {
            "no_bukti": jurnal.no_bukti,
            "tanggal": jurnal.tanggal.isoformat(),
            "deskripsi": jurnal.deskripsi,
            "detail": [
                {"akun": d.akun.nama_akun, "debit": float(d.debit), "kredit": float(d.kredit)} for d in jurnal.detail
            ],
        }
        for jurnal in daftar_jurnal
    ]

    per_akun: dict[str, dict] = defaultdict(lambda: {"debit": 0.0, "kredit": 0.0, "count": 0})
    for baris in (baris for t in transaksi for baris in t["detail"]):
        akun = per_akun[baris["akun"]]
        akun["debit"] += baris["debit"]
        akun["kredit"] += baris["kredit"]
        akun["count"] += 1

    return UploadResultResponse(
        id=berkas.id,
        original_filename=berkas.original_filename,
        file_type=berkas.file_type,
        file_size_bytes=berkas.file_size_bytes,
        status=berkas.status.value,
        error_message=berkas.error_message,
        journal_count=len(transaksi),
        chunk_count=db.query(DocumentChunk).filter(DocumentChunk.source_file_id == berkas.id).count(),
        journal_total_debit=sum(akun["debit"] for akun in per_akun.values()),
        journal_total_kredit=sum(akun["kredit"] for akun in per_akun.values()),
        transactions=transaksi,
        account_breakdown=sorted(
            ({"nama_akun": nama, **akun} for nama, akun in per_akun.items()),
            key=lambda akun: akun["debit"] + akun["kredit"],
            reverse=True,
        ),
    )


def saran_pertanyaan(db: Session, berkas: UploadedFile) -> list[FollowUpSuggestion]:
    nama = berkas.original_filename
    saran = [
        FollowUpSuggestion(text=f"Jelaskan isi data dari {nama}", icon="FileText"),
        FollowUpSuggestion(text=f"Berapa total pemasukan dari {nama}?", icon="TrendingUp"),
        FollowUpSuggestion(text="Akun mana yang paling banyak transaksinya?", icon="Landmark"),
    ]
    if db.query(JurnalUmum).filter(JurnalUmum.sumber_upload_id == berkas.id).first() is None:
        return saran
    return saran + [
        FollowUpSuggestion(text="Bagaimana cara meningkatkan penjualan dari data ini?", icon="TrendingUp"),
        FollowUpSuggestion(text="Buatkan ringkasan keuangan dari data ini", icon="Wallet"),
        FollowUpSuggestion(text="Tunjukkan tren penjualan per kategori dalam grafik", icon="TrendingUp"),
        FollowUpSuggestion(text="Akun mana yang paling besar nilainya?", icon="Landmark"),
    ]

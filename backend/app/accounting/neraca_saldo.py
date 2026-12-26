"""Neraca Saldo (Trial Balance): saldo akhir setiap akun pada periode tertentu."""

from dataclasses import dataclass
from datetime import date

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.models import Akun, JenisJurnal, JurnalDetail, JurnalUmum


@dataclass
class NeracaSaldoBaris:
    kode_akun: str
    nama_akun: str
    kategori: str
    debit: float  # hanya diisi kalau saldo akhir akun ini di sisi debit
    kredit: float  # hanya diisi kalau saldo akhir akun ini di sisi kredit

    @property
    def saldo_debit(self) -> float:
        """Negatif kalau akun bersaldo kredit."""
        return self.debit - self.kredit

    @property
    def saldo_kredit(self) -> float:
        """Negatif kalau akun bersaldo debit."""
        return self.kredit - self.debit


@dataclass
class NeracaSaldo:
    tanggal_per: date | None
    baris: list[NeracaSaldoBaris]
    total_debit: float
    total_kredit: float

    @property
    def is_balance(self) -> bool:
        return self.total_debit == self.total_kredit


def get_neraca_saldo(
    db: Session,
    tanggal_per: date | None = None,
    *,
    user_id: str,
    tanggal_mulai: date | None = None,
    tanggal_akhir: date | None = None,
    upload_id: str | None = None,
    tanpa_penutup: bool = False,
) -> NeracaSaldo:
    """
    `tanpa_penutup` mengabaikan jurnal penutup, yang menolkan pendapatan dan beban
    setelah tutup buku. Laba rugi memerlukannya; neraca saldo tidak.

    Hasil disimpan di session karena satu request sering meminta kombinasi yang sama.
    """
    cache = db.info.setdefault("neraca_saldo_cache", {})
    key = (tanggal_per, user_id, tanggal_mulai, tanggal_akhir, upload_id, tanpa_penutup)
    if key in cache:
        return cache[key]

    query = (
        db.query(
            Akun.kode_akun,
            Akun.nama_akun,
            Akun.kategori,
            func.sum(JurnalDetail.debit),
            func.sum(JurnalDetail.kredit),
        )
        .join(JurnalDetail, JurnalDetail.akun_id == Akun.id)
        .join(JurnalUmum, JurnalUmum.id == JurnalDetail.jurnal_id)
        .filter(Akun.user_id == user_id, Akun.is_active.is_(True))
    )
    if upload_id:
        query = query.filter(JurnalUmum.sumber_upload_id == upload_id)
    if tanpa_penutup:
        query = query.filter(JurnalUmum.jenis != JenisJurnal.PENUTUP)
    if tanggal_mulai:
        query = query.filter(JurnalUmum.tanggal >= tanggal_mulai)
    batas_akhir = tanggal_akhir or tanggal_per
    if batas_akhir:
        query = query.filter(JurnalUmum.tanggal <= batas_akhir)
    rows = query.group_by(Akun.id, Akun.kode_akun, Akun.nama_akun, Akun.kategori).order_by(Akun.kode_akun)

    baris = []
    for kode_akun, nama_akun, kategori, jumlah_debit, jumlah_kredit in rows:
        if not jumlah_debit and not jumlah_kredit:
            continue
        selisih = round(float(jumlah_debit) - float(jumlah_kredit), 2)
        baris.append(
            NeracaSaldoBaris(kode_akun, nama_akun, kategori.value, debit=max(0.0, selisih), kredit=max(0.0, -selisih))
        )

    hasil = NeracaSaldo(
        tanggal_per=tanggal_per,
        baris=baris,
        total_debit=round(sum(b.debit for b in baris), 2),
        total_kredit=round(sum(b.kredit for b in baris), 2),
    )
    cache[key] = hasil
    return hasil

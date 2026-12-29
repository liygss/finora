"""Susun jurnal dari tabel transaksi (CSV, Excel, atau PDF berisi tabel).

Akun debit dan kredit diambil dari kolom akun kalau ada. Kalau tidak, ditebak dari arah uang (masuk atau
keluar) dan kata kunci di `knowledge/datasets/keyword_mapping.csv`.
"""

import csv
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path

import pandas as pd
from sqlalchemy.orm import Session

from app.accounting.akun import list_all_akun_aktif
from app.accounting.format import baca_nominal
from app.config.logging import get_logger
from app.config.settings import settings
from app.database.models import JenisJurnal, JurnalDetail, JurnalUmum, TutupBuku, UploadedFile
from app.services.ingestion.kolom_transaksi import (
    AKUN_DEBIT,
    AKUN_KREDIT,
    DEBIT,
    DESKRIPSI,
    JENIS,
    JUMLAH,
    KATEGORI,
    KREDIT,
    PEMASUKAN,
    PENGELUARAN,
    TANGGAL,
    NilaiTidakTerbaca,
    ada_nominal,
    baca_angka,
    baca_tanggal,
    kenali_kolom,
)

logger = get_logger(__name__)

KAS = "1-1000"
PASANGAN_PENYESUAIAN = ("5-2300", "1-1400")
AKUN_LAWAN_MASUK = {"modal": "3-1000", "pelunasan_piutang": "1-1200"}
AKUN_LAWAN_KELUAR = {
    "pembelian": "1-1300",
    "pembelian_aset": "1-1400",
    "pelunasan_utang": "2-1000",
    "prive": "3-2000",
    "pajak": "2-1200",
}

ARAH_DARI_JENIS = {
    **dict.fromkeys(
        ("masuk", "pemasukan", "pendapatan", "penerimaan", "income", "debit", "uang_masuk", "uang masuk", "in",
         "penjualan"),
        "masuk",
    ),
    **dict.fromkeys(
        ("keluar", "pengeluaran", "beban", "biaya", "expense", "out", "uang_keluar", "uang keluar", "pembayaran",
         "kredit", "cost", "beban operasional", "pembelian"),
        "keluar",
    ),
}
KATA_ARAH_KHUSUS = {
    "penyesuaian": ("penyesuaian", "adjust"),
    "modal": ("modal", "setoran"),
    "prive": ("prive", "ambil", "penarikan"),
}
KATA_MASUK = (
    "penjualan", "jual", "omzet", "pendapatan", "pemasukan", "penerimaan", "income", "revenue", "sales", "terima",
)
KATA_KELUAR = (
    "pembelian", "beban", "pengeluaran", "expense", "bayar", "belanja", "gaji", "sewa", "listrik", "pajak",
    "operasional", "cost", "hpp", "prive", "uang keluar",
)


class BarisDilewati(ValueError):
    pass


@dataclass(frozen=True)
class KataKunci:
    kata: str
    akun_debit: str
    akun_kredit: str


@lru_cache
def _daftar_kata_kunci() -> tuple[KataKunci, ...]:
    berkas = Path(settings.KNOWLEDGE_DIR) / "datasets" / "keyword_mapping.csv"
    if not berkas.exists():
        logger.warning("Daftar kata kunci tidak ditemukan di %s, akun ditebak dari kategori saja", berkas)
        return ()
    with open(berkas, encoding="utf-8") as isi:
        return tuple(
            KataKunci(
                baris["kata_kunci"].strip().lower(),
                baris["kemungkinan_akun_debit"].strip(),
                baris["kemungkinan_akun_kredit"].strip(),
            )
            for baris in csv.DictReader(isi)
        )


def _cari_kata_kunci(deskripsi: str) -> KataKunci | None:
    teks = deskripsi.lower()
    return next((kunci for kunci in _daftar_kata_kunci() if kunci.kata in teks), None)


def _arah_dari_teks(teks: str) -> str | None:
    if any(kata in teks for kata in KATA_MASUK):
        return "masuk"
    if any(kata in teks for kata in KATA_KELUAR):
        return "keluar"
    return None


def _arah_dari_jenis(jenis: str) -> str | None:
    if jenis in ARAH_DARI_JENIS:
        return ARAH_DARI_JENIS[jenis]
    khusus = next((arah for arah, daftar in KATA_ARAH_KHUSUS.items() if any(kata in jenis for kata in daftar)), None)
    return khusus or _arah_dari_teks(jenis)


def _pasangan_akun(arah: str, kategori: str, kunci: KataKunci | None) -> tuple[str, str]:
    """Kode akun debit dan kredit. Selain penyesuaian, salah satu sisinya selalu Kas."""
    if arah == "penyesuaian":
        return (kunci.akun_debit, kunci.akun_kredit) if kunci else PASANGAN_PENYESUAIAN
    if arah == "prive":
        return "3-2000", KAS
    if arah == "keluar":
        lawan = kunci.akun_debit if kunci else KAS
        return lawan if lawan != KAS else AKUN_LAWAN_KELUAR.get(kategori, "5-9000"), KAS
    lawan = kunci.akun_kredit if kunci else KAS
    if lawan == KAS:
        lawan = "3-1000" if arah == "modal" else AKUN_LAWAN_MASUK.get(kategori, "4-1000")
    return KAS, lawan


class _PenyusunJurnal:
    def __init__(self, db: Session, kolom: set[str], user_id: str, upload_id: str, nama_file: str) -> None:
        self.kolom = kolom
        # Mutasi rekening menulis uang masuk di kolom Kredit dan uang keluar di kolom Debit.
        self.kolom_masuk, self.kolom_keluar = (
            (KREDIT, DEBIT) if {DEBIT, KREDIT} <= kolom else (PEMASUKAN, PENGELUARAN)
        )
        self.user_id = user_id
        self.upload_id = upload_id
        self.awalan_bukti = f"AUTO-{nama_file[:6].upper()}-{upload_id[:8]}"
        self.akun = list_all_akun_aktif(db, user_id)
        self.id_akun = {akun.kode_akun: akun.id for akun in self.akun}
        self.tahun_ditutup = {tahun for (tahun,) in db.query(TutupBuku.tahun).filter(TutupBuku.user_id == user_id)}
        self.bukti_tersimpan = {
            bukti for (bukti,) in db.query(JurnalUmum.no_bukti).filter(JurnalUmum.sumber_upload_id == upload_id)
        }

    def susun(self, nomor: int, baris: dict) -> JurnalUmum | None:
        tanggal = self._tanggal(baris)
        nominal, arah_kolom = self._nominal(baris)
        if nominal == 0:
            return None
        no_bukti = f"{self.awalan_bukti}-{nomor:04d}"
        if no_bukti in self.bukti_tersimpan:
            raise BarisDilewati(f"No. bukti {no_bukti} sudah ada")

        deskripsi = self._teks(baris, DESKRIPSI) or "Transaksi"
        akun_debit, akun_kredit = self._akun(baris, deskripsi, arah_kolom, negatif=nominal < 0)
        for kode in (akun_debit, akun_kredit):
            if kode not in self.id_akun:
                raise BarisDilewati(f"Akun {kode} tidak ada di daftar akun")

        jurnal = JurnalUmum(
            no_bukti=no_bukti,
            tanggal=tanggal,
            deskripsi=deskripsi,
            jenis=JenisJurnal.UMUM,
            created_by_id=self.user_id,
            sumber_upload_id=self.upload_id,
        )
        jurnal.detail = [
            JurnalDetail(
                akun_id=self.id_akun[akun_debit], urutan=0, debit=abs(nominal), kredit=0, keterangan=deskripsi
            ),
            JurnalDetail(
                akun_id=self.id_akun[akun_kredit], urutan=1, debit=0, kredit=abs(nominal), keterangan=deskripsi
            ),
        ]
        return jurnal

    def _teks(self, baris: dict, kolom: str) -> str:
        nilai = baris.get(kolom)
        return "" if pd.isna(nilai) else str(nilai).strip()

    def _tanggal(self, baris: dict) -> date:
        tanggal = baca_tanggal(baris[TANGGAL])
        if tanggal.year in self.tahun_ditutup:
            raise BarisDilewati(f"Tanggal {tanggal} berada di tahun {tanggal.year} yang sudah ditutup (tutup buku)")
        return tanggal

    def _nominal(self, baris: dict) -> tuple[float, str | None]:
        """Nominal, dan arah uangnya kalau pemasukan dan pengeluaran ditulis di kolom terpisah."""
        if JUMLAH in self.kolom:
            return baca_angka(baris[JUMLAH]), None
        masuk = baca_nominal(baris[self.kolom_masuk]) or 0.0
        keluar = baca_nominal(baris[self.kolom_keluar]) or 0.0
        return max(masuk, keluar), "keluar" if keluar > masuk else "masuk"

    def _akun(self, baris: dict, deskripsi: str, arah_kolom: str | None, *, negatif: bool) -> tuple[str, str]:
        if {AKUN_DEBIT, AKUN_KREDIT} <= self.kolom:
            return self._kode_akun(baris, AKUN_DEBIT), self._kode_akun(baris, AKUN_KREDIT)
        kategori = self._teks(baris, KATEGORI).lower().replace(" ", "_")
        arah = self._arah(baris, f"{deskripsi} {kategori}".lower(), arah_kolom)
        if negatif and arah == "masuk":
            arah = "keluar"
        return _pasangan_akun(arah, kategori, _cari_kata_kunci(deskripsi))

    def _arah(self, baris: dict, teks: str, arah_kolom: str | None) -> str:
        arah_jenis = _arah_dari_jenis(self._teks(baris, JENIS).lower())
        if arah_jenis in KATA_ARAH_KHUSUS:
            return arah_jenis
        # Kolom Debit/Kredit bisa terbalik antara buku kas dan mutasi bank, jadi teks transaksi didahulukan.
        if arah_kolom and self.kolom_masuk == PEMASUKAN:
            return arah_kolom
        return arah_jenis or _arah_dari_teks(teks) or arah_kolom or "masuk"

    def _kode_akun(self, baris: dict, kolom: str) -> str:
        """Kode dari kode atau nama akun; nama yang tidak persis dicocokkan dengan nama terpendek yang mirip."""
        asli = self._teks(baris, kolom)
        dicari = asli.lower()
        for akun in self.akun:
            if dicari in (akun.kode_akun, akun.nama_akun.lower()):
                return akun.kode_akun
        mirip = [akun for akun in self.akun if dicari and _saling_memuat(dicari, akun.nama_akun.lower())]
        if not mirip:
            raise BarisDilewati(f"{kolom.replace('_', ' ').capitalize()} '{asli}' tidak ditemukan di daftar akun")
        return min(mirip, key=lambda akun: len(akun.nama_akun)).kode_akun


def _saling_memuat(a: str, b: str) -> bool:
    return a in b or b in a


def susun_jurnal(db: Session, tabel: pd.DataFrame, berkas: UploadedFile) -> tuple[list[JurnalUmum], list[str]]:
    """Jurnal yang belum disimpan, dan alasan untuk setiap baris yang dilewati."""
    tabel = kenali_kolom(tabel)
    kolom = set(tabel.columns)
    if TANGGAL not in kolom:
        return [], ["Kolom tanggal tidak ditemukan. Beri judul \"Tanggal\" pada kolomnya."]
    if not ada_nominal(kolom):
        return [], ["Kolom nominal tidak ditemukan. Beri judul \"Jumlah\" pada kolomnya."]

    penyusun = _PenyusunJurnal(
        db, kolom, berkas.uploaded_by_id, berkas.id, Path(berkas.original_filename).stem
    )
    daftar_jurnal, catatan = [], []
    for nomor, (nomor_baris, baris) in enumerate(zip(tabel.index, tabel.to_dict("records")), start=1):
        try:
            jurnal = penyusun.susun(nomor, baris)
        except (BarisDilewati, NilaiTidakTerbaca) as exc:
            catatan.append(f"Baris {nomor_baris}: {exc}, dilewati")
            continue
        if jurnal:
            daftar_jurnal.append(jurnal)

    return daftar_jurnal, catatan


def ringkas_catatan(catatan: list[str], maksimal: int) -> list[str]:
    sisa = len(catatan) - maksimal
    return [*catatan[:maksimal], f"dan {sisa} baris lagi"] if sisa > 0 else catatan


def simpan_jurnal(db: Session, tabel: pd.DataFrame, berkas: UploadedFile) -> list[str]:
    daftar_jurnal, catatan = susun_jurnal(db, tabel, berkas)
    db.add_all(daftar_jurnal)
    db.commit()
    logger.info("%d jurnal dibuat dari %d baris '%s'.", len(daftar_jurnal), len(tabel), berkas.original_filename)
    return catatan

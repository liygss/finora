"""Angka ringkasan dashboard: kas, pendapatan, beban, tren bulanan, dan produk."""

import re
from dataclasses import dataclass
from datetime import date

from sqlalchemy import extract, func
from sqlalchemy.orm import Session

from app.accounting.format import singkatan_bulan
from app.accounting.laporan_laba_rugi import get_laporan_laba_rugi
from app.accounting.neraca_saldo import NeracaSaldo, get_neraca_saldo
from app.database.models import Akun, JenisJurnal, JurnalDetail, JurnalUmum, KategoriAkun

KODE_AKUN_KAS = "1-1000"
KODE_AKUN_BANK = "1-1100"


@dataclass
class DashboardSummary:
    tanggal_per: date
    saldo_kas: float
    saldo_bank: float
    pendapatan_bulan_ini: float
    hpp_bulan_ini: float
    beban_bulan_ini: float  # termasuk HPP
    total_pendapatan_tahun_berjalan: float
    total_beban_tahun_berjalan: float
    jumlah_transaksi_bulan_ini: int

    @property
    def total_kas_dan_bank(self) -> float:
        return round(self.saldo_kas + self.saldo_bank, 2)

    @property
    def laba_rugi_bulan_ini(self) -> float:
        return round(self.pendapatan_bulan_ini - self.beban_bulan_ini, 2)

    @property
    def laba_rugi_tahun_berjalan(self) -> float:
        return round(self.total_pendapatan_tahun_berjalan - self.total_beban_tahun_berjalan, 2)

    @property
    def belum_ada_data(self) -> bool:
        return self.jumlah_transaksi_bulan_ini == 0 and self.total_kas_dan_bank == 0


def _saldo_akun(neraca_saldo: NeracaSaldo, kode_akun: str) -> float:
    return sum(baris.saldo_debit for baris in neraca_saldo.baris if baris.kode_akun == kode_akun)


def get_dashboard_summary(
    db: Session,
    tanggal_per: date | None = None,
    *,
    user_id: str,
    tanggal_mulai: date | None = None,
    upload_id: str | None = None,
) -> DashboardSummary:
    """Angka "bulan ini" dihitung sejak `tanggal_mulai` kalau pengguna memilih rentang sendiri."""
    tanggal_per = tanggal_per or date.today()
    awal_periode = tanggal_mulai or tanggal_per.replace(day=1)
    awal_tahun = tanggal_per.replace(month=1, day=1)
    lingkup = {"user_id": user_id, "upload_id": upload_id}

    neraca_saldo = get_neraca_saldo(db, tanggal_per, **lingkup)
    periode = get_laporan_laba_rugi(db, tanggal_mulai=awal_periode, tanggal_akhir=tanggal_per, **lingkup)
    tahun_berjalan = get_laporan_laba_rugi(db, tanggal_mulai=awal_tahun, tanggal_akhir=tanggal_per, **lingkup)

    transaksi = db.query(JurnalUmum).filter(
        JurnalUmum.created_by_id == user_id,
        JurnalUmum.jenis != JenisJurnal.PENUTUP,
        JurnalUmum.tanggal.between(awal_periode, tanggal_per),
    )
    if upload_id:
        transaksi = transaksi.filter(JurnalUmum.sumber_upload_id == upload_id)

    return DashboardSummary(
        tanggal_per=tanggal_per,
        saldo_kas=_saldo_akun(neraca_saldo, KODE_AKUN_KAS),
        saldo_bank=_saldo_akun(neraca_saldo, KODE_AKUN_BANK),
        pendapatan_bulan_ini=periode.total_pendapatan,
        hpp_bulan_ini=periode.total_hpp,
        beban_bulan_ini=round(periode.total_hpp + periode.total_beban_operasional, 2),
        total_pendapatan_tahun_berjalan=tahun_berjalan.total_pendapatan,
        total_beban_tahun_berjalan=round(tahun_berjalan.total_hpp + tahun_berjalan.total_beban_operasional, 2),
        jumlah_transaksi_bulan_ini=transaksi.count(),
    )


@dataclass
class BarisPendapatanBebanBulanan:
    bulan: str  # format YYYY-MM
    label: str  # singkatan nama bulan, mis. "Agu"
    pendapatan: float = 0.0
    beban: float = 0.0

    @property
    def laba_rugi(self) -> float:
        return round(self.pendapatan - self.beban, 2)


def geser_bulan(awal_bulan: date, jumlah: int) -> date:
    total = awal_bulan.year * 12 + (awal_bulan.month - 1) + jumlah
    return date(total // 12, total % 12 + 1, 1)


def get_pendapatan_beban_bulanan(
    db: Session,
    tanggal_per: date | None = None,
    *,
    user_id: str,
    jumlah_bulan: int = 6,
    tanggal_mulai: date | None = None,
    upload_id: str | None = None,
) -> list[BarisPendapatanBebanBulanan]:
    """
    Pendapatan dan beban per bulan, termasuk bulan yang kosong. Tanpa `tanggal_mulai`
    isinya `jumlah_bulan` terakhir sampai bulan `tanggal_per`.
    """
    tanggal_per = tanggal_per or date.today()
    bulan_terakhir = tanggal_per.replace(day=1)
    tanggal_awal = tanggal_mulai or geser_bulan(bulan_terakhir, 1 - jumlah_bulan)

    tahun = extract("year", JurnalUmum.tanggal)
    bulan = extract("month", JurnalUmum.tanggal)
    query = (
        db.query(tahun, bulan, Akun.kategori, func.sum(JurnalDetail.kredit - JurnalDetail.debit))
        .join(JurnalDetail, JurnalDetail.akun_id == Akun.id)
        .join(JurnalUmum, JurnalUmum.id == JurnalDetail.jurnal_id)
        .filter(
            Akun.is_active.is_(True),
            Akun.kategori.in_([KategoriAkun.PENDAPATAN, KategoriAkun.BEBAN]),
            JurnalUmum.created_by_id == user_id,
            JurnalUmum.jenis != JenisJurnal.PENUTUP,
            JurnalUmum.tanggal.between(tanggal_awal, tanggal_per),
        )
    )
    if upload_id:
        query = query.filter(JurnalUmum.sumber_upload_id == upload_id)
    saldo_kredit = {
        (tahun_, bulan_, kategori): float(saldo)
        for tahun_, bulan_, kategori, saldo in query.group_by(tahun, bulan, Akun.kategori)
    }

    hasil = []
    awal_bulan = tanggal_awal.replace(day=1)
    while awal_bulan <= bulan_terakhir:
        kunci = (awal_bulan.year, awal_bulan.month)
        hasil.append(
            BarisPendapatanBebanBulanan(
                bulan=f"{awal_bulan:%Y-%m}",
                label=singkatan_bulan(awal_bulan),
                pendapatan=round(saldo_kredit.get((*kunci, KategoriAkun.PENDAPATAN), 0.0), 2),
                beban=round(0.0 - saldo_kredit.get((*kunci, KategoriAkun.BEBAN), 0.0), 2),
            )
        )
        awal_bulan = geser_bulan(awal_bulan, 1)
    return hasil


@dataclass
class StatistikProduk:
    produk: str
    nilai: float = 0.0
    jumlah: int = 0


# Awalan kata kerja transaksi yang dipangkas dari deskripsi untuk mengekstrak
# produk/barang (mis. "Penjualan Rokok" -> "Rokok").
_PRODUK_PREFIX_PATTERN = re.compile(
    r"^(?:\s*(?:penjualan|pembelian|pembayaran|setoran|penerimaan|pengeluaran|"
    r"pendapatan|beban|belanja)\s+)+",
    re.IGNORECASE,
)


def _normalisasi_produk(deskripsi: str) -> str:
    """Ekstrak nama produk/barang dari deskripsi transaksi dengan memangkas
    awalan kata kerja (penjualan/pembelian/pembayaran/dst.). Bila hasil kosong,
    gunakan deskripsi utuh supaya tidak kehilangan informasi."""
    if not deskripsi:
        return "Transaksi"
    bersih = _PRODUK_PREFIX_PATTERN.sub("", deskripsi).strip()
    return bersih or deskripsi.strip()


def get_statistik_produk(
    db: Session,
    tanggal_per: date | None = None,
    *,
    user_id: str,
    limit: int = 10,
    upload_id: str | None = None,
) -> list[StatistikProduk]:
    """
    Ranking produk/barang (diekstrak dari deskripsi transaksi) berdasarkan:
      - nilai  : total nominal transaksi yang memuat produk tsb (terbesar)
      - jumlah : frekuensi transaksi produk tsb (terbanyak)

    Nilai per jurnal = total debit (setara kredit untuk jurnal seimbang), jadi
    transaksi multi-baris tidak menggandakan nominal. Hanya jurnal UMUM yang
    dihitung (penyesuaian/penutup diabaikan).
    """
    tanggal_per = tanggal_per or date.today()
    sub = (
        db.query(
            JurnalUmum.id.label("jurnal_id"),
            JurnalUmum.deskripsi.label("deskripsi"),
            func.coalesce(func.sum(JurnalDetail.debit), 0).label("amt"),
        )
        .join(JurnalDetail, JurnalDetail.jurnal_id == JurnalUmum.id)
        .filter(
            JurnalUmum.created_by_id == user_id,
            JurnalUmum.jenis == JenisJurnal.UMUM,
            JurnalUmum.tanggal <= tanggal_per,
        )
    )
    if upload_id:
        sub = sub.filter(JurnalUmum.sumber_upload_id == upload_id)
    rows = sub.group_by(JurnalUmum.id).all()

    agregat: dict[str, dict] = {}
    for r in rows:
        amt = float(r.amt)
        if amt <= 0:
            continue
        nama = _normalisasi_produk(str(r.deskripsi or ""))
        agg = agregat.setdefault(nama, {"nilai": 0.0, "jumlah": 0})
        agg["nilai"] += amt
        agg["jumlah"] += 1

    hasil = [
        StatistikProduk(produk=nama, nilai=round(agg["nilai"], 2), jumlah=agg["jumlah"])
        for nama, agg in agregat.items()
    ]
    hasil.sort(key=lambda p: p.nilai, reverse=True)
    return hasil[:limit]

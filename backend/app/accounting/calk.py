"""
CALK — Catatan atas Laporan Keuangan.

Sesuai SAK EMKM, CALK minimal memuat:
1. Pernyataan bahwa laporan disusun sesuai SAK EMKM
2. Ikhtisar kebijakan akuntansi yang signifikan
3. Rincian/penjelasan pos-pos tertentu di laporan posisi keuangan & laba rugi

Modul ini menghasilkan STRUKTUR data (bukan dokumen jadi) berisi kebijakan
akuntansi standar + rincian akun bernilai material, supaya frontend atau
proses ekspor Word/PDF (lihat skill docx/pdf) yang menyusun tampilan akhirnya.
"""

from dataclasses import dataclass, field
from datetime import date

from sqlalchemy.orm import Session

from app.accounting.laporan_laba_rugi import BarisLaporan, get_laporan_laba_rugi
from app.accounting.laporan_posisi_keuangan import get_laporan_posisi_keuangan

KEBIJAKAN_AKUNTANSI_STANDAR: list[str] = [
    "Laporan keuangan disusun sesuai dengan Standar Akuntansi Keuangan Entitas "
    "Mikro, Kecil, dan Menengah (SAK EMKM).",
    "Dasar penyusunan laporan keuangan adalah biaya historis (historical cost) "
    "dan menggunakan asumsi kelangsungan usaha (going concern).",
    "Laporan keuangan disajikan dalam mata uang Rupiah (Rp).",
    "Pendapatan diakui pada saat barang diserahkan atau jasa diberikan kepada pelanggan.",
    "Beban diakui pada saat terjadi (basis akrual), bukan pada saat kas dibayarkan.",
    "Aset tetap disusutkan menggunakan metode garis lurus (straight-line) "
    "berdasarkan taksiran umur ekonomis dan nilai residunya.",
    "Persediaan dinilai berdasarkan biaya perolehan.",
]


@dataclass
class RincianAkun:
    kode_akun: str
    nama_akun: str
    nilai: float
    catatan: str = ""


@dataclass
class CatatanLaporanKeuangan:
    tanggal_per: date | None
    kebijakan_akuntansi: list[str]
    rincian_aset: list[RincianAkun] = field(default_factory=list)
    rincian_liabilitas: list[RincianAkun] = field(default_factory=list)
    rincian_pendapatan: list[RincianAkun] = field(default_factory=list)
    rincian_beban: list[RincianAkun] = field(default_factory=list)
    catatan_tambahan: list[str] = field(default_factory=list)


def get_calk(
    db: Session,
    tanggal_per: date | None = None,
    ambang_material: float = 0.0,
    *,
    user_id: str,
) -> CatatanLaporanKeuangan:
    """
    `ambang_material`: kalau diisi > 0, hanya akun dengan nilai >= ambang ini
    yang dimasukkan ke rincian (supaya CALK tidak dipenuhi akun kecil).

    Pendapatan dan beban dihitung sejak awal tahun `tanggal_per`, sama dengan laba rugi tahunan.
    """
    awal_tahun = tanggal_per and tanggal_per.replace(month=1, day=1)
    posisi_keuangan = get_laporan_posisi_keuangan(db, tanggal_per, user_id=user_id)
    laba_rugi = get_laporan_laba_rugi(db, tanggal_per, user_id=user_id, tanggal_mulai=awal_tahun)

    def rincian(daftar: list[BarisLaporan]) -> list[RincianAkun]:
        return [RincianAkun(b.kode_akun, b.nama_akun, b.nilai) for b in daftar if abs(b.nilai) >= ambang_material]

    calk = CatatanLaporanKeuangan(
        tanggal_per=tanggal_per,
        kebijakan_akuntansi=list(KEBIJAKAN_AKUNTANSI_STANDAR),
        rincian_aset=rincian(posisi_keuangan.aset),
        rincian_liabilitas=rincian(posisi_keuangan.liabilitas),
        rincian_pendapatan=rincian(laba_rugi.pendapatan),
        rincian_beban=rincian(laba_rugi.hpp + laba_rugi.beban_operasional),
    )
    if not posisi_keuangan.is_balance:
        calk.catatan_tambahan.append(
            "Total aset belum sama dengan total liabilitas dan modal. Periksa kembali jurnal yang sudah dicatat."
        )
    return calk

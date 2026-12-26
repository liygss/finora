"""Rincian beban, piutang dan utang, proyeksi, peringatan, dan bahan Insight AI untuk dashboard."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.accounting.dashboard_metrics import (
    BarisPendapatanBebanBulanan,
    DashboardSummary,
    geser_bulan,
    get_dashboard_summary,
    get_pendapatan_beban_bulanan,
)
from app.accounting.format import format_bulan, format_rupiah, singkatan_bulan
from app.accounting.laporan_laba_rugi import BarisLaporan, get_laporan_laba_rugi
from app.accounting.laporan_posisi_keuangan import get_laporan_posisi_keuangan
from app.database.models import JenisJurnal, JurnalUmum
from app.schemas.report_schema import (
    AlertItem,
    KategoriBreakdown,
    PiutangUtangResponse,
    ProyeksiBulan,
)

BULAN_PROYEKSI = 3
PERINGATAN_MAKSIMAL = 5
BATAS_KENAIKAN_BEBAN_PERSEN = 20
BATAS_BEBAN_DOMINAN_PERSEN = 40
MARGIN_KOTOR_JANGGAL_PERSEN = 95

PERAN_PENASIHAT = (
    "Kamu adalah penasihat keuangan untuk pemilik usaha mikro (UMKM) di Indonesia. "
    "Ringkas kondisi keuangan mereka dalam bahasa Indonesia yang hangat, jelas, dan praktis. "
    "Sebutkan angka persis seperti yang diberikan."
)
PERINTAH_INSIGHT = (
    "Tulis insight singkat (maksimal 110 kata) dengan format: "
    "3 poin berisi hal yang perlu diperhatikan (tiap poin diawali '- '), "
    "lalu akhiri dengan satu baris 'Saran: <aksi konkret>'."
)


@dataclass(frozen=True)
class Lingkup:
    """Data siapa, sampai tanggal berapa, dan (kalau dipilih) dari file unggahan mana."""

    user_id: str
    tanggal_per: date
    upload_id: str | None = None

    @property
    def sumber(self) -> dict:
        return {"user_id": self.user_id, "upload_id": self.upload_id}


def tanggal_transaksi_terakhir(db: Session, user_id: str, upload_id: str | None = None) -> date:
    query = db.query(func.max(JurnalUmum.tanggal)).filter(
        JurnalUmum.created_by_id == user_id, JurnalUmum.jenis != JenisJurnal.PENUTUP
    )
    if upload_id:
        query = query.filter(JurnalUmum.sumber_upload_id == upload_id)
    return query.scalar() or date.today()


def ringkasan(db: Session, lingkup: Lingkup, tanggal_mulai: date | None = None) -> DashboardSummary:
    return get_dashboard_summary(db, lingkup.tanggal_per, tanggal_mulai=tanggal_mulai, **lingkup.sumber)


def tren_bulanan(
    db: Session, lingkup: Lingkup, jumlah_bulan: int = 6, tanggal_mulai: date | None = None
) -> list[BarisPendapatanBebanBulanan]:
    return get_pendapatan_beban_bulanan(
        db, lingkup.tanggal_per, jumlah_bulan=jumlah_bulan, tanggal_mulai=tanggal_mulai, **lingkup.sumber
    )


def beban_terbesar(
    db: Session, lingkup: Lingkup, limit: int = 10, tanggal_mulai: date | None = None
) -> list[KategoriBreakdown]:
    """Beban per akun sejak `tanggal_mulai`, atau sejak awal bulan kalau tidak diisi."""
    laba_rugi = get_laporan_laba_rugi(
        db,
        tanggal_mulai=tanggal_mulai or lingkup.tanggal_per.replace(day=1),
        tanggal_akhir=lingkup.tanggal_per,
        **lingkup.sumber,
    )
    beban = [b for b in laba_rugi.hpp + laba_rugi.beban_operasional if b.nilai > 0]
    beban.sort(key=lambda b: b.nilai, reverse=True)
    return [KategoriBreakdown.model_validate(b) for b in beban[:limit]]


def piutang_dan_utang(db: Session, lingkup: Lingkup) -> PiutangUtangResponse:
    """Dipilah dari nama akun: "Piutang ..." di aset; "... Pajak", "... Bank", lalu "Utang ..." di liabilitas."""
    laporan = get_laporan_posisi_keuangan(db, lingkup.tanggal_per, **lingkup.sumber)

    def jumlah(daftar: list[BarisLaporan], cocok: Callable[[str], bool]) -> float:
        return round(sum(b.nilai for b in daftar if cocok(b.nama_akun.lower())), 2)

    piutang = jumlah(laporan.aset, lambda nama: "piutang" in nama)
    utang_pajak = jumlah(laporan.liabilitas, lambda nama: "pajak" in nama)
    utang_bank = jumlah(laporan.liabilitas, lambda nama: "bank" in nama and "pajak" not in nama)
    utang_usaha = jumlah(
        laporan.liabilitas, lambda nama: "utang" in nama and "pajak" not in nama and "bank" not in nama
    )
    return PiutangUtangResponse(
        tanggal_per=lingkup.tanggal_per,
        piutang_usaha=piutang,
        utang_usaha=utang_usaha,
        utang_pajak=utang_pajak,
        utang_bank=utang_bank,
        selisih=round(piutang - (utang_usaha + utang_pajak + utang_bank), 2),
    )


def proyeksi_kas(db: Session, lingkup: Lingkup) -> list[ProyeksiBulan]:
    """Kas beberapa bulan ke depan kalau laba tetap di rata-rata tiga bulan terakhir."""
    sekarang = ringkasan(db, lingkup)
    if sekarang.belum_ada_data:
        return []

    # Bulan kosong tidak dihitung supaya usaha yang baru mulai mencatat tidak tampak lebih lemah.
    bulan_aktif = [b for b in tren_bulanan(db, lingkup, jumlah_bulan=3) if b.pendapatan or b.beban]
    rata_rata_laba = round(sum(b.laba_rugi for b in bulan_aktif) / len(bulan_aktif), 2) if bulan_aktif else 0.0
    hasil = []
    for ke in range(1, BULAN_PROYEKSI + 1):
        bulan = geser_bulan(lingkup.tanggal_per.replace(day=1), ke)
        hasil.append(
            ProyeksiBulan(
                bulan=f"{bulan:%Y-%m}",
                label=singkatan_bulan(bulan),
                proyeksi_laba=rata_rata_laba,
                kas_akhir=round(sekarang.total_kas_dan_bank + rata_rata_laba * ke, 2),
            )
        )
    return hasil


def _rugi_beruntun(tren: list[BarisPendapatanBebanBulanan]) -> AlertItem | None:
    lalu, kini = tren[-2:]
    if lalu.laba_rugi >= 0 or kini.laba_rugi >= 0:
        return None
    return AlertItem(
        level="danger",
        judul="Usaha rugi beruntun",
        deskripsi=(
            f"Rugi dua bulan berturut-turut: {format_rupiah(-lalu.laba_rugi)} di {lalu.label} "
            f"dan {format_rupiah(-kini.laba_rugi)} di {kini.label}. "
            "Cek ulang harga pokok dan biaya operasional Anda."
        ),
    )


def _kas_negatif(data: DashboardSummary) -> AlertItem | None:
    if data.total_kas_dan_bank >= 0:
        return None
    return AlertItem(
        level="danger",
        judul="Saldo kas dan bank negatif",
        deskripsi=(
            f"Total saldo kas dan bank tercatat {format_rupiah(data.total_kas_dan_bank)}. "
            "Periksa apakah ada uang masuk atau setoran modal yang belum dicatat."
        ),
    )


def _hpp_janggal(data: DashboardSummary) -> AlertItem | None:
    if data.pendapatan_bulan_ini <= 0:
        return None
    if data.hpp_bulan_ini <= 0:
        return AlertItem(
            level="warning",
            judul="HPP belum dicatat",
            deskripsi=(
                f"Pendapatan bulan ini {format_rupiah(data.pendapatan_bulan_ini)}, tetapi harga pokok penjualan "
                "(HPP) masih kosong sehingga laba tampak terlalu tinggi. Untuk usaha dagang, catat HPP saat barang "
                "terjual: debit HPP (5-1000), kredit Persediaan (1-1300) sebesar harga pokoknya."
            ),
        )
    margin_kotor = (data.pendapatan_bulan_ini - data.hpp_bulan_ini) / data.pendapatan_bulan_ini * 100
    if margin_kotor < MARGIN_KOTOR_JANGGAL_PERSEN:
        return None
    return AlertItem(
        level="warning",
        judul="Margin kotor terlalu tinggi",
        deskripsi=(
            f"Margin kotor bulan ini {margin_kotor:.0f}%, dari pendapatan {format_rupiah(data.pendapatan_bulan_ini)} "
            f"dan HPP {format_rupiah(data.hpp_bulan_ini)}. Periksa apakah HPP semua barang yang terjual sudah dicatat."
        ),
    )


def _beban_naik(tren: list[BarisPendapatanBebanBulanan]) -> AlertItem | None:
    lalu, kini = tren[-2:]
    if lalu.beban <= 0:
        return None
    kenaikan = (kini.beban - lalu.beban) / lalu.beban * 100
    if kenaikan <= BATAS_KENAIKAN_BEBAN_PERSEN:
        return None
    return AlertItem(
        level="warning",
        judul="Beban naik signifikan",
        deskripsi=(
            f"Beban bulan ini naik {kenaikan:.0f}% dibanding bulan lalu, "
            f"dari {format_rupiah(lalu.beban)} menjadi {format_rupiah(kini.beban)}. "
            "Periksa pos beban yang paling membengkak."
        ),
    )


def _pendapatan_turun(tren: list[BarisPendapatanBebanBulanan]) -> AlertItem | None:
    awal, tengah, akhir = tren[-3:]
    if not akhir.pendapatan < tengah.pendapatan < awal.pendapatan:
        return None
    return AlertItem(
        level="warning",
        judul="Pendapatan menurun",
        deskripsi=(
            f"Pendapatan terus turun dalam tiga bulan terakhir: {format_rupiah(awal.pendapatan)}, "
            f"{format_rupiah(tengah.pendapatan)}, lalu {format_rupiah(akhir.pendapatan)}."
        ),
    )


def _beban_dominan(beban: list[KategoriBreakdown]) -> AlertItem | None:
    if not beban:
        return None
    terbesar = beban[0]
    porsi = terbesar.nilai / sum(b.nilai for b in beban) * 100
    if porsi <= BATAS_BEBAN_DOMINAN_PERSEN:
        return None
    return AlertItem(
        level="info",
        judul=f"Beban dominan: {terbesar.nama_akun}",
        deskripsi=(
            f"{terbesar.nama_akun} menyumbang {porsi:.0f}% dari total beban bulan ini. "
            "Evaluasi apakah biaya tersebut masih wajar."
        ),
    )


def _utang_pajak(utang_pajak: float) -> AlertItem | None:
    if utang_pajak <= 0:
        return None
    return AlertItem(
        level="info",
        judul="Ada kewajiban pajak",
        deskripsi=(
            f"Saldo utang pajak tercatat {format_rupiah(utang_pajak)}. "
            "Siapkan dana untuk pelunasan agar tidak terkena sanksi."
        ),
    )


def susun_peringatan(db: Session, lingkup: Lingkup, data: DashboardSummary) -> list[AlertItem]:
    """Diurutkan dari yang paling mendesak: danger, warning, lalu info."""
    if data.belum_ada_data:
        return []
    tren = tren_bulanan(db, lingkup, jumlah_bulan=3)
    kandidat = (
        _rugi_beruntun(tren),
        _kas_negatif(data),
        _hpp_janggal(data),
        _beban_naik(tren),
        _pendapatan_turun(tren),
        _beban_dominan(beban_terbesar(db, lingkup)),
        _utang_pajak(piutang_dan_utang(db, lingkup).utang_pajak),
    )
    return [peringatan for peringatan in kandidat if peringatan][:PERINGATAN_MAKSIMAL]


def _perubahan(nama: str, lalu: float, kini: float) -> list[str]:
    if lalu <= 0:
        return []
    return [f"- {nama} vs bulan sebelumnya: {(kini - lalu) / lalu * 100:+.1f}%"]


def susun_pesan_insight(db: Session, lingkup: Lingkup, data: DashboardSummary) -> list[dict]:
    baris = [
        f"Periode: {format_bulan(lingkup.tanggal_per)}",
        f"- Pendapatan bulan ini: {format_rupiah(data.pendapatan_bulan_ini)}",
        f"- Beban bulan ini: {format_rupiah(data.beban_bulan_ini)}",
        f"- Laba/Rugi bulan ini: {format_rupiah(data.laba_rugi_bulan_ini)}",
        f"- Laba/Rugi tahun berjalan: {format_rupiah(data.laba_rugi_tahun_berjalan)}",
        f"- Saldo Kas: {format_rupiah(data.saldo_kas)}, Saldo Bank: {format_rupiah(data.saldo_bank)}",
        f"- Jumlah transaksi bulan ini: {data.jumlah_transaksi_bulan_ini}",
    ]
    beban = beban_terbesar(db, lingkup, limit=5)
    if beban:
        rincian = "; ".join(f"{b.nama_akun} ({format_rupiah(b.nilai)})" for b in beban)
        baris.append(f"- Beban terbesar bulan ini: {rincian}")

    tren = tren_bulanan(db, lingkup, jumlah_bulan=3)
    lalu, kini = tren[-2:]
    baris += _perubahan("Pendapatan", lalu.pendapatan, kini.pendapatan)
    baris += _perubahan("Beban", lalu.beban, kini.beban)
    rata_rata_beban = sum(b.beban for b in tren) / len(tren)
    if rata_rata_beban > 0:
        baris.append(f"- Rata-rata beban bulanan: {format_rupiah(rata_rata_beban)}")

    return [
        {"role": "system", "content": PERAN_PENASIHAT},
        {"role": "user", "content": "\n".join(baris) + f"\n\n{PERINTAH_INSIGHT}"},
    ]

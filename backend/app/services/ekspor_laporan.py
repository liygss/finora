"""Menyusun laporan keuangan menjadi berkas Excel dan CSV."""

import csv
import io
from dataclasses import dataclass
from enum import Enum

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from app.accounting.format import format_tanggal

JUDUL_LAPORAN = {
    "neraca-saldo": "Laporan Neraca Saldo",
    "laba-rugi": "Laporan Laba Rugi",
    "posisi-keuangan": "Laporan Posisi Keuangan",
    "calk": "Catatan Atas Laporan Keuangan (CALK)",
}
# Excel menolak nama lembar yang lebih dari 31 huruf.
NAMA_LEMBAR = {
    "neraca-saldo": "Neraca Saldo",
    "laba-rugi": "Laba Rugi",
    "posisi-keuangan": "Posisi Keuangan",
    "calk": "CALK",
}

BARIS_KEPALA_TABEL = 4
LEBAR_KOLOM_MAKSIMAL = 40
BOM_UTF8 = "\ufeff"  # tanpa ini Excel salah membaca huruf non-ASCII di CSV

WARNA_TINTA = "14201B"
WARNA_HIJAU = "0B6B4F"
LATAR_KEPALA = PatternFill(start_color=WARNA_HIJAU, end_color=WARNA_HIJAU, fill_type="solid")
LATAR_KELOMPOK = PatternFill(start_color="EEF1EF", end_color="EEF1EF", fill_type="solid")
_GARIS = Side(style="thin", color="D1D5DB")
BINGKAI = Border(left=_GARIS, right=_GARIS, top=_GARIS, bottom=_GARIS)


class Gaya(Enum):
    KEPALA = Font(name="Calibri", bold=True, color="FFFFFF", size=11)
    KELOMPOK = Font(name="Calibri", bold=True, color=WARNA_HIJAU, size=11)
    TOTAL = Font(name="Calibri", bold=True, size=11)
    ISI = Font(name="Calibri", size=10)


@dataclass(frozen=True)
class Baris:
    sel: list
    gaya: Gaya = Gaya.ISI


def _baris_akun(daftar_akun) -> list[Baris]:
    return [Baris([akun.kode_akun, akun.nama_akun, akun.nilai]) for akun in daftar_akun]


def _kelompok(nama: str) -> Baris:
    return Baris(["", nama, ""], Gaya.KELOMPOK)


def _total(nama: str, nilai: float) -> Baris:
    return Baris(["", nama, nilai], Gaya.TOTAL)


JARAK = Baris(["", "", ""])


def _susun_neraca_saldo(laporan) -> list[Baris]:
    return [
        Baris(["Kode Akun", "Nama Akun", "Kategori", "Debit", "Kredit"], Gaya.KEPALA),
        *(Baris([b.kode_akun, b.nama_akun, b.kategori, b.debit, b.kredit]) for b in laporan.baris),
        Baris(["", "", "TOTAL", laporan.total_debit, laporan.total_kredit], Gaya.TOTAL),
    ]


def _susun_laba_rugi(laporan) -> list[Baris]:
    return [
        Baris(["Kode Akun", "Nama Akun", "Nilai"], Gaya.KEPALA),
        _kelompok("PENDAPATAN"),
        *_baris_akun(laporan.pendapatan),
        _total("Total Pendapatan", laporan.total_pendapatan),
        JARAK,
        _kelompok("HARGA POKOK PENJUALAN (HPP)"),
        *_baris_akun(laporan.hpp),
        _total("Total HPP", laporan.total_hpp),
        _total("LABA KOTOR", laporan.laba_kotor),
        JARAK,
        _kelompok("BEBAN OPERASIONAL"),
        *_baris_akun(laporan.beban_operasional),
        _total("Total Beban Operasional", laporan.total_beban_operasional),
        JARAK,
        _total("LABA BERSIH", laporan.laba_bersih),
    ]


def _susun_posisi_keuangan(laporan) -> list[Baris]:
    return [
        Baris(["Kode Akun", "Nama Akun", "Nilai"], Gaya.KEPALA),
        _kelompok("ASET"),
        *_baris_akun(laporan.aset),
        _total("Total Aset", laporan.total_aset),
        JARAK,
        _kelompok("LIABILITAS"),
        *_baris_akun(laporan.liabilitas),
        _total("Total Liabilitas", laporan.total_liabilitas),
        JARAK,
        _kelompok("MODAL"),
        *_baris_akun(laporan.modal),
        _total("Total Modal", laporan.total_modal),
        _total("Laba/Rugi Berjalan", laporan.laba_rugi_berjalan),
        _total("TOTAL LIABILITAS DAN MODAL", laporan.total_liabilitas_dan_modal),
    ]


def _susun_calk(laporan) -> list[Baris]:
    def kelompok(nama: str) -> Baris:
        return Baris(["", nama, "", ""], Gaya.KELOMPOK)

    def catatan(daftar: list[str]) -> list[Baris]:
        return [Baris(["", teks, "", ""]) for teks in daftar]

    jarak = Baris(["", "", "", ""])
    baris = [Baris(["Kode Akun", "Nama Akun", "Catatan", "Nilai"], Gaya.KEPALA)]
    if laporan.kebijakan_akuntansi:
        baris += [kelompok("KEBIJAKAN AKUNTANSI"), *catatan(laporan.kebijakan_akuntansi), jarak]
    for nama, rincian in (
        ("RINCIAN ASET", laporan.rincian_aset),
        ("RINCIAN LIABILITAS", laporan.rincian_liabilitas),
        ("RINCIAN PENDAPATAN", laporan.rincian_pendapatan),
        ("RINCIAN BEBAN", laporan.rincian_beban),
    ):
        if not rincian:
            continue
        baris += [kelompok(nama), *(Baris([r.kode_akun, r.nama_akun, r.catatan, r.nilai]) for r in rincian), jarak]
    if laporan.catatan_tambahan:
        baris += [kelompok("CATATAN TAMBAHAN"), *catatan(laporan.catatan_tambahan)]
    return baris


PENYUSUN = {
    "neraca-saldo": _susun_neraca_saldo,
    "laba-rugi": _susun_laba_rugi,
    "posisi-keuangan": _susun_posisi_keuangan,
    "calk": _susun_calk,
}


def _keterangan_periode(laporan) -> str:
    mulai = getattr(laporan, "tanggal_mulai", None)  # hanya laba rugi yang memakai rentang
    akhir = getattr(laporan, "tanggal_akhir", None) or laporan.tanggal_per
    if mulai and akhir:
        return f"{format_tanggal(mulai)} sampai {format_tanggal(akhir)}"
    if mulai:
        return f"Sejak {format_tanggal(mulai)}"
    return f"Per {format_tanggal(akhir)}" if akhir else "Seluruh transaksi yang tercatat"


def _tulis_baris(lembar: Worksheet, nomor: int, baris: Baris) -> None:
    for kolom, nilai in enumerate(baris.sel, start=1):
        sel = lembar.cell(row=nomor, column=kolom, value=None if nilai == "" else nilai)
        sel.border = BINGKAI
        sel.font = baris.gaya.value
        if baris.gaya is Gaya.KEPALA:
            sel.fill = LATAR_KEPALA
            sel.alignment = Alignment(horizontal="center", vertical="center")
            continue
        if baris.gaya is not Gaya.ISI:
            sel.fill = LATAR_KELOMPOK
        if isinstance(nilai, (int, float)):
            sel.number_format = "#,##0"
            sel.alignment = Alignment(horizontal="right")


def _isi_lembar(lembar: Worksheet, jenis: str, laporan) -> None:
    lembar.merge_cells("A1:D1")
    lembar["A1"] = JUDUL_LAPORAN[jenis]
    lembar["A1"].font = Font(name="Calibri", bold=True, size=14, color=WARNA_TINTA)
    lembar.merge_cells("A2:D2")
    lembar["A2"] = _keterangan_periode(laporan)

    daftar_baris = PENYUSUN[jenis](laporan)
    for nomor, baris in enumerate(daftar_baris, start=BARIS_KEPALA_TABEL):
        _tulis_baris(lembar, nomor, baris)

    for kolom, isi_kolom in enumerate(zip(*(b.sel for b in daftar_baris), strict=True), start=1):
        terpanjang = max(len(str(nilai)) for nilai in isi_kolom)
        lembar.column_dimensions[get_column_letter(kolom)].width = min(terpanjang + 4, LEBAR_KOLOM_MAKSIMAL)


def buat_excel(laporan_per_jenis: dict[str, object]) -> bytes:
    buku = Workbook()
    buku.remove(buku.active)
    for jenis, laporan in laporan_per_jenis.items():
        _isi_lembar(buku.create_sheet(NAMA_LEMBAR[jenis]), jenis, laporan)
    berkas = io.BytesIO()
    buku.save(berkas)
    return berkas.getvalue()


def buat_csv(laporan_per_jenis: dict[str, object]) -> str:
    berkas = io.StringIO()
    berkas.write(BOM_UTF8)
    penulis = csv.writer(berkas)
    gabungan = len(laporan_per_jenis) > 1
    for urutan, (jenis, laporan) in enumerate(laporan_per_jenis.items()):
        if urutan > 0:
            penulis.writerows([[], []])
        if gabungan:
            penulis.writerows([[JUDUL_LAPORAN[jenis]], [_keterangan_periode(laporan)], []])
        penulis.writerows(baris.sel for baris in PENYUSUN[jenis](laporan))
    return berkas.getvalue()

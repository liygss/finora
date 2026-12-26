"""Baca file CSV, Excel, atau PDF menjadi tabel atau teks per halaman."""

import csv
import io
from dataclasses import dataclass, field

import pandas as pd
from pypdf import PdfReader
from pypdf.errors import PyPdfError

from app.services.ingestion.kolom_transaksi import berisi_angka, berisi_tanggal, cari_baris_judul

PENANDA_XLS = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"


class FileTidakTerbaca(ValueError):
    """Pesannya aman ditampilkan ke pengguna."""


@dataclass
class LoadedTable:
    sheet_name: str
    dataframe: pd.DataFrame


@dataclass
class LoadedDocument:
    file_type: str
    tables: list[LoadedTable] = field(default_factory=list)
    raw_text_pages: list[str] = field(default_factory=list)

    def get_transaction_dataframe(self) -> pd.DataFrame | None:
        """Lembar yang paling mirip data transaksi, atau None kalau tidak ada."""
        lembar = [tabel.dataframe for tabel in self.tables if not tabel.dataframe.empty]
        termirip = max(lembar, key=_kemiripan_transaksi, default=None)
        return termirip if termirip is not None and _kemiripan_transaksi(termirip)[0] else None


def _kemiripan_transaksi(tabel: pd.DataFrame) -> tuple[int, int]:
    ada_tanggal = any(berisi_tanggal(tabel[kolom]) for kolom in tabel.columns)
    ada_angka = any(berisi_angka(tabel[kolom]) for kolom in tabel.columns)
    return ada_tanggal + ada_angka, len(tabel)


def _buka(source: bytes | str) -> bytes:
    if isinstance(source, str):
        with open(source, "rb") as berkas:
            return berkas.read()
    return bytes(source)


def _pemisah_kolom(teks: str) -> str:
    """Excel berbahasa Indonesia menyimpan CSV dengan titik koma."""
    awal = teks[:4000]
    return max(",;\t|", key=awal.count)


def _susun_tabel(daftar_baris: list[list]) -> pd.DataFrame:
    """Tabel dengan indeks nomor baris di file, supaya pesan ke pengguna menunjuk baris yang benar."""
    nomor_judul = cari_baris_judul(daftar_baris)
    if nomor_judul is None:
        nomor_judul = next((i for i, baris in enumerate(daftar_baris) if not _kosong(baris)), 0)
    judul: list[str] = []
    for i, sel in enumerate(daftar_baris[nomor_judul], start=1):
        nama = f"Kolom {i}" if pd.isna(sel) else str(sel)
        judul.append(f"{nama} ({i})" if nama in judul else nama)

    isi = {
        nomor: baris
        for nomor, baris in enumerate(daftar_baris[nomor_judul + 1:], start=nomor_judul + 2)
        if not _kosong(baris)
    }
    for nomor, baris in isi.items():
        if not _kosong(baris[len(judul):]):
            raise FileTidakTerbaca(
                f"Baris {nomor} punya lebih banyak kolom daripada judulnya. "
                "Kalau nominalnya memakai koma, simpan file sebagai Excel lalu unggah ulang."
            )
    lebar = len(judul)
    return pd.DataFrame(
        [[*baris[:lebar], *[None] * (lebar - len(baris))] for baris in isi.values()], index=list(isi), columns=judul
    )


def _kosong(baris: list) -> bool:
    return all(pd.isna(sel) for sel in baris)


def load_csv(source: bytes | str) -> LoadedDocument:
    isi = _buka(source)
    try:
        teks = isi.decode("utf-8-sig")
    except UnicodeDecodeError:
        teks = isi.decode("latin-1")
    try:
        # Nilai dibiarkan berupa teks supaya "25.000" tidak berubah menjadi angka 25.
        daftar_baris = [
            [sel.strip() or None for sel in baris]
            for baris in csv.reader(io.StringIO(teks, newline=""), delimiter=_pemisah_kolom(teks))
        ]
    except csv.Error as exc:
        raise FileTidakTerbaca("File ini bukan CSV yang bisa dibaca.") from exc
    if all(map(_kosong, daftar_baris)):
        raise FileTidakTerbaca("File CSV ini kosong.")
    return LoadedDocument(file_type="csv", tables=[LoadedTable("Sheet1", _susun_tabel(daftar_baris))])


def load_xlsx(source: bytes | str) -> LoadedDocument:
    isi = _buka(source)
    try:
        lembar = pd.read_excel(
            io.BytesIO(isi),
            sheet_name=None,
            header=None,
            engine="xlrd" if isi.startswith(PENANDA_XLS) else "openpyxl",
        )
    except Exception as exc:  # noqa: BLE001 - openpyxl dan xlrd melempar jenis galat yang berbeda-beda
        raise FileTidakTerbaca("File Excel ini rusak atau terkunci kata sandi.") from exc
    return LoadedDocument(
        file_type="xlsx",
        tables=[
            LoadedTable(nama, _susun_tabel(tabel.astype(object).values.tolist()))
            for nama, tabel in lembar.items()
            if not tabel.empty
        ],
    )


def load_pdf(source: bytes | str) -> LoadedDocument:
    try:
        halaman = [page.extract_text() or "" for page in PdfReader(io.BytesIO(_buka(source))).pages]
    except PyPdfError as exc:
        raise FileTidakTerbaca("File PDF ini rusak atau terkunci kata sandi.") from exc
    return LoadedDocument(file_type="pdf", raw_text_pages=halaman)


PEMBACA = {"csv": load_csv, "xlsx": load_xlsx, "pdf": load_pdf}


def load_file(source: bytes | str, file_type: str) -> LoadedDocument:
    return PEMBACA[file_type](source)

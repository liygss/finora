"""Ambil tabel transaksi dari PDF yang teksnya berupa baris CSV (misalnya CSV yang dicetak ke PDF)."""

import csv
import re

import pandas as pd

from app.config.logging import get_logger
from app.services.ingestion.file_loader import LoadedDocument
from app.services.ingestion.kolom_transaksi import TANGGAL, berisi_tanggal, cari_baris_judul, petakan_kolom

logger = get_logger(__name__)

# Baris sesedikit ini lebih mungkin contoh di dalam dokumen aturan daripada data transaksi.
BARIS_MINIMAL = 3
PANJANG_TEKS_MINIMAL = 200

ID_TRANSAKSI = re.compile(r"(?:TRX|TXN|INVC|INV|BK|BT|JM)-\d+")


def _pecah_sel_menempel(sel: str) -> list[str]:
    """"KasTRX-00002" terjadi kalau ganti baris hilang saat teks PDF diambil."""
    cocok = ID_TRANSAKSI.search(sel)
    if not cocok or cocok.start() == 0:
        return [sel]
    return [sel[: cocok.start()], sel[cocok.start():]]


def _perbaiki_baris(daftar: list[list[str]], jumlah_kolom: int) -> list[list[str]]:
    """Sambung baris yang terpotong antar halaman dan pecah baris yang menempel; sisanya (nomor halaman) dibuang."""
    hasil = []
    i = 0
    while i < len(daftar):
        baris = daftar[i]
        berikutnya = daftar[i + 1] if i + 1 < len(daftar) else []
        i += 1
        if len(baris) == jumlah_kolom:
            hasil.append(baris)
        elif len(baris) > jumlah_kolom:
            sel = [bagian for isi in baris for bagian in _pecah_sel_menempel(isi)]
            if len(sel) % jumlah_kolom == 0:
                hasil += [sel[j:j + jumlah_kolom] for j in range(0, len(sel), jumlah_kolom)]
        elif len(baris) + len(berikutnya) == jumlah_kolom:
            hasil.append(baris + berikutnya)
            i += 1
    return hasil


def extract_transaction_dataframe(dokumen: LoadedDocument) -> pd.DataFrame | None:
    """None kalau PDF berisi tulisan biasa, hasil scan, atau terlalu sedikit baris."""
    # Halaman digabung dengan ganti baris supaya baris di batas halaman tidak menempel.
    teks = "\n".join(halaman for halaman in dokumen.raw_text_pages if halaman.strip())
    if len(teks) < PANJANG_TEKS_MINIMAL:
        return None

    daftar_baris = [[sel.strip() for sel in baris] for baris in csv.reader(teks.splitlines()) if baris]
    nomor_judul = cari_baris_judul(daftar_baris)
    if nomor_judul is None:
        return None

    judul = daftar_baris[nomor_judul]
    baris_utuh = _perbaiki_baris(daftar_baris[nomor_judul + 1:], len(judul))
    if len(baris_utuh) < BARIS_MINIMAL:
        return None

    tabel = pd.DataFrame(baris_utuh, columns=judul)
    kolom_tanggal = next(asli for asli, kolom in petakan_kolom(judul).items() if kolom == TANGGAL)
    if not berisi_tanggal(tabel[kolom_tanggal]):
        return None
    logger.info("PDF berisi %d baris transaksi dengan kolom %s.", len(tabel), judul)
    return tabel

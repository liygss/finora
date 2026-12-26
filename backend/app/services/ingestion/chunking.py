"""Potong markdown menjadi bagian yang muat di model embedding, tanpa memutus satu bagian berjudul."""

import re
from dataclasses import dataclass

from app.config.settings import settings

JUDUL = re.compile(r"^#{1,3}\s+.+$", re.MULTILINE)

# Batas model embedding 512 token, dengan sekitar 1,3 token per kata bahasa Indonesia.
KATA_MAKSIMAL = 400

KATEGORI_DARI_NAMA = {
    "tax": "tax",
    "pajak": "tax",
    "accounting": "accounting",
    "akuntansi": "accounting",
    "sak_emkm": "sak_emkm",
    "regulations": "regulations",
    "peraturan": "regulations",
    "faq": "faq",
}


@dataclass
class Chunk:
    index: int
    content: str
    heading: str | None


def tebak_kategori(nama_file: str) -> str:
    nama = nama_file.lower()
    return next((kategori for kata, kategori in KATEGORI_DARI_NAMA.items() if kata in nama), "umum")


def _per_judul(markdown: str) -> list[tuple[str | None, str]]:
    awal = [cocok.start() for cocok in JUDUL.finditer(markdown)]
    if not awal:
        return [(None, markdown)]
    bagian = [markdown[mulai:selesai] for mulai, selesai in zip(awal, [*awal[1:], len(markdown)])]
    pembuka = [(None, markdown[: awal[0]])]
    return pembuka + [(isi.splitlines()[0].lstrip("#").strip(), isi) for isi in bagian]


def _per_jumlah_kata(teks: str, ukuran: int, tumpang_tindih: int) -> list[str]:
    kata = teks.split()
    if len(kata) <= ukuran:
        return [teks]
    langkah = ukuran - tumpang_tindih
    return [" ".join(kata[i:i + ukuran]) for i in range(0, max(len(kata) - tumpang_tindih, 1), langkah)]


def chunk_markdown(markdown: str, ukuran: int | None = None, tumpang_tindih: int | None = None) -> list[Chunk]:
    ukuran = min(ukuran or settings.CHUNK_SIZE, KATA_MAKSIMAL)
    tumpang_tindih = min(settings.CHUNK_OVERLAP if tumpang_tindih is None else tumpang_tindih, ukuran // 2)
    potongan = [
        (judul, teks)
        for judul, bagian in _per_judul(markdown)
        for teks in _per_jumlah_kata(bagian.strip(), ukuran, tumpang_tindih)
        if teks
    ]
    return [Chunk(nomor, teks, judul) for nomor, (judul, teks) in enumerate(potongan)]

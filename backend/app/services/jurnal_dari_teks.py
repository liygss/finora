"""Mengubah kalimat pengguna menjadi usulan jurnal lewat LLM. Usulan baru dicatat setelah pengguna setuju."""

import json
from datetime import date

from sqlalchemy.orm import Session

from app.accounting.akun import list_all_akun_aktif
from app.accounting.format import baca_nominal
from app.accounting.jurnal_umum import JurnalDetailInputDTO, buat_jurnal, next_no_bukti
from app.config.logging import get_logger
from app.database.models import JurnalUmum
from app.schemas.chatbot_schema import (
    CreateJournalRequest,
    DatasetItem,
    ParseDatasetResponse,
    ParsedJournalLine,
    ParseTransactionResponse,
)

logger = get_logger(__name__)

PROMPT_TRANSAKSI = """\
Kamu adalah asisten pencatatan transaksi Finora. Tugas kamu: menerima deskripsi transaksi dari user lalu mengubahnya menjadi jurnal akuntansi (SAK EMKM).

Aturan:
1. Analisis deskripsi transaksi yang diberikan user.
2. Tentukan akun yang tepat dari daftar akun yang tersedia.
3. Pastikan jurnal BALANCE (total debit = total kredit).
4. Gunakan format tanggal YYYY-MM-DD (default hari ini jika tidak disebutkan).
5. Return HANYA JSON valid tanpa teks lain, dengan format:
{
  "deskripsi": "ringkasan transaksi",
  "tanggal": "YYYY-MM-DD",
  "detail": [
    {"kode_akun": "X-XXXX", "nama_akun": "Nama Akun", "debit": 0, "kredit": 0, "keterangan": "opsional"},
    ...
  ]
}

Contoh input: "Jual tunai barang dagang Rp 500.000"
Contoh output:
{
  "deskripsi": "Penjualan tunai barang dagang",
  "tanggal": "2025-01-15",
  "detail": [
    {"kode_akun": "1-1000", "nama_akun": "Kas", "debit": 500000, "kredit": 0, "keterangan": "Pelanggan"},
    {"kode_akun": "4-1000", "nama_akun": "Pendapatan Penjualan", "debit": 0, "kredit": 500000, "keterangan": "Penjualan tunai"}
  ]
}

Contoh input: "Bayar listrik Rp 200.000"
Contoh output:
{
  "deskripsi": "Pembayaran listrik bulanan",
  "tanggal": "2025-01-15",
  "detail": [
    {"kode_akun": "5-2200", "nama_akun": "Beban Listrik, Air, dan Telepon", "debit": 200000, "kredit": 0},
    {"kode_akun": "1-1000", "nama_akun": "Kas", "debit": 0, "kredit": 200000}
  ]
}

Contoh input: "Beli perlengkapan kantor Rp 150.000 cash"
Contoh output:
{
  "deskripsi": "Pembelian perlengkapan kantor",
  "tanggal": "2025-01-15",
  "detail": [
    {"kode_akun": "1-1400", "nama_akun": "Perlengkapan", "debit": 150000, "kredit": 0},
    {"kode_akun": "1-1000", "nama_akun": "Kas", "debit": 0, "kredit": 150000}
  ]
}

Jika transaksi tidak jelas atau tidak cukup informasi, return JSON dengan "detail" kosong dan "deskripsi" berisi penjelasan apa yang kurang.

DAFTAR AKUN YANG TERSEDIA:
{accounts}
"""

PROMPT_BANYAK_TRANSAKSI = """\
Kamu adalah asisten pencatatan transaksi Finora. Tugas kamu: menerima beberapa
deskripsi transaksi dari user lalu mengubahnya menjadi kumpulan jurnal akuntansi
(SAK EMKM).

Aturan:
1. Analisis SETIAP baris/barisan transaksi (dipisahkan oleh newline atau titik koma).
2. Tentukan akun yang tepat dari daftar akun yang tersedia.
3. Pastikan tiap transaksi jurnal BALANCE (total debit = total kredit).
4. Gunakan format tanggal YYYY-MM-DD (default hari ini jika tidak disebutkan).
5. Return HANYA JSON valid tanpa teks lain, dengan format:
{
  "items": [
    {
      "deskripsi": "ringkasan transaksi",
      "tanggal": "YYYY-MM-DD",
      "detail": [
        {"kode_akun": "X-XXXX", "nama_akun": "Nama Akun", "debit": 0, "kredit": 0, "keterangan": "opsional"},
        ...
      ]
    }
  ]
}

Contoh input:
"Beli bahan baku Rp 500.000 tunai ke Supplier X
Bayar listrik bulan Januari Rp 200.000
Jual produk jadi Rp 1.000.000 ke Customer Y"

Contoh output:
{
  "items": [
    {
      "deskripsi": "Pembelian bahan baku tunai",
      "tanggal": "2025-07-15",
      "detail": [
        {"kode_akun": "1-2100", "nama_akun": "Persediaan Barang Dagang", "debit": 500000, "kredit": 0},
        {"kode_akun": "1-1000", "nama_akun": "Kas", "debit": 0, "kredit": 500000}
      ]
    },
    {
      "deskripsi": "Pembayaran listrik bulanan",
      "tanggal": "2025-07-15",
      "detail": [
        {"kode_akun": "5-2200", "nama_akun": "Beban Listrik, Air, dan Telepon", "debit": 200000, "kredit": 0},
        {"kode_akun": "1-1000", "nama_akun": "Kas", "debit": 0, "kredit": 200000}
      ]
    }
  ]
}

Jika ada transaksi yang tidak jelas, skip saja transaksi tersebut (jangan masukkan ke items).

DAFTAR AKUN YANG TERSEDIA:
{accounts}
"""

PROMPT_UBAH_TRANSAKSI = """\
Kamu adalah asisten pencatatan transaksi Finora. Tugas kamu: memodifikasi jurnal akuntansi yang sudah ada berdasarkan perintah perubahan dari user.

Kamu akan menerima:
1. Data jurnal SAAT INI (dalam format JSON)
2. Perintah perubahan dari user (dalam bahasa sehari-hari)

Aturan:
1. Terapkan perubahan sesuai perintah user. Perubahan bisa berupa:
   - Ubah nominal (debit/kredit) -> update angka yang sesuai
   - Ubah deskripsi -> ganti field deskripsi
   - Ubah tanggal -> ganti field tanggal (format YYYY-MM-DD)
   - Ubah/ganti akun -> ganti kode_akun dan nama_akun
   - Tambah/hapus baris jurnal
2. PASTIKAN jurnal tetap BALANCE (total debit = total kredit) setelah perubahan.
   Jika user hanya mengubah satu sisi (misal debit saja), otomatis sesuaikan sisi lain agar tetap balance.
3. Return HANYA JSON valid tanpa teks lain, dengan format:
{
  "deskripsi": "deskripsi yang sudah diupdate",
  "tanggal": "YYYY-MM-DD",
  "detail": [
    {"kode_akun": "X-XXXX", "nama_akun": "Nama Akun", "debit": 0, "kredit": 0, "keterangan": "opsional"},
    ...
  ]
}

Contoh:
Input saat ini:
{"deskripsi": "Penjualan tunai", "tanggal": "2025-01-15", "detail": [{"kode_akun": "1-1000", "nama_akun": "Kas", "debit": 50000, "kredit": 0}, {"kode_akun": "4-1000", "nama_akun": "Pendapatan Penjualan", "debit": 0, "kredit": 50000}]}

Perintah: "ubah nominal jadi 75000"

Output:
{"deskripsi": "Penjualan tunai", "tanggal": "2025-01-15", "detail": [{"kode_akun": "1-1000", "nama_akun": "Kas", "debit": 75000, "kredit": 0}, {"kode_akun": "4-1000", "nama_akun": "Pendapatan Penjualan", "debit": 0, "kredit": 75000}]}

Contoh 2:
Perintah: "ganti deskripsi jadi Penjualan kopi ke warung Pak Budi"

Output:
{"deskripsi": "Penjualan kopi ke warung Pak Budi", "tanggal": "2025-01-15", "detail": [{"kode_akun": "1-1000", "nama_akun": "Kas", "debit": 75000, "kredit": 0}, {"kode_akun": "4-1000", "nama_akun": "Pendapatan Penjualan", "debit": 0, "kredit": 75000}]}

DAFTAR AKUN YANG TERSEDIA:
{accounts}
"""


def susun_pesan(db: Session, user_id: str, prompt: str, isi: str) -> list[dict]:
    daftar_akun = "\n".join(
        f"{a.kode_akun} | {a.nama_akun} | {a.kategori.value} | {a.saldo_normal.value}"
        for a in list_all_akun_aktif(db, user_id)
    )
    return [
        {"role": "system", "content": prompt.replace("{accounts}", daftar_akun)},
        {"role": "user", "content": isi},
    ]


def susun_pesan_perubahan(db: Session, user_id: str, transaksi: dict, perintah: str) -> list[dict]:
    isi = (
        f"Data jurnal saat ini:\n{json.dumps(transaksi, ensure_ascii=False, indent=2)}\n\n"
        f"Perintah perubahan: {perintah}"
    )
    return susun_pesan(db, user_id, PROMPT_UBAH_TRANSAKSI, isi)


def _baca_json(jawaban: str) -> dict | None:
    bersih = "\n".join(baris for baris in jawaban.strip().split("\n") if not baris.strip().startswith("```"))
    try:
        isi = json.loads(bersih)
    except json.JSONDecodeError:
        isi = None
    if not isinstance(isi, dict):
        logger.warning("Jawaban LLM bukan JSON yang diminta: %s", jawaban[:200])
        return None
    return isi


def _baris_dengan_akun_dikenal(db: Session, user_id: str, detail: list[dict]) -> list[ParsedJournalLine]:
    """LLM kadang mengarang akun; baris seperti itu dibuang dan nama akun selalu diambil dari database."""
    nama_akun = {a.kode_akun: a.nama_akun for a in list_all_akun_aktif(db, user_id)}
    return [
        ParsedJournalLine(
            kode_akun=baris["kode_akun"],
            nama_akun=nama_akun[baris["kode_akun"]],
            debit=baca_nominal(baris.get("debit")) or 0,
            kredit=baca_nominal(baris.get("kredit")) or 0,
            keterangan=baris.get("keterangan"),
        )
        for baris in detail
        if baris.get("kode_akun") in nama_akun
    ]


def baca_transaksi(db: Session, user_id: str, jawaban: str) -> ParseTransactionResponse:
    hari_ini = date.today().isoformat()
    isi = _baca_json(jawaban)
    if isi is None:
        return ParseTransactionResponse(deskripsi="", tanggal=hari_ini, detail=[], raw_response=jawaban)
    return ParseTransactionResponse(
        deskripsi=isi.get("deskripsi", ""),
        tanggal=isi.get("tanggal", hari_ini),
        detail=_baris_dengan_akun_dikenal(db, user_id, isi.get("detail", [])),
    )


def baca_banyak_transaksi(db: Session, user_id: str, jawaban: str) -> ParseDatasetResponse:
    isi = _baca_json(jawaban)
    if isi is None:
        return ParseDatasetResponse(items=[], raw_response=jawaban)
    hasil = []
    for transaksi in isi.get("items", []):
        detail = _baris_dengan_akun_dikenal(db, user_id, transaksi.get("detail", []))
        if not detail:
            continue
        hasil.append(
            DatasetItem(
                deskripsi=transaksi.get("deskripsi", ""),
                tanggal=transaksi.get("tanggal", date.today().isoformat()),
                detail=detail,
            )
        )
    return ParseDatasetResponse(items=hasil)


def baca_perubahan(db: Session, user_id: str, jawaban: str, transaksi_lama: dict) -> dict:
    isi = _baca_json(jawaban)
    if isi is None:
        return transaksi_lama
    detail = _baris_dengan_akun_dikenal(db, user_id, isi.get("detail", []))
    return {
        "deskripsi": isi.get("deskripsi", transaksi_lama.get("deskripsi", "")),
        "tanggal": isi.get("tanggal", transaksi_lama.get("tanggal", "")),
        "detail": [baris.model_dump() for baris in detail],
    }


def catat_transaksi(db: Session, user_id: str, transaksi: CreateJournalRequest) -> JurnalUmum:
    return buat_jurnal(
        db,
        no_bukti=next_no_bukti(db, f"CHT-{date.today():%Y%m%d}", user_id),
        tanggal=transaksi.tanggal,
        deskripsi=transaksi.deskripsi,
        detail=[JurnalDetailInputDTO(**baris.model_dump()) for baris in transaksi.detail],
        created_by_id=user_id,
    )

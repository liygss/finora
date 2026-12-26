"""Kenali kolom tanggal, nominal, dan keterangan di tabel transaksi, apa pun nama kolomnya."""

import re
from collections.abc import Iterable
from datetime import date, datetime, timedelta
from statistics import pstdev

import pandas as pd

from app.accounting.format import baca_nominal

TANGGAL = "tanggal"
DESKRIPSI = "deskripsi"
JUMLAH = "jumlah"
JENIS = "jenis"
KATEGORI = "kategori"
DEBIT = "debit"
KREDIT = "kredit"
PEMASUKAN = "pemasukan"
PENGELUARAN = "pengeluaran"
AKUN_DEBIT = "akun_debit"
AKUN_KREDIT = "akun_kredit"

KOLOM_NOMINAL = (JUMLAH, DEBIT, KREDIT, PEMASUKAN, PENGELUARAN)

ALIAS_KOLOM: dict[str, set[str]] = {
    TANGGAL: {
        "tanggal", "tgl", "date", "dates", "tanggal_transaksi", "tgl_transaksi",
        "tanggal_jurnal", "tanggal_bukti", "tgl_bukti", "hari", "hari_tanggal",
        "periode", "tgl_periode", "tanggal_periode", "tanggal_pembukuan",
        "transaction_date", "trans_date", "transactiondate", "journal_date",
        "posting_date", "post_date", "tgl_posting", "tgl_km", "tgl_nota",
        "tanggal_nota", "tanggal_invoice", "invoice_date", "tgl_invoice",
        "tanggal_waktu", "datetime", "waktu", "tgl_trans", "transaksi_tanggal",
    },
    DESKRIPSI: {
        "deskripsi", "keterangan", "uraian", "nama", "transaksi", "deskripsi_transaksi",
        "keterangan_transaksi", "nama_transaksi", "uraian_transaksi", "description",
        "descriptions", "item", "items", "memo", "note", "notes", "catatan", "detail",
        "keterangan_penjualan", "keterangan_pembelian", "item_description",
        "description_item", "itemdescription", "transaction_description",
        "deskripsi_kegiatan", "rincian", "remarks", "comment", "comments",
    },
    JUMLAH: {
        "jumlah", "nominal", "nilai", "total", "amount", "amounts", "harga",
        "harga_total", "total_harga", "jumlah_uang", "nilai_transaksi",
        "jumlah_transaksi", "subtotal", "total_transaksi", "total_pembayaran",
        "pembayaran", "uang", "jml", "jmlh", "besar",
        "total_bayar", "bayar", "nilai_bayar", "amount_transaction",
        "transaction_amount", "nominal_transaksi",
    },
    JENIS: {
        "jenis", "tipe", "type", "jenis_transaksi", "kategori_transaksi",
        "arus_kas", "cash_flow", "aliran", "jenis_arus_kas", "tipe_transaksi",
    },
    KATEGORI: {
        "kategori", "category", "categories", "grup", "kelompok", "kategori_akun",
        "golongan", "label",
    },
    DEBIT: {
        "debit", "debet", "d", "debit_uang", "jumlah_debit", "nominal_debit",
        "debit_amount", "debet_amount", "uang_debit", "jml_debit", "total_debit",
    },
    KREDIT: {
        "kredit", "credit", "k", "kredit_uang", "jumlah_kredit", "nominal_kredit",
        "kredit_amount", "credit_amount", "uang_kredit", "jml_kredit", "total_kredit",
    },
    PEMASUKAN: {
        "pemasukan", "penerimaan", "masuk", "uang_masuk", "jumlah_masuk",
        "total_masuk", "jumlah_penerimaan", "debit_masuk", "income", "inflow",
        "nominal_pemasukan", "pemasukan_rp",
    },
    PENGELUARAN: {
        "pengeluaran", "keluar", "uang_keluar", "jumlah_keluar", "total_keluar",
        "jumlah_pengeluaran", "kredit_keluar", "expense", "outflow",
        "nominal_pengeluaran", "pengeluaran_rp",
    },
    AKUN_DEBIT: {
        "akun_debit", "debit_akun", "akun_debet", "debet_akun", "account_debit",
        "debit_account", "nama_akun_debit", "nama_debit", "no_akun_debit",
        "kode_akun_debit", "akun_pengeluaran", "akun_beban",
    },
    AKUN_KREDIT: {
        "akun_kredit", "kredit_akun", "account_kredit", "credit_account",
        "nama_akun_kredit", "nama_kredit", "no_akun_kredit",
        "kode_akun_kredit", "akun_penerimaan", "akun_pendapatan",
    },
}
NAMA_LAIN_SELAIN_DESKRIPSI = {nama for kolom, daftar in ALIAS_KOLOM.items() if kolom != DESKRIPSI for nama in daftar}

KATA_METODE_BAYAR = {"metode", "cara", "payment", "method", "channel"}
KATA_BUKAN_NOMINAL = KATA_METODE_BAYAR | {
    "qty", "kuantitas", "quantity", "unit", "satuan", "diskon", "discount", "disc", "ppn", "pajak", "tax", "saldo",
    "balance", "stok", "stock", "bonus", "no", "nomor", "kode", "id", "jenis", "tipe", "nama", "golongan",
    "kategori", "kelompok", "label",
}
BOBOT_KATA_NOMINAL = {
    "total": 2.0, "nominal": 2.0, "jumlah": 2.0, "amount": 2.0, "pemasukan": 2.0, "penerimaan": 2.0, "inflow": 2.0,
    "subtotal": 1.0, "bayar": 1.0, "pengeluaran": 1.0, "keluar": 1.0, "nilai": 1.0, "debit": 1.0, "kredit": 1.0,
    "masuk": 0.5, "uang": 0.5, "harga": 0.5,
}
KATA_KETERANGAN = (
    "nama", "deskripsi", "keterangan", "uraian", "rincian", "catatan", "item", "kegiatan", "remark", "note",
    "barang", "transaksi",
)

BARIS_JUDUL_DICARI = 20
BARIS_CONTOH = 40
RASIO_ISI_COCOK = 0.6

HARI_NOL_EXCEL = date(1899, 12, 30)
AWALAN_BULAN = {
    awalan: str(nomor)
    for nomor, daftar in enumerate(
        ("jan", "feb peb", "mar", "apr", "mei may", "jun", "jul", "agu aug agt", "sep", "okt oct", "nov nop", "des dec"),
        start=1,
    )
    for awalan in daftar.split()
}
URUTAN_TANGGAL = ("%Y %m %d", "%Y%m%d", "%d %m %Y", "%m %d %Y", "%d %m %y")


class NilaiTidakTerbaca(ValueError):
    pass


def baca_tanggal(nilai) -> date:
    # NaN dan NaT tidak sama dengan dirinya sendiri.
    if nilai is None or nilai != nilai:
        raise NilaiTidakTerbaca("Tanggal kosong")
    if isinstance(nilai, datetime):
        return nilai.date()
    if isinstance(nilai, date):
        return nilai

    asli = str(nilai).strip()
    if re.fullmatch(r"[2-6]\d{4}(\.0+)?", asli):
        return HARI_NOL_EXCEL + timedelta(days=int(float(asli)))

    teks = re.sub(r"[t\s]+\d{1,2}:\d{2}.*$", "", asli.lower())
    teks = re.sub(r"[\s/.,-]+", " ", teks).strip()
    teks = re.sub(r"^([a-z]{3,}) (\d{1,2})\b", r"\2 \1", teks)
    teks = re.sub(r"[a-z]{3,}", lambda kata: AWALAN_BULAN.get(kata[0][:3], kata[0]), teks)
    for urutan in URUTAN_TANGGAL:
        try:
            return datetime.strptime(teks, urutan).date()
        except ValueError:
            continue
    raise NilaiTidakTerbaca(f"Tanggal '{asli}' tidak terbaca" if asli else "Tanggal kosong")


def baca_angka(nilai) -> float:
    angka = baca_nominal(nilai)
    if angka is None:
        raise NilaiTidakTerbaca(f"Tidak bisa baca nominal '{nilai}'")
    return angka


def _nama_baku(judul) -> str:
    nama = str(judul).lstrip("\ufeff").lower()
    return re.sub(r"[^a-z0-9]+", "_", nama).strip("_")


def _kata(judul) -> set[str]:
    return set(_nama_baku(judul).split("_"))


def bobot_nama_nominal(judul) -> float:
    """Seberapa jelas nama kolom menunjuk ke nominal transaksi; -1 kalau jelas bukan."""
    kata = _kata(judul)
    if kata & KATA_BUKAN_NOMINAL:
        return -1.0
    return max((BOBOT_KATA_NOMINAL[k] for k in kata if k in BOBOT_KATA_NOMINAL), default=0.0)


def _skor_kemiripan(nama: str, kolom: str) -> float:
    skor = 5.0 if kolom in nama else 0.0
    for alias in ALIAS_KOLOM[kolom]:
        if len(alias) < 4:
            continue
        if alias in nama:
            skor += len(alias)
        elif len(nama) >= 4 and nama in alias:
            skor += len(nama) * 0.5
    return skor


def _tebak_kolom(judul, terpakai: Iterable[str]) -> str | None:
    nama = _nama_baku(judul)
    calon = [kolom for kolom in ALIAS_KOLOM if kolom not in terpakai]
    if _kata(judul) & KATA_METODE_BAYAR:
        calon = [kolom for kolom in calon if kolom != JUMLAH]
    if nama in calon:
        return nama
    persis = next((kolom for kolom in calon if nama in ALIAS_KOLOM[kolom]), None)
    if persis:
        return persis
    termirip = max(calon, key=lambda kolom: _skor_kemiripan(nama, kolom), default=None)
    return termirip if termirip and _skor_kemiripan(nama, termirip) >= 4 else None


def petakan_kolom(daftar_judul: Iterable) -> dict[str, str]:
    """Judul asli ke nama baku. Kalau ada beberapa kolom nominal (subtotal, total), yang paling jelas dipilih."""
    peta: dict[str, str] = {}
    calon_jumlah = []
    for judul in daftar_judul:
        kolom = _tebak_kolom(judul, peta.values())
        if kolom == JUMLAH:
            calon_jumlah.append(judul)
        elif kolom:
            peta[judul] = kolom
    if calon_jumlah:
        peta[max(calon_jumlah, key=bobot_nama_nominal)] = JUMLAH
    return peta


def cari_baris_judul(daftar_baris: list[list]) -> int | None:
    """Nomor baris pertama yang menyebut tanggal dan nominal; di atasnya biasanya nama toko atau nomor rekening."""
    for nomor, baris in enumerate(daftar_baris[:BARIS_JUDUL_DICARI]):
        kolom = set(petakan_kolom(sel for sel in baris if not pd.isna(sel)).values())
        if TANGGAL in kolom and kolom & set(KOLOM_NOMINAL):
            return nomor
    return None


def _rasio_terbaca(isi: pd.Series, baca) -> float:
    contoh = isi.dropna().head(BARIS_CONTOH)
    if contoh.empty:
        return 0.0

    def terbaca(nilai) -> bool:
        try:
            baca(nilai)
        except NilaiTidakTerbaca:
            return False
        return True

    return sum(map(terbaca, contoh)) / len(contoh)


def berisi_tanggal(isi: pd.Series) -> bool:
    return _rasio_terbaca(isi, baca_tanggal) >= RASIO_ISI_COCOK


def berisi_angka(isi: pd.Series) -> bool:
    return _rasio_terbaca(isi, baca_angka) >= RASIO_ISI_COCOK


def _isi_cocok(tabel: pd.DataFrame, judul: str, kolom: str) -> bool:
    if _nama_baku(judul) == kolom:
        return True
    if kolom == TANGGAL:
        return berisi_tanggal(tabel[judul])
    return kolom not in KOLOM_NOMINAL or berisi_angka(tabel[judul])


def _cari_tanggal(tabel: pd.DataFrame) -> str | None:
    return next((judul for judul in tabel.columns if berisi_tanggal(tabel[judul])), None)


def _cari_nominal(tabel: pd.DataFrame) -> str | None:
    calon = {}
    for judul in tabel.columns:
        bobot = bobot_nama_nominal(judul)
        angka = [n for n in map(baca_nominal, tabel[judul].dropna().head(BARIS_CONTOH)) if n is not None]
        if bobot < 0 or len(angka) < 3 or not berisi_angka(tabel[judul]):
            continue
        calon[judul] = (bobot, any(n < 0 for n in angka), pstdev(angka))
    return max(calon, key=calon.get, default=None)


def _cari_deskripsi(tabel: pd.DataFrame) -> str | None:
    calon = {}
    for judul in tabel.columns:
        nama = _nama_baku(judul)
        isi = [str(nilai).strip() for nilai in tabel[judul].dropna().head(BARIS_CONTOH) if str(nilai).strip()]
        if not isi or nama in NAMA_LAIN_SELAIN_DESKRIPSI:
            continue
        if berisi_tanggal(tabel[judul]) or berisi_angka(tabel[judul]):
            continue
        panjang = sum(map(len, isi)) / len(isi)
        keragaman = len(set(isi)) / len(isi)
        calon[judul] = panjang + keragaman * 5 + sum(2 for kata in KATA_KETERANGAN if kata in nama)
    return max(calon, key=calon.get, default=None)


def kenali_kolom(tabel: pd.DataFrame) -> pd.DataFrame:
    """Tabel berisi kolom yang dikenali saja, dengan nama baku. Kolom yang namanya asing dikenali dari isinya."""
    peta = {
        judul: kolom for judul, kolom in petakan_kolom(tabel.columns).items() if _isi_cocok(tabel, judul, kolom)
    }

    def lengkapi(kolom: str, cari) -> None:
        judul = cari(tabel.drop(columns=list(peta)))
        if judul is not None:
            peta[judul] = kolom

    if TANGGAL not in peta.values():
        lengkapi(TANGGAL, _cari_tanggal)
    if not ada_nominal(peta.values()):
        lengkapi(JUMLAH, _cari_nominal)
    if DESKRIPSI not in peta.values():
        lengkapi(DESKRIPSI, _cari_deskripsi)
    return tabel[list(peta)].rename(columns=peta)


def ada_nominal(kolom: Iterable[str]) -> bool:
    kolom = set(kolom)
    return JUMLAH in kolom or {DEBIT, KREDIT} <= kolom or {PEMASUKAN, PENGELUARAN} <= kolom

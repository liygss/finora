"""Format penulisan yang lazim di Indonesia harus terbaca dengan nominal, tanggal, dan arah uang yang benar."""

import io
from datetime import date

import pandas as pd
import pytest

from app.accounting.format import baca_nominal
from app.database.models import Akun, UploadedFile
from app.services.ingestion.chunking import chunk_markdown
from app.services.ingestion.file_loader import FileTidakTerbaca, load_csv, load_xlsx
from app.services.ingestion.jurnal_dari_tabel import susun_jurnal
from app.services.ingestion.kolom_transaksi import baca_tanggal
from tests.test_csv_tolerant import t_user  # noqa: F401


@pytest.fixture()
def jurnal_dari_csv(db, t_user):  # noqa: F811
    berkas = UploadedFile(original_filename="mutasi.csv", stored_path="", file_type="csv", uploaded_by_id=t_user.id)
    db.add(berkas)
    db.commit()

    def susun(isi: str):
        daftar, catatan = susun_jurnal(db, load_csv(isi.encode()).get_transaction_dataframe(), berkas)
        kode = {akun.id: akun.kode_akun for akun in db.query(Akun)}
        return [
            (j.tanggal, float(j.detail[0].debit), kode[j.detail[0].akun_id], kode[j.detail[1].akun_id]) for j in daftar
        ], catatan

    return susun


@pytest.mark.parametrize("teks,nilai", [
    ("25.000", 25_000), ("25,000", 25_000), ("Rp25.000", 25_000), ("Rp. 25.000,-", 25_000),
    ("1.234.567,89", 1_234_567.89), ("1,234,567.89", 1_234_567.89), ("10,5", 10.5), ("25000.00", 25_000),
    ("-25.000", -25_000), ("(25.000)", -25_000), ("nan", None), ("2026-01-01", None), ("Transfer", None),
])
def test_baca_nominal(teks, nilai):
    assert baca_nominal(teks) == nilai


@pytest.mark.parametrize("teks,tanggal", [
    ("12 Agu 2026", date(2026, 8, 12)), ("12-Agu-26", date(2026, 8, 12)), ("5 Okt 2026", date(2026, 10, 5)),
    ("31 Des 2026", date(2026, 12, 31)), ("12-Jan-2026", date(2026, 1, 12)), ("Jan 5, 2026", date(2026, 1, 5)),
    ("5 Mei 2026 14:30", date(2026, 5, 5)),
])
def test_baca_tanggal_dengan_nama_bulan(teks, tanggal):
    assert baca_tanggal(teks) == tanggal


def test_csv_excel_indonesia_dengan_titik_koma_dan_titik_ribuan(jurnal_dari_csv):
    jurnal, catatan = jurnal_dari_csv(
        "Tanggal;Keterangan;Jumlah;Jenis\n"
        "05/01/2026;Penjualan kopi;25.000;masuk\n"
        "06/01/2026;Bayar listrik;Rp1.250.000;keluar\n"
    )
    assert catatan == []
    assert jurnal == [
        (date(2026, 1, 5), 25_000, "1-1000", "4-1000"),
        (date(2026, 1, 6), 1_250_000, "5-2200", "1-1000"),
    ]


MUTASI_BANK = [
    ["No. Rekening", "0123456789", None, None],
    ["Periode", "Januari 2026", None, None],
    [None, None, None, None],
    ["Tanggal", "Keterangan", "Debit", "Kredit"],
    ["05/01/2026", "Transfer dari pelanggan", None, "250.000"],
    ["tidak jelas", "Biaya admin", "2.500", None],
    ["07/01/2026", "Bayar internet", "350.000", None],
]


def test_judul_tabel_di_bawah_keterangan_rekening(jurnal_dari_csv):
    jurnal, catatan = jurnal_dari_csv("\n".join(";".join(sel or "" for sel in baris) for baris in MUTASI_BANK))
    assert jurnal == [
        (date(2026, 1, 5), 250_000, "1-1000", "4-1000"),
        (date(2026, 1, 7), 350_000, "5-2200", "1-1000"),
    ]
    assert catatan == ["Baris 6: Tanggal 'tidak jelas' tidak terbaca, dilewati"]


def test_excel_dengan_judul_laporan_di_atas_tabel():
    berkas = io.BytesIO()
    pd.DataFrame(MUTASI_BANK).to_excel(berkas, header=False, index=False)
    tabel = load_xlsx(berkas.getvalue()).get_transaction_dataframe()
    assert list(tabel.columns) == ["Tanggal", "Keterangan", "Debit", "Kredit"]
    assert list(tabel.index) == [5, 6, 7]


def test_satu_tanggal_rusak_tidak_menggagalkan_kolom_dengan_judul_lain(jurnal_dari_csv):
    jurnal, catatan = jurnal_dari_csv(
        "Tgl;Uraian;Nominal\n01/02/2026;Jual roti;10.000\nTotal;;\n02/02/2026;Jual teh;5.000\n03/02/2026;Jual kue;7.500\n"
    )
    assert [nominal for _, nominal, _, _ in jurnal] == [10_000, 5_000, 7_500]
    assert catatan == ["Baris 3: Tanggal 'Total' tidak terbaca, dilewati"]


def test_kolom_pemasukan_menentukan_arah_walau_keterangan_berkata_bayar(jurnal_dari_csv):
    jurnal, _ = jurnal_dari_csv(
        "Tanggal,Keterangan,Pemasukan,Pengeluaran\n2026-01-05,Pembayaran pelanggan,100000,\n2026-01-06,Retur penjualan,,20000\n"
    )
    assert [(debit, kredit) for _, _, debit, kredit in jurnal] == [("1-1000", "4-1000"), ("5-9000", "1-1000")]


def test_setoran_modal_tidak_dicatat_sebagai_pendapatan(jurnal_dari_csv):
    jurnal, _ = jurnal_dari_csv("tanggal,deskripsi,jumlah,tipe\n2026-01-01,Dana awal pemilik,5000000,Modal\n")
    assert jurnal[0][2:] == ("1-1000", "3-1000")


@pytest.mark.parametrize("isi,pesan", [
    ("deskripsi,jumlah\nJual teh,5000\n", "Kolom tanggal tidak ditemukan"),
    ("tanggal,deskripsi\n2026-01-01,Jual teh\n", "Kolom nominal tidak ditemukan"),
])
def test_kolom_wajib_yang_hilang_disebut_sekali(jurnal_dari_csv, isi, pesan):
    jurnal, catatan = jurnal_dari_csv(isi)
    assert jurnal == []
    assert len(catatan) == 1 and catatan[0].startswith(pesan)


def test_file_rusak_memberi_pesan_yang_bisa_ditindaklanjuti():
    with pytest.raises(FileTidakTerbaca, match="Baris 3 punya lebih banyak kolom"):
        load_csv(b"tanggal,deskripsi,jumlah\n2026-01-01,Jual teh,5000\n2026-01-02,Jual kopi,25,000\n")
    with pytest.raises(FileTidakTerbaca, match="kosong"):
        load_csv(b"\n\n")
    with pytest.raises(FileTidakTerbaca, match="rusak atau terkunci"):
        load_xlsx(b"bukan excel")


def test_potongan_teks_tidak_membuang_kata():
    kata = [f"kata{i}" for i in range(1000)]
    potongan = chunk_markdown("Pembuka\n\n# Judul\n\n" + " ".join(kata))
    assert potongan[0].content == "Pembuka"
    assert {k for p in potongan for k in p.content.split()} >= set(kata)
    assert all(len(p.content.split()) <= 400 for p in potongan)

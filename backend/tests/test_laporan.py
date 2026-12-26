"""Laporan keuangan harus seimbang dan cocok dengan dashboard dan berkas ekspornya."""

import io
from datetime import date

import pytest
from openpyxl import load_workbook

from app.accounting.format import format_rupiah
from app.database.models import Akun, JurnalDetail, JurnalUmum, KategoriAkun, SaldoNormal, User

AKUN = [
    ("1-1000", "Kas", KategoriAkun.ASET, SaldoNormal.DEBIT),
    ("1-2100", "Akumulasi Penyusutan", KategoriAkun.ASET, SaldoNormal.KREDIT),
    ("2-1000", "Utang Usaha", KategoriAkun.LIABILITAS, SaldoNormal.KREDIT),
    ("3-1000", "Modal Pemilik", KategoriAkun.MODAL, SaldoNormal.KREDIT),
    ("4-1000", "Pendapatan Penjualan", KategoriAkun.PENDAPATAN, SaldoNormal.KREDIT),
    ("4-1100", "Retur Penjualan", KategoriAkun.PENDAPATAN, SaldoNormal.DEBIT),
    ("5-1000", "Harga Pokok Penjualan", KategoriAkun.BEBAN, SaldoNormal.DEBIT),
    ("5-2000", "Beban Gaji", KategoriAkun.BEBAN, SaldoNormal.DEBIT),
]


@pytest.fixture()
def catat(auth_client, db):
    user = db.query(User).one()
    akun = {
        kode: Akun(user_id=user.id, kode_akun=kode, nama_akun=nama, kategori=kategori, saldo_normal=saldo_normal)
        for kode, nama, kategori, saldo_normal in AKUN
    }
    db.add_all(akun.values())
    db.commit()

    def _catat(tanggal: date, debit: str, kredit: str, jumlah: float):
        nomor = db.query(JurnalUmum).count() + 1
        db.add(JurnalUmum(
            no_bukti=f"JU-{nomor}", tanggal=tanggal, deskripsi="Contoh", created_by_id=user.id,
            detail=[
                JurnalDetail(akun_id=akun[debit].id, urutan=0, debit=jumlah),
                JurnalDetail(akun_id=akun[kredit].id, urutan=1, kredit=jumlah),
            ],
        ))
        db.commit()

    return _catat


def test_seimbang_walau_utang_dibayar_berlebih(auth_client, catat):
    catat(date(2025, 1, 2), "1-1000", "3-1000", 1_000_000)
    catat(date(2025, 1, 3), "2-1000", "1-1000", 300_000)
    posisi = auth_client.get("/accounting/laporan/posisi-keuangan").json()
    assert posisi["liabilitas"][0]["nilai"] == -300_000.0
    assert posisi["total_aset"] == posisi["total_liabilitas_dan_modal"] == 700_000.0
    assert posisi["is_balance"] is True
    assert auth_client.get("/accounting/laporan/calk").json()["catatan_tambahan"] == []


def test_kas_minus_dan_akumulasi_penyusutan_mengurangi_aset(auth_client, catat):
    catat(date(2025, 1, 2), "5-2000", "1-1000", 200_000)
    catat(date(2025, 1, 3), "5-2000", "1-2100", 50_000)
    posisi = auth_client.get("/accounting/laporan/posisi-keuangan").json()
    assert posisi["total_aset"] == posisi["laba_rugi_berjalan"] == -250_000.0
    assert posisi["is_balance"] is True


def test_retur_mengurangi_pendapatan(auth_client, catat):
    catat(date(2025, 1, 2), "1-1000", "4-1000", 1_000_000)
    catat(date(2025, 1, 3), "4-1100", "1-1000", 150_000)
    laba_rugi = auth_client.get("/accounting/laporan/laba-rugi").json()
    assert laba_rugi["total_pendapatan"] == laba_rugi["laba_bersih"] == 850_000.0


def test_dashboard_sama_dengan_laba_rugi_pada_rentang_yang_sama(auth_client, catat):
    catat(date(2024, 12, 30), "1-1000", "4-1000", 9_000_000)
    catat(date(2025, 1, 20), "1-1000", "4-1000", 1_000_000)
    catat(date(2025, 2, 5), "1-1000", "4-1000", 2_000_000)
    catat(date(2025, 2, 6), "5-1000", "1-1000", 700_000)
    catat(date(2025, 2, 7), "5-2000", "1-1000", 100_000)

    def laba_rugi(mulai, akhir):
        return auth_client.get("/accounting/laporan/laba-rugi", params={"tanggal_mulai": mulai, "tanggal_akhir": akhir}).json()

    ringkasan = auth_client.get("/dashboard/summary", params={"tanggal_per": "2025-02-28"}).json()
    februari = laba_rugi("2025-02-01", "2025-02-28")
    tahun_berjalan = laba_rugi("2025-01-01", "2025-02-28")
    assert ringkasan["laba_rugi_bulan_ini"] == februari["laba_bersih"] == 1_200_000.0
    assert ringkasan["laba_rugi_tahun_berjalan"] == tahun_berjalan["laba_bersih"] == 2_200_000.0
    beban_calk = auth_client.get("/accounting/laporan/calk", params={"tanggal_per": "2025-02-28"}).json()
    assert sum(p["nilai"] for p in beban_calk["rincian_pendapatan"]) == tahun_berjalan["total_pendapatan"]


def test_peringatan_hpp_memakai_hpp_bulan_yang_sama(auth_client, catat):
    catat(date(2025, 1, 5), "5-1000", "1-1000", 900_000)
    catat(date(2025, 2, 5), "1-1000", "4-1000", 1_000_000)
    peringatan = auth_client.get("/dashboard/alerts", params={"tanggal_per": "2025-02-28"}).json()["alerts"]
    assert any("HPP belum dicatat" in p["judul"] for p in peringatan)


def test_ekspor_excel_memuat_empat_laporan(auth_client, catat):
    catat(date(2024, 12, 2), "1-1000", "4-1000", 5_000_000)
    catat(date(2025, 1, 2), "1-1000", "4-1000", 1_250_000)
    unduhan = auth_client.get("/accounting/laporan/export-all", params={
        "tanggal_per": "2025-01-31", "tanggal_mulai": "2025-01-01", "tanggal_akhir": "2025-01-31",
    })
    buku = load_workbook(io.BytesIO(unduhan.content))
    assert buku.sheetnames == ["Neraca Saldo", "Laba Rugi", "Posisi Keuangan", "CALK"]
    lembar = buku["Laba Rugi"]
    assert lembar["A2"].value == "1 Januari 2025 sampai 31 Januari 2025"
    assert buku["Neraca Saldo"]["A2"].value == "Per 31 Januari 2025"
    laba_bersih = [baris for baris in lembar.iter_rows(min_row=4) if baris[1].value == "LABA BERSIH"][0][2]
    assert (laba_bersih.value, laba_bersih.number_format) == (1_250_000, "#,##0")


@pytest.mark.parametrize("nilai, teks", [(1_250_000, "Rp 1.250.000"), (1234.5, "Rp 1.234,50"), (-2000, "Rp -2.000")])
def test_format_rupiah(nilai, teks):
    assert format_rupiah(nilai) == teks

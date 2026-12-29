import pytest

from app.database.migration import COA_TEMPLATES
from tests.test_isolasi_pengguna import _daftar, _jurnal


@pytest.fixture()
def pengguna(setup_db):
    return _daftar("ani")


def _nama_akun(pengguna) -> dict[str, str]:
    return {akun["kode_akun"]: akun["nama_akun"] for akun in pengguna.get("/accounting/akun").json()}


@pytest.mark.parametrize("template", COA_TEMPLATES)
def test_akun_mengikuti_template_yang_dipilih(pengguna, template):
    assert pengguna.post("/setup/coa/apply-template", json={"template_id": template}).status_code == 200
    nama = _nama_akun(pengguna)
    for kode, nama_template, *_ in COA_TEMPLATES[template]["accounts"]:
        assert nama[kode] == nama_template


def test_akun_yang_sudah_dijurnal_tidak_berganti_nama(pengguna):
    assert _jurnal(pengguna, "JU-1", kredit="4-1000").status_code == 201
    pengguna.post("/setup/coa/apply-template", json={"template_id": "jasa"})
    nama = _nama_akun(pengguna)
    assert nama["4-1000"] == "Pendapatan Penjualan"
    assert nama["4-2000"] == "Pendapatan Proyek"


def test_akun_susunan_sendiri_menggantikan_akun_dasar_berkode_sama(pengguna):
    akun = [
        {"kode_akun": "1-1100", "nama_akun": "Kas laci", "kategori": "ASET", "saldo_normal": "DEBIT"},
        {"kode_akun": "4-7000", "nama_akun": "Jualan daring", "kategori": "PENDAPATAN", "saldo_normal": "KREDIT"},
    ]
    assert pengguna.post("/setup/coa/custom", json={"accounts": akun}).json()["accounts_added"] == 1
    nama = _nama_akun(pengguna)
    assert nama["1-1100"] == "Kas laci"
    assert nama["4-7000"] == "Jualan daring"


def test_uang_muka_pelanggan_bukan_aset():
    for template in COA_TEMPLATES.values():
        for _, nama, kategori, *_ in template["accounts"]:
            assert not ("pelanggan" in nama.lower() and kategori.value == "ASET"), nama

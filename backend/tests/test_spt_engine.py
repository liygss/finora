"""Tes hitungan SPT Tahunan Orang Pribadi: PTKP, tarif Pasal 17, dan penghasilan suami istri."""

import pytest

from app.accounting.spt_engine import hitung_pph_pasal_17, hitung_ptkp, hitung_spt

JUTA = 1_000_000


def spt(status: str, neto: float, tanggungan: int = 0, **identitas):
    return hitung_spt({
        "identitas": {"status_kawin": status, "tahun_pajak": 2025, **identitas},
        "penghasilan": {"pekerjaan": [{"penghasilan_neto": neto}]},
        "tanggungan": [{}] * tanggungan,
    })


@pytest.mark.parametrize("status, tanggungan, istri_digabung, nilai", [
    ("TK", 0, False, 54_000_000),
    ("TK", 2, False, 63_000_000),
    ("KK", 0, False, 58_500_000),
    ("KK", 3, False, 72_000_000),
    ("KK", 5, False, 72_000_000),
    ("KK", 0, True, 112_500_000),
    ("KK", 3, True, 126_000_000),
    ("HB", 0, False, 54_000_000),
    ("HB", 1, True, 58_500_000),
])
def test_ptkp(status, tanggungan, istri_digabung, nilai):
    assert hitung_ptkp(status, tanggungan, istri_digabung).nilai_ptkp == nilai


def test_uraian_ptkp_menyebut_tiap_bagian():
    assert hitung_ptkp("KK", 1, True).uraian == (
        "Diri sendiri Rp54.000.000, kawin Rp4.500.000, penghasilan istri digabung Rp54.000.000, "
        "1 tanggungan Rp4.500.000"
    )


def test_pkp_dibulatkan_ke_bawah_ke_ribuan():
    hasil = hitung_pph_pasal_17(113_450_900)
    assert hasil.pkp == 113_450_000
    assert hasil.pph_terutang == 11_017_500


def test_pkp_di_atas_lima_miliar():
    hasil = hitung_pph_pasal_17(6_000 * JUTA)
    assert hasil.pph_terutang == 1_444_000_000 + 350_000_000
    assert hasil.rincian[-1]["lapisan"] == "di atas 5,000,000,000"


def test_penghasilan_istri_digabung_menambah_ptkp():
    hasil = spt("KK", 230 * JUTA, 1, istri_digabung=True)
    assert hasil.angka_10 == 117 * JUTA
    assert hasil.angka_11 == 113 * JUTA
    assert hasil.angka_12 == 10_950_000


@pytest.mark.parametrize("neto, neto_pasangan, tanggungan, gabungan, bagian", [
    (150, 80, 1, 10_950_000, 7_141_304),
    (80, 150, 1, 10_950_000, 3_808_696),
    # Contoh NPWP suami istri terpisah di pajak.go.id.
    (200, 300, 1, 64_750_000, 25_900_000),
    (300, 200, 1, 64_750_000, 38_850_000),
])
def test_istri_lapor_sendiri_dibagi_sebanding(neto, neto_pasangan, tanggungan, gabungan, bagian):
    for status in ("MT", "PH"):
        hasil = spt(status, neto * JUTA, tanggungan, neto_pasangan=neto_pasangan * JUTA)
        assert hasil.pph_gabungan == gabungan
        assert hasil.angka_12 == bagian


def test_neto_pasangan_kosong_diberi_catatan():
    hasil = spt("MT", 150 * JUTA)
    assert hasil.angka_10 == 58_500_000
    assert hasil.pph_gabungan == 0
    assert any("pasangan belum diisi" in catatan for catatan in hasil.catatan)


def test_isian_pasangan_diabaikan_untuk_status_lain():
    assert spt("HB", 150 * JUTA, istri_digabung=True, neto_pasangan=80 * JUTA).angka_12 == 8_400_000
    assert spt("TK", 150 * JUTA, istri_digabung=True, neto_pasangan=80 * JUTA).angka_12 == 8_400_000


def test_rugi_tidak_menjadi_pajak_negatif():
    hasil = spt("MT", -20 * JUTA, neto_pasangan=300 * JUTA)
    assert hasil.angka_12 == 0


def test_endpoint_hitung_spt(auth_client):
    respons = auth_client.post("/spt/hitung", json={"form_type": "1770S", "data": {
        "identitas": {"status_kawin": "MT", "neto_pasangan": 80 * JUTA, "tahun_pajak": 2025},
        "penghasilan": {"pekerjaan": [{"penghasilan_neto": 150 * JUTA}]},
        "tanggungan": [{"nama": "Anak"}],
    }})
    assert respons.status_code == 200
    assert respons.json()["angka_12"] == 7_141_304
    assert respons.json()["pph_gabungan"] == 10_950_000

"""Unit tests untuk tax_engine: PPh Final UMKM & PPN."""

from datetime import date

import pytest

from app.accounting.tax_engine import (
    TARIF_PPN_UMUM,
    TARIF_PPN_BARANG_MEWAH,
    ProfilPajak,
    hitung_pph_final_umkm,
    hitung_ppn,
    hitung_ppn_dari_harga_termasuk_pajak,
    periksa_kelayakan,
)

JUTA = 1_000_000


def orang_pribadi(**ubahan) -> ProfilPajak:
    isi = {"tahun_pajak": 2026, "jenis_wajib_pajak": "orang_pribadi", "omzet_tahun_lalu": 900 * JUTA}
    return ProfilPajak(**isi | ubahan)


def badan(jenis: str, terdaftar: date | None, tahun: int, omzet: float = 900 * JUTA, **ubahan) -> ProfilPajak:
    return ProfilPajak(tahun, jenis, tanggal_terdaftar=terdaftar, omzet_tahun_lalu=omzet, **ubahan)


# ===========================================================================
# PPh Final UMKM
# ===========================================================================

class TestPPhFinalUMKM:

    def test_wp_op_omzet_bawah_bebas_pajak(self):
        h = hitung_pph_final_umkm(40 * JUTA, 0, orang_pribadi())
        assert h.pph_final_terutang == 0
        assert h.omzet_kena_pajak == 0
        assert "Rp500 juta" in h.catatan

    def test_wp_op_tepat_sampai_500jt_bebas(self):
        h = hitung_pph_final_umkm(50 * JUTA, 450 * JUTA, orang_pribadi())
        assert h.pph_final_terutang == 0
        assert h.omzet_kena_pajak == 0

    def test_wp_op_melewati_500jt_hanya_kelebihan(self):
        h = hitung_pph_final_umkm(60 * JUTA, 480 * JUTA, orang_pribadi())
        assert h.omzet_kumulatif_tahun_berjalan == 540 * JUTA
        assert h.omzet_kena_pajak == 40 * JUTA
        assert h.pph_final_terutang == 200_000

    def test_wp_op_sudah_di_atas_500jt_kena_seluruh_omzet_bulan(self):
        h = hitung_pph_final_umkm(200 * JUTA, 600 * JUTA, orang_pribadi())
        assert h.omzet_kena_pajak == 200 * JUTA
        assert h.pph_final_terutang == 1_000_000

    def test_wp_badan_tidak_dapat_fasilitas_500jt(self):
        h = hitung_pph_final_umkm(100 * JUTA, 0, badan("pt", date(2024, 3, 1), 2026))
        assert h.omzet_kena_pajak == 100 * JUTA
        assert h.pph_final_terutang == 500_000

    def test_pt_perorangan_tidak_dapat_fasilitas_500jt(self):
        h = hitung_pph_final_umkm(100 * JUTA, 0, orang_pribadi(jenis_wajib_pajak="pt_perorangan"))
        assert h.pph_final_terutang == 500_000

    def test_lewat_4_8_miliar_di_tengah_tahun_tetap_setengah_persen(self):
        h = hitung_pph_final_umkm(50 * JUTA, 4_780 * JUTA, orang_pribadi())
        assert h.pph_final_terutang == 250_000
        assert "tarif umum mulai 2027" in h.catatan

    @pytest.mark.parametrize("omzet_per_bulan, pph_setahun", [
        ([70, 130, 80, 120, 100, 120, 80, 80, 60, 140, 100, 120], 3_500_000),
        ([50, 50, 20, 80, 100, 60, 100, 40, 50, 50, 50, 100], 1_250_000),
    ])
    def test_setahun_sama_dengan_contoh_pmk_164_2023(self, omzet_per_bulan, pph_setahun):
        kumulatif = total = 0
        for omzet in omzet_per_bulan:
            total += hitung_pph_final_umkm(omzet * JUTA, kumulatif * JUTA, orang_pribadi()).pph_final_terutang
            kumulatif += omzet
        assert total == pph_setahun

    def test_pajak_tidak_ditulis_nol_kalau_tarif_tidak_berlaku(self):
        h = hitung_pph_final_umkm(100 * JUTA, 0, badan("pt", date(2023, 3, 1), 2026))
        assert h.kelayakan == "tidak_bisa"
        assert h.pph_final_terutang is None
        assert h.omzet_kena_pajak is None
        assert "habis di tahun pajak 2025" in h.catatan
        assert "Pasal 59" in h.dasar_hukum

    def test_omzet_negatif_raises(self):
        with pytest.raises(ValueError, match="negatif"):
            hitung_pph_final_umkm(-100, 0, orang_pribadi())

    def test_kumulatif_negatif_raises(self):
        with pytest.raises(ValueError, match="negatif"):
            hitung_pph_final_umkm(100, -500, orang_pribadi())

    def test_omzet_tahun_lalu_negatif_raises(self):
        with pytest.raises(ValueError, match="negatif"):
            hitung_pph_final_umkm(100, 0, orang_pribadi(omzet_tahun_lalu=-1))


class TestKelayakan:
    """Kasus dari penjelasan PP 20/2026 dan PP 55/2022."""

    @pytest.mark.parametrize("profil, status", [
        (orang_pribadi(tahun_pajak=2025), "bisa"),
        (orang_pribadi(), "bisa"),
        (orang_pribadi(omzet_tahun_lalu=4_800 * JUTA), "bisa"),
        (orang_pribadi(omzet_tahun_lalu=4_800 * JUTA + 1), "tidak_bisa"),
        (orang_pribadi(omzet_tahun_lalu=1_500 * JUTA, omzet_lain_tahun_lalu=3_500 * JUTA), "bisa"),
        (orang_pribadi(tahun_pajak=2027, omzet_tahun_lalu=1_500 * JUTA, omzet_lain_tahun_lalu=3_500 * JUTA), "tidak_bisa"),
        (orang_pribadi(jenis_penghasilan="jasa_keahlian"), "tidak_bisa"),
        (orang_pribadi(jenis_penghasilan="final_lain"), "tidak_bisa"),
        (orang_pribadi(pernah_keluar_skema=True), "tidak_bisa"),
    ])
    def test_orang_pribadi(self, profil, status):
        assert periksa_kelayakan(profil).status == status

    @pytest.mark.parametrize("tahun, usaha, lain, penghasilan, status", [
        (2027, 1_000, 5_500, "usaha", "tidak_bisa"),
        (2027, 500, 2_500, "usaha", "bisa"),
        (2027, 2_000, 1_500, "usaha", "bisa"),
        (2026, 1_000, 2_500, "jasa_keahlian", "bisa"),
        (2027, 1_000, 2_500, "jasa_keahlian", "tidak_bisa"),
        (2026, 2_500, 3_000, "usaha", "bisa"),
        (2027, 2_500, 3_000, "usaha", "tidak_bisa"),
    ])
    def test_pt_perorangan(self, tahun, usaha, lain, penghasilan, status):
        profil = ProfilPajak(
            tahun, "pt_perorangan", penghasilan, omzet_tahun_lalu=usaha * JUTA, omzet_lain_tahun_lalu=lain * JUTA
        )
        assert periksa_kelayakan(profil).status == status

    @pytest.mark.parametrize("jenis, terdaftar, tahun, status", [
        ("koperasi", date(2028, 5, 2), 2031, "bisa"),
        ("koperasi", date(2028, 5, 2), 2032, "tidak_bisa"),
        ("koperasi", date(2023, 6, 16), 2029, "bisa"),
        ("koperasi", date(2023, 6, 16), 2030, "tidak_bisa"),
        ("koperasi", date(2021, 1, 1), 2026, "bisa"),
        ("koperasi", date(2020, 1, 1), 2026, "tidak_bisa"),
        ("cv", date(2023, 6, 20), 2026, "bisa"),
        ("cv", date(2023, 6, 20), 2027, "tidak_bisa"),
        ("cv", date(2022, 12, 27), 2025, "bisa"),
        ("cv", date(2022, 12, 27), 2026, "tidak_bisa"),
        ("firma", date(2026, 4, 21), 2029, "bisa"),
        ("firma", date(2026, 4, 22), 2026, "tidak_bisa"),
        ("pt", date(2022, 12, 27), 2025, "tidak_bisa"),
        ("pt", date(2024, 3, 1), 2026, "bisa"),
        ("pt", date(2026, 5, 1), 2026, "tidak_bisa"),
        ("bumdes", date(2015, 2, 1), 2025, "bisa"),
        ("bumdes", date(2022, 2, 1), 2026, "tidak_bisa"),
    ])
    def test_masa_peralihan_badan(self, jenis, terdaftar, tahun, status):
        assert periksa_kelayakan(badan(jenis, terdaftar, tahun)).status == status

    def test_firma_dengan_jasa_keahlian_tidak_bisa(self):
        profil = badan("firma", date(2024, 3, 1), 2026, jenis_penghasilan="jasa_keahlian")
        assert periksa_kelayakan(profil).status == "tidak_bisa"

    @pytest.mark.parametrize("profil, kurang", [
        (ProfilPajak(2026), ["jenis wajib pajak", "omzet usaha tahun lalu"]),
        (orang_pribadi(omzet_tahun_lalu=None), ["omzet usaha tahun lalu"]),
        (badan("cv", None, 2026), ["tanggal terdaftar"]),
        (orang_pribadi(tahun_pajak=2024), []),
        (badan("cv", date(2027, 1, 1), 2026), []),
    ])
    def test_belum_pasti_menyebut_data_yang_kurang(self, profil, kurang):
        kelayakan = periksa_kelayakan(profil)
        assert kelayakan.status == "belum_pasti"
        assert kelayakan.data_kurang == kurang
        assert kelayakan.alasan

    def test_setiap_penolakan_punya_dasar_hukum(self):
        ditolak = [
            orang_pribadi(jenis_penghasilan="jasa_keahlian"), orang_pribadi(jenis_penghasilan="final_lain"),
            orang_pribadi(pernah_keluar_skema=True), orang_pribadi(omzet_tahun_lalu=5_000 * JUTA),
            badan("cv", date(2020, 1, 1), 2026), badan("pt", date(2026, 5, 1), 2026),
        ]
        for kelayakan in map(periksa_kelayakan, ditolak):
            assert kelayakan.status == "tidak_bisa"
            assert "Pasal" in kelayakan.dasar_hukum


# ===========================================================================
# PPN
# ===========================================================================

class TestPPN:

    def test_ppn_dari_dpp_11_persen(self):
        h = hitung_ppn(dasar_pengenaan_pajak=1_000_000)
        assert h.dasar_pengenaan_pajak == 1_000_000
        assert h.tarif_digunakan == TARIF_PPN_UMUM
        expected_ppn = round(1_000_000 * 0.11, 2)
        assert h.ppn == expected_ppn
        assert h.harga_termasuk_ppn == round(1_000_000 + expected_ppn, 2)
        assert h.catatan  # catatan tidak kosong

    def test_ppn_dari_dpp_12_persen_mewah(self):
        h = hitung_ppn(dasar_pengenaan_pajak=1_000_000, barang_mewah=True)
        assert h.tarif_digunakan == TARIF_PPN_BARANG_MEWAH
        expected_ppn = round(1_000_000 * 0.12, 2)
        assert h.ppn == expected_ppn
        assert "12%" in h.catatan or "PPnBM" in h.catatan

    def test_ppn_dari_harga_termasuk_ppn_11_persen(self):
        harga = 1_110_000  # DPP = 1_000_000, PPN = 110_000
        h = hitung_ppn_dari_harga_termasuk_pajak(harga)
        assert h.harga_termasuk_ppn == harga
        assert h.tarif_digunakan == TARIF_PPN_UMUM
        # DPP = 1_110_000 / 1.11 ≈ 1_000_000
        assert h.dasar_pengenaan_pajak == pytest.approx(1_000_000, abs=1)
        assert h.ppn == pytest.approx(110_000, abs=1)

    def test_ppn_dari_harga_termasuk_ppn_12_persen_mewah(self):
        harga = 1_120_000  # DPP = 1_000_000, PPN = 120_000
        h = hitung_ppn_dari_harga_termasuk_pajak(harga, barang_mewah=True)
        assert h.tarif_digunakan == TARIF_PPN_BARANG_MEWAH
        assert h.dasar_pengenaan_pajak == pytest.approx(1_000_000, abs=1)
        assert h.ppn == pytest.approx(120_000, abs=1)
        assert h.catatan

    def test_ppn_konsistensi_dpp_ppn(self):
        """dpp + ppn harus ~= harga_termasuk_ppn (selisih <= 1 karena rounding)."""
        h = hitung_ppn(dasar_pengenaan_pajak=3_456_789)
        assert abs(h.dasar_pengenaan_pajak + h.ppn - h.harga_termasuk_ppn) <= 1

    def test_ppn_dari_harga_konsistensi(self):
        harga = 2_777_500
        h = hitung_ppn_dari_harga_termasuk_pajak(harga)
        assert abs(h.dasar_pengenaan_pajak + h.ppn - h.harga_termasuk_ppn) <= 1

    def test_ppn_dpp_negatif_raises(self):
        with pytest.raises(ValueError, match="negatif"):
            hitung_ppn(dasar_pengenaan_pajak=-100)

    def test_ppn_harga_negatif_raises(self):
        with pytest.raises(ValueError, match="negatif"):
            hitung_ppn_dari_harga_termasuk_pajak(-100)


# ===========================================================================
# Endpoint integration (minimal, memakai auth_client dari conftest)
# ===========================================================================

class TestTaxEndpoints:

    def test_pph_final_umkm_endpoint(self, auth_client):
        resp = auth_client.post("/accounting/pajak/pph-final-umkm", json={
            "omzet_bulan_ini": 100_000_000,
            "omzet_kumulatif_sebelum_bulan_ini": 480_000_000,
            "jenis_wajib_pajak": "orang_pribadi",
            "tahun_pajak": 2026,
            "omzet_tahun_lalu": 900_000_000,
        })
        assert resp.status_code == 200
        body = resp.json()
        assert body["omzet_kumulatif_tahun_berjalan"] == 580_000_000
        assert body["omzet_kena_pajak"] == 80_000_000
        assert body["pph_final_terutang"] == round(80_000_000 * 0.005, 2)

    def test_pph_final_umkm_badan_endpoint(self, auth_client):
        resp = auth_client.post("/accounting/pajak/pph-final-umkm", json={
            "omzet_bulan_ini": 100_000_000,
            "omzet_kumulatif_sebelum_bulan_ini": 0,
            "jenis_wajib_pajak": "cv",
            "tahun_pajak": 2026,
            "tanggal_terdaftar": "2023-06-20",
            "omzet_tahun_lalu": 900_000_000,
        })
        assert resp.status_code == 200
        body = resp.json()
        # Badan: seluruh omzet kena
        assert body["omzet_kena_pajak"] == 100_000_000

    def test_pph_tanpa_data_kelayakan_tidak_menjadi_nol(self, auth_client):
        body = auth_client.post("/accounting/pajak/pph-final-umkm", json={"omzet_bulan_ini": 100_000_000}).json()
        assert body["kelayakan"] == "belum_pasti"
        assert body["pph_final_terutang"] is None
        assert body["data_kurang"] == ["jenis wajib pajak", "omzet usaha tahun lalu"]

    def test_ppn_dari_dpp_endpoint(self, auth_client):
        resp = auth_client.post("/accounting/pajak/ppn", json={
            "nilai": 1_000_000,
            "sudah_termasuk_ppn": False,
            "barang_mewah": False,
        })
        assert resp.status_code == 200
        body = resp.json()
        assert body["tarif_digunakan"] == pytest.approx(0.11)
        assert body["ppn"] == pytest.approx(110_000, abs=1)
        assert "catatan" in body

    def test_ppn_dari_harga_termasuk_endpoint(self, auth_client):
        resp = auth_client.post("/accounting/pajak/ppn", json={
            "nilai": 1_110_000,
            "sudah_termasuk_ppn": True,
            "barang_mewah": False,
        })
        assert resp.status_code == 200
        body = resp.json()
        assert body["dasar_pengenaan_pajak"] == pytest.approx(1_000_000, abs=1)

    def test_ppn_mewah_endpoint(self, auth_client):
        resp = auth_client.post("/accounting/pajak/ppn", json={
            "nilai": 1_000_000,
            "sudah_termasuk_ppn": False,
            "barang_mewah": True,
        })
        assert resp.status_code == 200
        body = resp.json()
        assert body["tarif_digunakan"] == pytest.approx(0.12)

    def test_pph_negatif_omzet_returns_error(self, auth_client):
        resp = auth_client.post("/accounting/pajak/pph-final-umkm", json={
            "omzet_bulan_ini": -100,
            "omzet_kumulatif_sebelum_bulan_ini": 0,
        })
        assert resp.status_code == 400 or resp.status_code == 422

    def test_ppn_negatif_returns_error(self, auth_client):
        resp = auth_client.post("/accounting/pajak/ppn", json={
            "nilai": -100,
            "sudah_termasuk_ppn": False,
            "barang_mewah": False,
        })
        assert resp.status_code == 400 or resp.status_code == 422

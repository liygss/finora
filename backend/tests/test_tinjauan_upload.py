"""Tinjauan sebelum menyimpan harus sama dengan jurnal yang akhirnya terbentuk."""

import pytest

from app.database.models import JurnalUmum
from app.services.ingestion import ingestion_pipeline
from tests.test_isolasi_pengguna import _daftar

CSV = (
    "tanggal,deskripsi,jumlah,jenis,kategori\n"
    "2026-03-01,Penjualan tunai,142000,masuk,penjualan\n"
    "tanggal salah,Penjualan tunai,50000,masuk,penjualan\n"
    "2026-03-02,Bayar listrik,200000,keluar,operasional\n"
)


@pytest.fixture()
def ani(setup_db, monkeypatch):
    monkeypatch.setattr(ingestion_pipeline, "_rag_background", lambda *args: None)
    return _daftar("ani")


def _unggah(client):
    unggahan = client.post("/upload/file", files={"file": ("maret.csv", CSV, "text/csv")})
    assert unggahan.status_code == 201, unggahan.text
    return unggahan.json()["id"]


def test_tinjauan_tidak_menyimpan_dan_sama_dengan_hasil_commit(ani, db):
    upload_id = _unggah(ani)

    tinjauan = ani.get(f"/upload/{upload_id}/tinjauan").json()

    assert tinjauan["berisi_transaksi"] is True
    assert [j["jumlah"] for j in tinjauan["jurnal"]] == [142000, 200000]
    assert tinjauan["jurnal"][0]["akun_debit"].startswith("1-1000 ")
    assert len(tinjauan["baris_dilewati"]) == 1
    assert "Baris 3" in tinjauan["baris_dilewati"][0]
    assert db.query(JurnalUmum).count() == 0

    assert ani.post(f"/upload/{upload_id}/commit").json()["journal_count"] == 2
    tersimpan = {j["no_bukti"] for j in ani.get("/accounting/jurnal").json()}
    assert tersimpan == {j["no_bukti"] for j in tinjauan["jurnal"]}
    assert ani.get(f"/upload/{upload_id}/tinjauan").status_code == 400


def test_tinjauan_file_orang_lain_ditolak(ani):
    assert _daftar("budi").get(f"/upload/{_unggah(ani)}/tinjauan").status_code == 404

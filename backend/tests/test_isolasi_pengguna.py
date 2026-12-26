"""Pengguna A tidak boleh melihat, mengubah, atau terhalang oleh data pengguna B."""

import csv
import io
from datetime import date

import pytest
from fastapi.testclient import TestClient
from qdrant_client import QdrantClient

from app.database.models import (
    ChatSession,
    JurnalUmum,
    SptTahunan,
    StatusUpload,
    UploadedFile,
    User,
)
from app.main import app
from app.rag import rag_pipeline, retriever
from app.routers import chatbot_jurnal
from app.services import konsultasi_pajak
from app.services.ingestion import ingestion_pipeline, qdrant_service

PASSWORD = "Contoh1234!"
VEKTOR = [1.0] + [0.0] * 383


def _daftar(nama: str) -> TestClient:
    client = TestClient(app, raise_server_exceptions=False)
    email = f"{nama}@example.com"
    daftar = client.post(
        "/auth/register",
        json={"email": email, "password": PASSWORD, "full_name": nama, "company_name": f"Toko {nama}"},
    )
    assert daftar.status_code == 201, daftar.text
    masuk = client.post("/auth/login", json={"email": email, "password": PASSWORD})
    assert masuk.status_code == 200, masuk.text
    return client


@pytest.fixture()
def pengguna_a(setup_db):
    return _daftar("ani")


@pytest.fixture()
def pengguna_b(setup_db):
    return _daftar("budi")


def _user_id(db, nama: str) -> str:
    return db.query(User).filter(User.email == f"{nama}@example.com").one().id


def _jurnal(client, no_bukti, tanggal="2026-03-05", debit="1-1000", kredit="4-1000", nominal=100_000):
    return client.post("/accounting/jurnal", json={
        "no_bukti": no_bukti,
        "tanggal": tanggal,
        "deskripsi": "Penjualan contoh",
        "detail": [
            {"kode_akun": debit, "debit": nominal, "kredit": 0},
            {"kode_akun": kredit, "debit": 0, "kredit": nominal},
        ],
    })


def _jurnal_chat(client, tanggal):
    return client.post("/chatbot/create-journal", json={
        "deskripsi": "Jual tunai",
        "tanggal": tanggal,
        "detail": [
            {"kode_akun": "1-1000", "debit": 1000, "kredit": 0},
            {"kode_akun": "4-1000", "debit": 0, "kredit": 1000},
        ],
    })


def _buat_akun(client, kode="5-7777", nama="Rahasia Ani"):
    return client.post("/accounting/akun", json={
        "kode_akun": kode, "nama_akun": nama, "kategori": "BEBAN", "saldo_normal": "DEBIT",
    })


class TestDaftarAkun:
    def test_pengguna_baru_punya_akun_default(self, pengguna_a):
        kode = {a["kode_akun"] for a in pengguna_a.get("/accounting/akun").json()}
        assert {"1-1000", "3-3000", "4-1000", "5-9000"} <= kode

    def test_akun_baru_tidak_terlihat_pengguna_lain(self, pengguna_a, pengguna_b):
        assert _buat_akun(pengguna_a).status_code == 201
        assert "Rahasia Ani" in pengguna_a.get("/accounting/akun").text
        assert "Rahasia Ani" not in pengguna_b.get("/accounting/akun").text

    def test_kode_akun_sama_boleh_dipakai_dua_pengguna(self, pengguna_a, pengguna_b):
        assert _buat_akun(pengguna_a).status_code == 201
        assert _buat_akun(pengguna_b, nama="Beban Budi").status_code == 201
        assert _buat_akun(pengguna_b, nama="Beban Budi 2").status_code == 409

    def test_akun_custom_dari_setup_tidak_terlihat_pengguna_lain(self, pengguna_a, pengguna_b):
        akun = [
            {"kode_akun": f"5-77{i}0", "nama_akun": f"Rahasia Ani {i}", "kategori": "BEBAN", "saldo_normal": "DEBIT"}
            for i in range(2)
        ]
        hasil = pengguna_a.post("/setup/coa/custom", json={"accounts": akun})
        assert hasil.json()["accounts_added"] == 2
        assert "Rahasia Ani" not in pengguna_b.get("/accounting/akun").text
        assert pengguna_b.post("/setup/coa/custom", json={"accounts": akun}).json()["accounts_added"] == 2

    def test_template_akun_hanya_untuk_pemohon(self, pengguna_a, pengguna_b):
        assert pengguna_a.post("/setup/coa/apply-template", json={"template_id": "manufaktur"}).status_code == 200
        assert "Beban Overhead Pabrik" in pengguna_a.get("/accounting/akun").text
        assert "Beban Overhead Pabrik" not in pengguna_b.get("/accounting/akun").text

    def test_akun_pengguna_lain_tidak_bisa_dijurnal(self, pengguna_a, pengguna_b):
        _buat_akun(pengguna_a)
        hasil = _jurnal(pengguna_b, "JU-001", debit="5-7777", kredit="1-1000")
        assert hasil.status_code == 400
        assert "Rahasia Ani" not in hasil.text

    @pytest.mark.parametrize("path, body", [
        ("/chatbot/parse-transaction", {"message": "bayar rahasia"}),
        ("/chatbot/parse-dataset", {"message": "bayar rahasia"}),
        ("/chatbot/update-transaction", {"current_transaction": {}, "update_command": "ubah"}),
    ])
    def test_prompt_asisten_tidak_memuat_akun_pengguna_lain(self, pengguna_a, pengguna_b, monkeypatch, path, body):
        prompt = []

        def _llm(messages, **_):
            prompt.append(messages[0]["content"])
            return '{"detail": [{"kode_akun": "5-7777"}], "items": [{"detail": [{"kode_akun": "5-7777"}]}]}'

        monkeypatch.setattr(chatbot_jurnal, "chat_completion", _llm)
        _buat_akun(pengguna_a)

        assert "5-7777" in pengguna_a.post(path, json=body).text
        assert "Rahasia Ani" in prompt[-1]
        assert "5-7777" not in pengguna_b.post(path, json=body).text
        assert "Rahasia Ani" not in prompt[-1]


class TestNomorBukti:
    def test_nomor_sama_boleh_dipakai_dua_pengguna(self, pengguna_a, pengguna_b):
        assert _jurnal(pengguna_a, "JU-001").status_code == 201
        assert _jurnal(pengguna_b, "JU-001").status_code == 201
        assert _jurnal(pengguna_b, "JU-001").status_code == 400

    def test_jurnal_asisten_tidak_bentrok(self, pengguna_a, pengguna_b):
        hari_ini = date.today().isoformat()
        for client in (pengguna_a, pengguna_b):
            nomor = []
            for tanggal in ("2024-06-01", "2024-06-01", hari_ini, hari_ini):
                hasil = _jurnal_chat(client, tanggal)
                assert hasil.status_code == 200, hasil.text
                nomor.append(hasil.json()["no_bukti"][-3:])
            assert nomor == ["001", "002", "003", "004"]

    def test_dataset_asisten_tersimpan_semua(self, pengguna_a, pengguna_b):
        item = {
            "deskripsi": "Jual tunai", "tanggal": "2024-06-01",
            "detail": [
                {"kode_akun": "1-1000", "debit": 1000, "kredit": 0},
                {"kode_akun": "4-1000", "debit": 0, "kredit": 1000},
            ],
        }
        for client in (pengguna_a, pengguna_b, pengguna_b):
            hasil = client.post("/chatbot/create-dataset", json={"items": [item, item]})
            assert hasil.json()["total"] == 2, hasil.text

    def test_tutup_buku_dua_pengguna_di_tahun_yang_sama(self, pengguna_a, pengguna_b):
        for client in (pengguna_a, pengguna_b):
            _jurnal(client, "JU-001", tanggal="2025-03-05")
            hasil = client.post("/accounting/tutup-buku", json={"tahun": 2025})
            assert hasil.status_code == 201, hasil.text
            assert hasil.json()["jurnal_penutup_no_bukti"] == "PBK-2025-001"


class TestPembukuan:
    def test_jurnal_laporan_dan_dashboard_terpisah(self, pengguna_a, pengguna_b):
        _jurnal(pengguna_a, "JU-RAHASIA", nominal=987_654)

        for path in (
            "/accounting/jurnal",
            "/accounting/buku-besar/1-1000",
            "/accounting/laporan/neraca-saldo?tanggal_per=2026-12-31",
            "/accounting/laporan/laba-rugi?tanggal_mulai=2026-01-01&tanggal_akhir=2026-12-31",
            "/accounting/laporan/posisi-keuangan?tanggal_per=2026-12-31",
            "/accounting/laporan/calk?tanggal_per=2026-12-31",
            "/accounting/laporan/neraca-saldo/export?format=csv&tanggal_per=2026-12-31",
            "/dashboard/summary?tanggal_per=2026-03-31",
            "/dashboard/kategori?tanggal_per=2026-03-31",
        ):
            milik_a, milik_b = pengguna_a.get(path), pengguna_b.get(path)
            assert milik_a.status_code == milik_b.status_code == 200, (path, milik_a.text, milik_b.text)
            assert "987654" not in milik_b.text and "JU-RAHASIA" not in milik_b.text, path

        assert "987654" in pengguna_a.get("/accounting/buku-besar/1-1000").text

    def test_reset_data_tidak_menyentuh_pengguna_lain(self, pengguna_a, pengguna_b):
        _jurnal(pengguna_a, "JU-001")
        _jurnal(pengguna_b, "JU-001")
        assert pengguna_b.delete("/upload/reset").status_code == 204
        assert len(pengguna_a.get("/accounting/jurnal").json()) == 1
        assert pengguna_b.get("/accounting/jurnal").json() == []


class TestDokumenLewatId:
    @pytest.fixture()
    def milik_a(self, pengguna_a, db):
        user_id = _user_id(db, "ani")
        upload = UploadedFile(
            original_filename="rahasia-ani.csv", stored_path="", file_type="csv",
            file_size_bytes=1, uploaded_by_id=user_id, status=StatusUpload.STAGED,
        )
        spt = SptTahunan(user_id=user_id, form_type="1770", tahun_pajak=2025, data={})
        sesi = ChatSession(user_id=user_id)
        db.add_all([upload, spt, sesi])
        db.commit()
        return {"upload": upload.id, "spt": spt.id, "sesi": sesi.id}

    @pytest.mark.parametrize("metode, path", [
        ("GET", "/upload/{upload}"),
        ("DELETE", "/upload/{upload}"),
        ("POST", "/upload/{upload}/commit"),
        ("GET", "/chatbot/upload/{upload}/result"),
        ("GET", "/chatbot/upload/{upload}/follow-ups"),
        ("GET", "/spt/{spt}"),
        ("DELETE", "/spt/{spt}"),
    ])
    def test_pengguna_lain_mendapat_404(self, milik_a, pengguna_b, db, metode, path):
        assert pengguna_b.request(metode, path.format(**milik_a)).status_code == 404
        assert db.query(UploadedFile).count() == 1
        assert db.query(SptTahunan).count() == 1

    def test_sesi_chat_pengguna_lain_tidak_dipakai(self, milik_a, pengguna_b, db):
        sesi = rag_pipeline._get_or_create_session(db, _user_id(db, "budi"), milik_a["sesi"])
        assert sesi.id != milik_a["sesi"]


class TestPencarianAsisten:
    @pytest.fixture()
    def dokumen(self, db, pengguna_a, pengguna_b, monkeypatch, tmp_path):
        qdrant = QdrantClient(":memory:")
        monkeypatch.setattr(qdrant_service, "get_qdrant_client", lambda: qdrant)
        monkeypatch.setattr(qdrant_service, "embedding_dimensions", lambda: 384)
        monkeypatch.setattr(ingestion_pipeline, "uses_qdrant_inference", lambda: False)
        monkeypatch.setattr(ingestion_pipeline, "embed_chunks", lambda isi: [VEKTOR for _ in isi])
        monkeypatch.setattr(ingestion_pipeline, "resolve_writable_dir", lambda *_: str(tmp_path))
        monkeypatch.setattr(retriever, "uses_qdrant_inference", lambda: False)
        monkeypatch.setattr(retriever, "get_embedding", lambda *_, **__: VEKTOR)

        def _file(nama, pemilik):
            file = UploadedFile(
                original_filename=nama, stored_path="", file_type="csv",
                file_size_bytes=1, uploaded_by_id=pemilik,
            )
            db.add(file)
            db.commit()
            return file

        id_a, id_b = _user_id(db, "ani"), _user_id(db, "budi")
        for nama, pemilik in (("ani.csv", id_a), ("budi.csv", id_b)):
            ingestion_pipeline._ingest_markdown_text(db, _file(nama, pemilik), f"# Transaksi\n\nIsi {nama} pajak", nama)
        ingestion_pipeline.ingest_static_markdown(
            db, _file("aturan.md", id_a), "# Aturan\n\nTarif pajak umum", category="tax"
        )
        return id_a, id_b

    def _nama(self, **kwargs):
        return {c.source_filename for c in retriever.retrieve("pajak", top_k=10, **kwargs)}

    def test_hanya_dokumen_sendiri_dan_publik(self, dokumen):
        id_a, id_b = dokumen
        assert self._nama(user_id=id_a) == {"ani.csv", "aturan.md"}
        assert self._nama(user_id=id_b) == {"budi.csv", "aturan.md"}

    def test_tanpa_pengguna_hanya_dokumen_publik(self, dokumen):
        assert self._nama() == {"aturan.md"}

    def test_filter_kategori_tetap_berlaku(self, dokumen):
        assert self._nama(user_id=dokumen[1], category="tax") == {"aturan.md"}

    def test_dokumen_lama_tanpa_pemilik_tidak_ditampilkan(self, dokumen):
        qdrant_service.upsert_chunks([VEKTOR], [{"content": "x", "source_filename": "lama.csv", "category": "umum"}])
        assert "lama.csv" not in self._nama(user_id=dokumen[1])

    @pytest.mark.parametrize("path, body", [
        ("/chatbot/ask", {"message": "apa aturan pajak untuk usaha saya?"}),
        ("/chatbot/tax-chat", {"message": "apa aturan pajak untuk usaha saya?"}),
        ("/chatbot/tax-consult", {"omzet_bulan_ini": 1_000_000, "pertanyaan": "apa aturan pajak untuk usaha saya?"}),
    ])
    def test_endpoint_tidak_mengirim_dokumen_pengguna_lain(self, dokumen, pengguna_b, monkeypatch, path, body):
        prompt = []

        def _llm(messages, **_):
            prompt.append(str(messages))
            return "Jawaban contoh"

        monkeypatch.setattr(rag_pipeline, "chat_completion", _llm)
        monkeypatch.setattr(konsultasi_pajak, "chat_completion", _llm)

        hasil = pengguna_b.post(path, json=body)

        assert hasil.status_code == 200, hasil.text
        assert "budi.csv" in "".join(prompt)
        assert "ani.csv" not in hasil.text + "".join(prompt)


def test_upload_csv_dua_pengguna_masuk_ke_akun_masing_masing(pengguna_a, pengguna_b, db, monkeypatch):
    monkeypatch.setattr(ingestion_pipeline, "_rag_background", lambda *_, **__: None)
    isi = io.StringIO()
    csv.writer(isi).writerows([
        ["tanggal", "deskripsi", "jumlah", "jenis"],
        ["2026-01-05", "Penjualan kopi", 150000, "masuk"],
        ["2026-01-06", "Bayar listrik", 50000, "keluar"],
    ])
    for client, nama in ((pengguna_a, "ani"), (pengguna_b, "budi")):
        unggah = client.post("/upload/file", files={"file": ("trx.csv", isi.getvalue().encode(), "text/csv")})
        assert client.post(f"/upload/{unggah.json()['id']}/commit").json()["journal_count"] == 2
        user_id = _user_id(db, nama)
        for jurnal in db.query(JurnalUmum).filter(JurnalUmum.created_by_id == user_id):
            assert {d.akun.user_id for d in jurnal.detail} == {user_id}


def test_database_skema_lama_ditolak_dengan_petunjuk(monkeypatch, tmp_path):
    from sqlalchemy import create_engine, inspect, text

    from app.database import migration

    engine_lama = create_engine(f"sqlite:///{tmp_path / 'lama.db'}")
    with engine_lama.begin() as conn:
        conn.execute(text("CREATE TABLE akun (id TEXT PRIMARY KEY, kode_akun TEXT UNIQUE)"))
    monkeypatch.setattr(migration, "engine", engine_lama)

    with pytest.raises(RuntimeError, match="SQLITE_PATH"):
        migration.create_tables()
    assert inspect(engine_lama).get_table_names() == ["akun"]

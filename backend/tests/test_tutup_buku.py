"""Tests untuk fitur Tutup Buku (closing entries tahunan)."""

from datetime import date

import pandas as pd
import pytest

from app.database.models import (
    Akun,
    JenisJurnal,
    JurnalDetail,
    JurnalUmum,
    KategoriAkun,
    SaldoNormal,
    TutupBuku,
    UploadedFile,
    User,
)


def _get_user(db) -> User:
    return db.query(User).filter(User.email == "test@example.com").one()


def _seed_akun(db, user):
    akun_rows = [
        ("1-1000", "Kas", KategoriAkun.ASET, SaldoNormal.DEBIT),
        ("3-1000", "Modal Pemilik", KategoriAkun.MODAL, SaldoNormal.KREDIT),
        ("3-2000", "Prive", KategoriAkun.MODAL, SaldoNormal.DEBIT),
        ("3-3000", "Laba Ditahan", KategoriAkun.MODAL, SaldoNormal.KREDIT),
        ("4-1000", "Pendapatan Penjualan", KategoriAkun.PENDAPATAN, SaldoNormal.KREDIT),
        ("5-2000", "Beban Gaji", KategoriAkun.BEBAN, SaldoNormal.DEBIT),
        ("5-9000", "Beban Lain-lain", KategoriAkun.BEBAN, SaldoNormal.DEBIT),
    ]
    for kode, nama, kategori, saldo_normal in akun_rows:
        db.add(Akun(user_id=user.id, kode_akun=kode, nama_akun=nama, kategori=kategori, saldo_normal=saldo_normal, is_active=True))
    db.commit()


def _jurnal(db, user, no_bukti, tanggal, deskripsi, lines):
    j = JurnalUmum(
        no_bukti=no_bukti,
        tanggal=tanggal,
        deskripsi=deskripsi,
        jenis=JenisJurnal.UMUM,
        created_by_id=user.id,
    )
    for i, (kode, debit, kredit) in enumerate(lines):
        akun = db.query(Akun).filter(Akun.kode_akun == kode).one()
        j.detail.append(JurnalDetail(akun_id=akun.id, urutan=i, debit=debit, kredit=kredit))
    db.add(j)
    return j


def _seed_tahun_2025(db, user):
    _seed_akun(db, user)
    # Kas 8jt masuk dari penjualan; 3jt gaji keluar; 500rb prive.
    _jurnal(db, user, "JU-2025-001", date(2025, 6, 15), "Penjualan tunai", [
        ("1-1000", 8_000_000, 0),
        ("4-1000", 0, 8_000_000),
    ])
    _jurnal(db, user, "JU-2025-002", date(2025, 7, 10), "Bayar gaji", [
        ("5-2000", 3_000_000, 0),
        ("1-1000", 0, 3_000_000),
    ])
    _jurnal(db, user, "JU-2025-003", date(2025, 8, 5), "Prive pemilik", [
        ("3-2000", 500_000, 0),
        ("1-1000", 0, 500_000),
    ])
    db.commit()


class TestTutupBukuStatusReview:
    def test_status_punya_data_2025_belum_ditutup(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        resp = auth_client.get("/accounting/tutup-buku/status")
        assert resp.status_code == 200
        rows = resp.json()
        assert any(r["tahun"] == 2025 and r["is_closed"] is False for r in rows)

    def test_review_menghitung_laba_dan_prive(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        resp = auth_client.get("/accounting/tutup-buku/2025/review")
        assert resp.status_code == 200
        body = resp.json()
        assert body["total_pendapatan"] == 8_000_000.0
        assert body["total_beban"] == 3_000_000.0
        assert body["laba_bersih"] == 5_000_000.0
        assert body["prive"] == 500_000.0


class TestTutupBukuClose:
    def test_tutup_buku_membuat_jurnal_penutup(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        resp = auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})
        assert resp.status_code == 201
        body = resp.json()
        assert body["tahun"] == 2025
        assert body["laba_bersih"] == 5_000_000.0
        assert body["jurnal_penutup_no_bukti"].startswith("PBK-2025-")
        assert body["jurnal_prive_no_bukti"].startswith("PBK-2025-")

        # Status jadi closed + laba tercatat.
        status = auth_client.get("/accounting/tutup-buku/status").json()
        row = next(r for r in status if r["tahun"] == 2025)
        assert row["is_closed"] is True
        assert row["laba_bersih"] == 5_000_000.0

        # Akun P&L tahun 2025 sudah nol di neraca saldo per 31-12-2025.
        ns = auth_client.get("/accounting/laporan/neraca-saldo", params={"tanggal_per": "2025-12-31"}).json()
        pnl = {b["kode_akun"]: (b["debit"] or 0) - (b["kredit"] or 0) for b in ns["baris"]}
        assert pnl["4-1000"] == 0.0
        assert pnl["5-2000"] == 0.0

    def test_double_close_ditolak_409(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        assert auth_client.post("/accounting/tutup-buku", json={"tahun": 2025}).status_code == 201
        resp = auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})
        assert resp.status_code == 409

    def test_tutup_buku_tanpa_aktivitas_ditolak(self, auth_client, db):
        user = _get_user(db)
        _seed_akun(db, user)
        resp = auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})
        assert resp.status_code == 400


class TestPenguncianPeriode:
    def test_jurnal_tahun_ditutup_ditolak(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})

        payload = {
            "no_bukti": "JU-2025-004",
            "tanggal": "2025-03-01",
            "deskripsi": "Coba input setelah tutup buku",
            "jenis": "UMUM",
            "detail": [
                {"kode_akun": "1-1000", "debit": 1_000_000, "kredit": 0, "keterangan": None},
                {"kode_akun": "4-1000", "debit": 0, "kredit": 1_000_000, "keterangan": None},
            ],
        }
        resp = auth_client.post("/accounting/jurnal", json=payload)
        assert resp.status_code == 400
        assert "sudah ditutup" in resp.json()["detail"]

    def test_jurnal_tahun_setelah_ditutup_masih_berjalan(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})

        payload = {
            "no_bukti": "JU-2026-001",
            "tanggal": "2026-01-05",
            "deskripsi": "Transaksi tahun baru",
            "jenis": "UMUM",
            "detail": [
                {"kode_akun": "1-1000", "debit": 500_000, "kredit": 0, "keterangan": None},
                {"kode_akun": "4-1000", "debit": 0, "kredit": 500_000, "keterangan": None},
            ],
        }
        resp = auth_client.post("/accounting/jurnal", json=payload)
        assert resp.status_code == 201


class TestUploadSkippedClosedYear:
    def test_auto_jurnal_lewati_baris_tahun_ditutup(self, auth_client, db):
        from app.services.ingestion.csv_to_jurnal import auto_journal_from_dataframe

        user = _get_user(db)
        _seed_akun(db, user)

        # Tahun 2025 ditutup tanpa jurnal apapun.
        db.add(TutupBuku(user_id=user.id, tahun=2025, tanggal_tutup=date(2025, 12, 31), laba_bersih=0))
        uploaded = UploadedFile(
            original_filename="transaksi.txt",
            stored_path="file://mock",
            file_type="csv",
            uploaded_by_id=user.id,
        )
        db.add(uploaded)
        db.commit()

        df = pd.DataFrame({
            "tanggal": ["2025-07-01", "2026-03-01"],
            "deskripsi": ["Penjualan ditutup", "Penjualan terbuka"],
            "debit": [0.0, 0.0],
            "kredit": [1_000_000.0, 2_000_000.0],
        })
        jumlah, warnings = auto_journal_from_dataframe(db, df, uploaded.id, user.id, "test")
        assert jumlah == 1  # hanya baris 2026 yang dibuat
        assert any("sudah ditutup" in w for w in warnings)


class TestAngkaSetelahTutupBuku:
    def test_laba_rugi_dan_dashboard_tidak_menjadi_nol(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        sampai_akhir_tahun = {"tanggal_per": "2025-12-31"}
        sebelum = auth_client.get("/accounting/laporan/laba-rugi", params=sampai_akhir_tahun).json()
        assert auth_client.post("/accounting/tutup-buku", json={"tahun": 2025}).status_code == 201

        assert auth_client.get("/accounting/laporan/laba-rugi", params=sampai_akhir_tahun).json() == sebelum
        ringkasan = auth_client.get("/dashboard/summary", params=sampai_akhir_tahun).json()
        assert ringkasan["laba_rugi_tahun_berjalan"] == 5_000_000.0
        assert ringkasan["laba_rugi_bulan_ini"] == 0.0
        assert ringkasan["jumlah_transaksi_bulan_ini"] == 0
        tren = auth_client.get("/dashboard/monthly", params=sampai_akhir_tahun).json()
        assert [b["pendapatan"] for b in tren] == [0.0] * 6
        assert auth_client.get("/accounting/tutup-buku/2025/review").json()["laba_bersih"] == 5_000_000.0

    def test_dashboard_tetap_menunjuk_bulan_transaksi_terakhir(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})
        assert auth_client.get("/dashboard/summary").json()["tanggal_per"] == "2025-08-05"

    def test_laba_pindah_ke_laba_ditahan(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})
        posisi = auth_client.get("/accounting/laporan/posisi-keuangan").json()
        modal = {b["kode_akun"]: b["nilai"] for b in posisi["modal"]}
        assert modal == {"3-1000": -500_000.0, "3-2000": 0.0, "3-3000": 5_000_000.0}
        assert posisi["laba_rugi_berjalan"] == 0.0
        assert posisi["is_balance"] is True


class TestAturanPenutupan:
    def test_tahun_lama_harus_ditutup_lebih_dulu(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        _jurnal(db, user, "JU-2024-001", date(2024, 5, 1), "Penjualan lama", [
            ("1-1000", 1_000_000, 0),
            ("4-1000", 0, 1_000_000),
        ])
        db.commit()
        ditolak = auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})
        assert ditolak.status_code == 400
        assert "2024" in ditolak.json()["detail"]
        assert auth_client.post("/accounting/tutup-buku", json={"tahun": 2024}).status_code == 201
        assert auth_client.post("/accounting/tutup-buku", json={"tahun": 2025}).status_code == 201

    def test_gagal_menutup_prive_tidak_meninggalkan_jurnal_penutup(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        db.query(Akun).filter(Akun.kode_akun == "3-1000").delete()
        db.commit()
        assert auth_client.post("/accounting/tutup-buku", json={"tahun": 2025}).status_code == 400
        assert auth_client.get("/accounting/jurnal", params={"jenis": "PENUTUP"}).json() == []
        assert auth_client.get("/accounting/tutup-buku/status").json()[0]["is_closed"] is False

    def test_retur_penjualan_ikut_dinolkan(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        db.add(Akun(user_id=user.id, kode_akun="4-1100", nama_akun="Retur Penjualan",
                    kategori=KategoriAkun.PENDAPATAN, saldo_normal=SaldoNormal.DEBIT))
        db.commit()
        _jurnal(db, user, "JU-2025-004", date(2025, 9, 1), "Retur", [("4-1100", 200_000, 0), ("1-1000", 0, 200_000)])
        db.commit()
        hasil = auth_client.post("/accounting/tutup-buku", json={"tahun": 2025}).json()
        assert hasil["laba_bersih"] == 4_800_000.0
        neraca = auth_client.get("/accounting/laporan/neraca-saldo").json()
        saldo = {b["kode_akun"]: b["debit"] - b["kredit"] for b in neraca["baris"]}
        assert saldo["4-1000"] == saldo["4-1100"] == saldo["5-2000"] == 0.0

    def test_mengosongkan_data_membuka_lagi_tahun_tertutup(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})
        assert auth_client.delete("/upload/reset").status_code == 204
        assert db.query(TutupBuku).count() == 0

    def test_berkas_dari_tahun_tertutup_tidak_bisa_dihapus(self, auth_client, db):
        user = _get_user(db)
        _seed_tahun_2025(db, user)
        berkas = UploadedFile(original_filename="a.csv", stored_path="", file_type="csv", uploaded_by_id=user.id)
        db.add(berkas)
        db.flush()
        db.query(JurnalUmum).update({JurnalUmum.sumber_upload_id: berkas.id})
        db.commit()
        auth_client.post("/accounting/tutup-buku", json={"tahun": 2025})
        assert auth_client.delete(f"/upload/{berkas.id}").status_code == 409
        assert db.query(JurnalUmum).filter(JurnalUmum.jenis == JenisJurnal.UMUM).count() == 3

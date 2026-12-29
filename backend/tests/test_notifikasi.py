from datetime import date, timedelta

import pytest

from app.database.models import Notification, NotificationType
from app.services.notifications import generate_monthly_summary
from tests.test_isolasi_pengguna import _daftar, _jurnal, _user_id


@pytest.fixture()
def pengguna(setup_db):
    return _daftar("ani")


def _ringkasan(daftar) -> list[dict]:
    return [n for n in daftar.json()["items"] if n["type"] == "MONTHLY"]


def test_membuka_notifikasi_berulang_hanya_membuat_satu_ringkasan(pengguna):
    bulan_lalu = date.today().replace(day=1) - timedelta(days=1)
    assert _jurnal(pengguna, "JU-1", tanggal=bulan_lalu.isoformat()).status_code == 201
    for _ in range(3):
        daftar = pengguna.get("/notifications")
    assert len(_ringkasan(daftar)) == 1


def test_ringkasan_bulan_berikutnya_tetap_dibuat(pengguna, db):
    _jurnal(pengguna, "JU-1", tanggal="2026-02-10")
    _jurnal(pengguna, "JU-2", tanggal="2026-03-10", debit="5-2000", kredit="1-1000", nominal=25_000)
    user_id = _user_id(db, "ani")
    for bulan in (2, 3, 3):
        generate_monthly_summary(db, user_id, year=2026, month=bulan)
    ringkasan = db.query(Notification).filter(Notification.type == NotificationType.MONTHLY).all()
    pesan = {n.title: n.message for n in ringkasan}
    assert pesan == {
        "Ringkasan Februari 2026": "Pendapatan Rp100.000, beban Rp0, laba Rp100.000 dari 1 transaksi.",
        "Ringkasan Maret 2026": "Pendapatan Rp0, beban Rp25.000, rugi Rp25.000 dari 1 transaksi.",
    }

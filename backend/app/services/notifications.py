"""
Service untuk sistem notifikasi:
- admin mengirim notifikasi ke user spesifik
- sistem menghasilkan Ringkasan Bulanan otomatis (sekali per bulan per user)
- daftar / tandai dibaca / tandai semua dibaca
"""

from __future__ import annotations

import calendar
from datetime import date, timedelta
from typing import Optional

from sqlalchemy.orm import Session

from app.accounting.dashboard_metrics import get_dashboard_summary
from app.accounting.format import format_bulan, format_rupiah
from app.config.logging import get_logger
from app.database.models import Notification, NotificationType, User

logger = get_logger(__name__)


# ---------------------------------------------------------------------------
# Buat / simpan
# ---------------------------------------------------------------------------
def create_notification(
    db: Session,
    *,
    user_id: str,
    title: str,
    message: str,
    type: NotificationType = NotificationType.ADMIN,
    link: Optional[str] = None,
    sender_id: Optional[str] = None,
    commit: bool = True,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        sender_id=sender_id,
        type=type,
        title=title,
        message=message,
        link=link,
        is_read=False,
    )
    db.add(notif)
    if commit:
        db.commit()
        db.refresh(notif)
    return notif


# ---------------------------------------------------------------------------
# Daftar / tandai dibaca
# ---------------------------------------------------------------------------
def list_notifications(db: Session, user_id: str) -> list[Notification]:
    """Daftar notifikasi milik user: yang belum dibaca dulu, lalu terbaru."""
    return (
        db.query(Notification)
        .filter(Notification.user_id == user_id)
        .order_by(Notification.is_read.asc(), Notification.created_at.desc())
        .all()
    )


def unread_count(db: Session, user_id: str) -> int:
    return (
        db.query(Notification)
        .filter(Notification.user_id == user_id, Notification.is_read == False)  # noqa: E712
        .count()
    )


def mark_read(db: Session, notification_id: str, user_id: str) -> Notification:
    notif = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == user_id)
        .first()
    )
    if notif is None:
        return None
    if not notif.is_read:
        notif.is_read = True
        db.commit()
        db.refresh(notif)
    return notif


def mark_all_read(db: Session, user_id: str) -> int:
    updated = (
        db.query(Notification)
        .filter(Notification.user_id == user_id, Notification.is_read == False)  # noqa: E712
        .update({Notification.is_read: True}, synchronize_session="fetch")
    )
    db.commit()
    return updated


# ---------------------------------------------------------------------------
# Ringkasan Bulanan (sistem)
# ---------------------------------------------------------------------------
def generate_monthly_summary(
    db: Session,
    user_id: str,
    *,
    year: Optional[int] = None,
    month: Optional[int] = None,
    sender_id: Optional[str] = None,
    commit: bool = True,
) -> Optional[Notification]:
    """Ringkas satu bulan, bawaannya bulan lalu; None kalau sudah pernah dibuat atau tidak ada transaksi."""
    if year is None or month is None:
        akhir_bulan = date.today().replace(day=1) - timedelta(days=1)
    else:
        akhir_bulan = date(year, month, calendar.monthrange(year, month)[1])

    judul = f"Ringkasan {format_bulan(akhir_bulan)}"
    sudah_ada = db.query(Notification.id).filter(
        Notification.user_id == user_id,
        Notification.type == NotificationType.MONTHLY,
        Notification.title == judul,
    ).first()
    if sudah_ada:
        return None

    summary = get_dashboard_summary(db, akhir_bulan, user_id=user_id)
    if summary.jumlah_transaksi_bulan_ini == 0:
        return None

    laba = summary.laba_rugi_bulan_ini
    pesan = (
        f"Pendapatan {format_rupiah(summary.pendapatan_bulan_ini)}, beban {format_rupiah(summary.beban_bulan_ini)}, "
        f"{'laba' if laba >= 0 else 'rugi'} {format_rupiah(abs(laba))} dari {summary.jumlah_transaksi_bulan_ini} transaksi."
    )

    return create_notification(
        db,
        user_id=user_id,
        sender_id=sender_id,
        type=NotificationType.MONTHLY,
        title=judul,
        message=pesan,
        link="/dashboard",
        commit=commit,
    )


# ---------------------------------------------------------------------------
# Admin: daftar user (pemilih penerima)
# ---------------------------------------------------------------------------
def list_users(db: Session) -> list[User]:
    return (
        db.query(User)
        .order_by(User.created_at.asc())
        .all()
    )

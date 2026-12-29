"""Email verifikasi dan reset kata sandi lewat SMTP.

Kegagalan kirim hanya dicatat di log supaya pendaftaran dan permintaan reset tetap berhasil.
"""

import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from html import escape

from app.config.logging import get_logger
from app.config.settings import settings

logger = get_logger(__name__)

HTML = """\
<html lang="id">
<body style="margin: 0; background: #eef1ef; font-family: Arial, sans-serif; color: #14201b;">
  <div style="max-width: 560px; margin: 0 auto; padding: 32px 24px; background: #ffffff;">
    <p style="margin: 0 0 24px; font-size: 20px; font-weight: bold;">FINORA</p>
    <h1 style="margin: 0 0 12px; font-size: 22px;">{judul}</h1>
    <p style="margin: 0 0 24px; line-height: 1.6;">Halo {nama}, {isi}</p>
    <p style="margin: 0 0 24px;">
      <a href="{tautan}" style="display: inline-block; background: #0b6b4f; color: #ffffff; padding: 12px 20px; text-decoration: none; font-weight: bold;">{tombol}</a>
    </p>
    <p style="margin: 0; font-size: 13px; color: #55625c;">{catatan}</p>
  </div>
</body>
</html>
"""


def _kirim(kepada: str, nama: str, judul: str, isi: str, tombol: str, tautan: str, catatan: str) -> bool:
    if not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD:
        logger.warning("SMTP belum dikonfigurasi. Email '%s' tidak dikirim ke %s", judul, kepada)
        return False

    pesan = MIMEMultipart("alternative")
    pesan["Subject"] = f"{judul} - FINORA"
    pesan["From"] = settings.SMTP_FROM
    pesan["To"] = kepada
    pesan.attach(MIMEText(f"Halo {nama}, {isi}\n\n{tautan}\n\n{catatan}\n", "plain"))
    # Nama diisi bebas saat mendaftar, jadi harus di-escape agar tidak bisa menyisipkan HTML ke email FINORA.
    pesan.attach(MIMEText(
        HTML.format(judul=judul, nama=escape(nama), isi=isi, tautan=escape(tautan), tombol=tombol, catatan=catatan),
        "html",
    ))

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            server.send_message(pesan)
    except OSError as exc:
        logger.error("Email '%s' ke %s gagal dikirim: %s", judul, kepada, exc)
        return False
    logger.info("Email '%s' terkirim ke %s", judul, kepada)
    return True


def send_verification_email(to_email: str, verification_token: str, full_name: str) -> bool:
    return _kirim(
        to_email,
        full_name,
        judul="Verifikasi email",
        isi="terima kasih sudah mendaftar. Buka tautan berikut untuk memverifikasi email Anda.",
        tombol="Verifikasi email",
        tautan=f"{settings.FRONTEND_BASE_URL}/api/auth/verify-email?token={verification_token}",
        catatan="Tautan berlaku 24 jam. Kalau Anda tidak mendaftar, abaikan email ini.",
    )


def send_password_reset_email(to_email: str, reset_token: str, full_name: str) -> bool:
    return _kirim(
        to_email,
        full_name,
        judul="Atur ulang kata sandi",
        isi="kami menerima permintaan untuk mengganti kata sandi akun Anda.",
        tombol="Buat kata sandi baru",
        tautan=f"{settings.FRONTEND_BASE_URL}/reset-password?token={reset_token}",
        catatan="Tautan berlaku 30 menit. Kalau Anda tidak memintanya, abaikan email ini.",
    )

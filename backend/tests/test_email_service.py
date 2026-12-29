import smtplib
from email import message_from_string

import pytest

from app.config.settings import settings
from app.services.email_service import send_password_reset_email, send_verification_email


class SmtpPalsu:
    terkirim = []

    def __init__(self, *_, **__):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def starttls(self):
        pass

    def login(self, *_):
        pass

    def send_message(self, pesan):
        self.terkirim.append(pesan)


@pytest.fixture()
def kotak_masuk(monkeypatch):
    monkeypatch.setattr(settings, "SMTP_USERNAME", "pengirim")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "sandi")
    monkeypatch.setattr(settings, "FRONTEND_BASE_URL", "https://finora.example")
    monkeypatch.setattr(smtplib, "SMTP", SmtpPalsu)
    SmtpPalsu.terkirim = []
    return SmtpPalsu.terkirim


def _isi(pesan) -> tuple[str, str]:
    teks, html = message_from_string(pesan.as_string()).get_payload()
    return teks.get_payload(decode=True).decode(), html.get_payload(decode=True).decode()


def test_tautan_email_memakai_alamat_aplikasi(kotak_masuk):
    assert send_verification_email("ani@example.com", "tok1", "Ani")
    assert send_password_reset_email("ani@example.com", "tok2", "Ani")
    for pesan, tautan in zip(kotak_masuk, (
        "https://finora.example/api/auth/verify-email?token=tok1",
        "https://finora.example/reset-password?token=tok2",
    )):
        teks, html = _isi(pesan)
        assert tautan in teks
        assert f'href="{tautan}"' in html


def test_nama_tidak_bisa_menyisipkan_html(kotak_masuk):
    send_verification_email("korban@example.com", "tok", '<a href="https://jahat.example">Klaim hadiah</a>')
    _, html = _isi(kotak_masuk[0])
    assert "<a href=\"https://jahat.example\"" not in html
    assert "&lt;a href=" in html


def test_smtp_mati_tidak_menggagalkan_pendaftaran(kotak_masuk, monkeypatch, client):
    def tolak(*_, **__):
        raise ConnectionRefusedError("tidak ada server")

    monkeypatch.setattr(smtplib, "SMTP", tolak)
    daftar = client.post("/auth/register", json={
        "email": "ani@example.com", "password": "Strong1Pass!", "full_name": "Ani",
    })
    assert daftar.status_code == 201

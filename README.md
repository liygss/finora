# Finora

Aplikasi web pembukuan dan pajak untuk UMKM Indonesia. Bukti transaksi diunggah atau dicatat, menjadi jurnal, lalu menjadi laporan sesuai SAK EMKM dan hitungan pajak. Ada asisten yang menjawab pertanyaan dan membuat jurnal dari kalimat biasa.

| Folder | Isi |
|---|---|
| `frontend/` | React, Vite, Tailwind |
| `backend/` | FastAPI, SQLAlchemy, SQLite, Qdrant embedded |
| `knowledge/` | Dokumen akuntansi dan pajak yang dipelajari asisten |

## Menjalankan di Windows 11

Butuh [Python 3.10](https://www.python.org/downloads/) atau lebih baru dan [Node.js](https://nodejs.org/) 20 atau lebih baru. Semua perintah dijalankan di PowerShell dari folder proyek.

**1. Siapkan sekali saja**

```powershell
cd backend
py -m venv venv
venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
cd ..\frontend
npm install
```

**2. Jalankan backend** (jendela PowerShell pertama)

```powershell
cd backend
venv\Scripts\python -m uvicorn app.main:app --port 8000
```

**3. Jalankan frontend** (jendela PowerShell kedua)

```powershell
cd frontend
npm run dev
```

Buka http://localhost:5173 lalu daftar. Hentikan dengan `Ctrl+C` di kedua jendela.

Database `backend/data/finora.db` dibuat otomatis. Saat pertama kali dijalankan, model pencarian asisten (sekitar 240 MB) diunduh di latar belakang; fitur lain sudah bisa dipakai sambil menunggu.

Di macOS atau Linux, ganti `py` dengan `python3`, `venv\Scripts\python` dengan `venv/bin/python`, dan `Copy-Item` dengan `cp`.

## Pengaturan

Ditulis di `backend/.env`. Jalankan ulang backend setelah mengubahnya. Berkas ini tidak ikut di-commit.

| Variabel | Kegunaan |
|---|---|
| `OLLAMA_API_KEY` | Kunci Ollama Cloud untuk asisten. Tanpa ini, dan tanpa Ollama lokal, asisten hanya bisa menghitung pajak sederhana |
| `SECRET_KEY` | Kunci sesi login. Ganti dengan teks acak minimal 32 huruf sebelum dipakai bersama |
| `BOOTSTRAP_ADMIN_EMAIL` | Email yang dijadikan admin saat backend dijalankan. Kosong berarti tidak ada admin otomatis |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | Akun pengirim email untuk tautan lupa password |
| `QDRANT_HOST`, `QDRANT_API_KEY` | Diisi hanya kalau memakai Qdrant Cloud |
| `DATABASE_URL_OVERRIDE` | Diisi hanya kalau memakai database selain SQLite |

## Pemeriksaan

```powershell
cd backend
venv\Scripts\python -m pip install pytest
venv\Scripts\python -m pytest tests

cd ..\frontend
npm run lint
npm run build
```

Setelah mengubah isi `knowledge/`, perbarui ingatan asisten dari folder `backend` saat backend tidak berjalan:

```powershell
venv\Scripts\python -m app.services.ingestion.seed_knowledge_base --force
```

"""Kumpulkan data keuangan pengguna yang relevan dengan pertanyaannya, sebagai konteks untuk LLM."""

import re
from collections import defaultdict
from collections.abc import Callable

import pandas as pd
from sqlalchemy.orm import Session, selectinload

from app.accounting.akun import list_all_akun_aktif
from app.accounting.anomaly_detection import detect_from_journals, detect_from_table, render_anomaly_context
from app.accounting.buku_besar import get_buku_besar
from app.accounting.format import format_rupiah, format_tanggal
from app.accounting.laporan_laba_rugi import BarisLaporan, get_laporan_laba_rugi
from app.accounting.laporan_posisi_keuangan import get_laporan_posisi_keuangan
from app.accounting.neraca_saldo import get_neraca_saldo
from app.config.logging import get_logger
from app.database.models import JurnalDetail, JurnalUmum, StatusUpload, UploadedFile
from app.services.dashboard import Lingkup, ringkasan, tanggal_transaksi_terakhir
from app.services.ingestion.file_loader import FileTidakTerbaca
from app.services.ingestion.ingestion_pipeline import ambil_tabel_transaksi, baca_unggahan

logger = get_logger(__name__)

BELUM_DISIMPAN = {StatusUpload.STAGED, StatusUpload.FAILED}

KATA_KUNCI: dict[str, tuple[str, ...]] = {
    "laba_rugi": (
        "laba rugi", "laba/rugi", "laba bersih", "laba kotor", "pendapatan bersih", "untung", "rugi", "profit",
        "income statement", "laporan laba",
    ),
    "posisi_keuangan": (
        "posisi keuangan", "balance sheet", "neraca", "total aset", "total liabilitas", "total modal", "harta",
        "kewajiban", "ekuitas",
    ),
    "neraca_saldo": ("neraca saldo", "trial balance", "saldo akun", "saldo debit", "saldo kredit"),
    "dashboard": (
        "ringkasan", "summary", "kas", "bank", "saldo kas", "saldo bank", "total kas", "berapa uang", "uang tersisa",
    ),
    "jurnal": (
        "jurnal", "transaksi", "entry", "bukti", "catatan transaksi", "riwayat transaksi", "transaksi terakhir",
        "transaksi terbaru",
    ),
    "buku_besar": ("buku besar", "general ledger", "ledger", "riwayat akun", "pergerakan akun"),
    "upload_summary": (
        "file yang diupload", "data yang diupload", "file upload", "csv", "xlsx", "data transaksi",
    ),
    "anomali": (
        "data anomali", "anomali data", "anomali transaksi", "transaksi anomali", "yang anomali", "ada anomali",
        "transaksi tidak wajar", "nominal tidak wajar", "transaksi kembar", "duplikat transaksi", "data duplikat",
        "nominal mencolok", "data mencurigakan",
    ),
}


def _detect_intent(question: str) -> list[str]:
    pertanyaan = question.lower()
    return [topik for topik, kata in KATA_KUNCI.items() if any(k in pertanyaan for k in kata)]


def _rupiah_atau_strip(nilai: float) -> str:
    return format_rupiah(nilai) if nilai > 0 else "-"


def _bagian(judul: str, baris: list[BarisLaporan], label_total: str, total: float) -> list[str]:
    if not baris:
        return []
    return [
        f"### {judul}",
        *(f"- {b.nama_akun}: {format_rupiah(b.nilai)}" for b in baris),
        f"**{label_total}: {format_rupiah(total)}**",
    ]


def _baris_jurnal(jurnal: JurnalUmum) -> list[str]:
    return [
        f"\n### {jurnal.no_bukti}, {jurnal.tanggal}",
        f"Deskripsi: {jurnal.deskripsi}",
        *(
            f"- {d.akun.nama_akun}: {'Debit' if d.debit > 0 else 'Kredit'} {format_rupiah(float(d.debit or d.kredit))}"
            for d in jurnal.detail
        ),
    ]


def _laba_rugi(db: Session, lingkup: Lingkup, _pertanyaan: str) -> str:
    awal_tahun = lingkup.tanggal_per.replace(month=1, day=1)
    laporan = get_laporan_laba_rugi(
        db, user_id=lingkup.user_id, tanggal_mulai=awal_tahun, tanggal_akhir=lingkup.tanggal_per
    )
    return "\n".join([
        "## Laporan Laba Rugi",
        f"Periode: {format_tanggal(awal_tahun)} sampai {format_tanggal(lingkup.tanggal_per)}",
        *_bagian("Pendapatan", laporan.pendapatan, "Total Pendapatan", laporan.total_pendapatan),
        *_bagian("HPP (Beban Pokok Penjualan)", laporan.hpp, "Total HPP", laporan.total_hpp),
        *_bagian(
            "Beban Operasional", laporan.beban_operasional, "Total Beban Operasional", laporan.total_beban_operasional
        ),
        f"\n**Laba Kotor: {format_rupiah(laporan.laba_kotor)}**",
        f"**Laba Bersih: {format_rupiah(laporan.laba_bersih)}**",
    ])


def _posisi_keuangan(db: Session, lingkup: Lingkup, _pertanyaan: str) -> str:
    laporan = get_laporan_posisi_keuangan(db, lingkup.tanggal_per, user_id=lingkup.user_id)
    return "\n".join([
        "## Laporan Posisi Keuangan (Neraca)",
        f"Per: {format_tanggal(lingkup.tanggal_per)}",
        *_bagian("Aset", laporan.aset, "Total Aset", laporan.total_aset),
        *_bagian("Liabilitas", laporan.liabilitas, "Total Liabilitas", laporan.total_liabilitas),
        "### Modal",
        *(f"- {b.nama_akun}: {format_rupiah(b.nilai)}" for b in laporan.modal),
        f"- Laba/Rugi Berjalan: {format_rupiah(laporan.laba_rugi_berjalan)}",
        f"**Total Modal: {format_rupiah(laporan.total_modal)}**",
        f"\nSeimbang: {'Ya' if laporan.is_balance else 'Tidak'}",
    ])


def _neraca_saldo(db: Session, lingkup: Lingkup, _pertanyaan: str) -> str:
    neraca = get_neraca_saldo(db, lingkup.tanggal_per, user_id=lingkup.user_id)
    return "\n".join([
        "## Neraca Saldo",
        f"Per: {format_tanggal(lingkup.tanggal_per)}",
        "",
        "| Nama Akun | Debit | Kredit |",
        "|-----------|-------|--------|",
        *(f"| {b.nama_akun} | {_rupiah_atau_strip(b.debit)} | {_rupiah_atau_strip(b.kredit)} |" for b in neraca.baris),
        f"\n**Total Debit: {format_rupiah(neraca.total_debit)}**",
        f"**Total Kredit: {format_rupiah(neraca.total_kredit)}**",
        f"Seimbang: {'Ya' if neraca.is_balance else 'Tidak'}",
    ])


def _dashboard(db: Session, lingkup: Lingkup, _pertanyaan: str) -> str:
    data = ringkasan(db, lingkup)
    return "\n".join([
        "## Ringkasan Keuangan (Dashboard)",
        f"Per: {format_tanggal(lingkup.tanggal_per)}",
        f"- Saldo Kas: {format_rupiah(data.saldo_kas)}",
        f"- Saldo Bank: {format_rupiah(data.saldo_bank)}",
        f"- Total Kas & Bank: {format_rupiah(data.total_kas_dan_bank)}",
        f"- Pendapatan Bulan Ini: {format_rupiah(data.pendapatan_bulan_ini)}",
        f"- Beban Bulan Ini: {format_rupiah(data.beban_bulan_ini)}",
        f"- Laba/Rugi Bulan Ini: {format_rupiah(data.laba_rugi_bulan_ini)}",
        f"- Total Pendapatan Tahun Berjalan: {format_rupiah(data.total_pendapatan_tahun_berjalan)}",
        f"- Total Beban Tahun Berjalan: {format_rupiah(data.total_beban_tahun_berjalan)}",
        f"- Laba/Rugi Tahun Berjalan: {format_rupiah(data.laba_rugi_tahun_berjalan)}",
        f"- Jumlah Transaksi Bulan Ini: {data.jumlah_transaksi_bulan_ini}",
    ])


def _jurnal_terakhir(db: Session, lingkup: Lingkup, _pertanyaan: str) -> str:
    jurnal = (
        db.query(JurnalUmum)
        .filter(JurnalUmum.created_by_id == lingkup.user_id)
        .order_by(JurnalUmum.tanggal.desc(), JurnalUmum.created_at.desc())
        .limit(10)
        .all()
    )
    if not jurnal:
        return "## Data Jurnal\nTidak ada data jurnal yang tersedia."
    return "\n".join([f"## {len(jurnal)} Transaksi Terakhir", *(b for j in jurnal for b in _baris_jurnal(j))])


def _buku_besar(db: Session, lingkup: Lingkup, pertanyaan: str) -> str:
    """Buku besar akun yang kode atau namanya disebut di pertanyaan; kalau tidak ada, daftar akun."""
    daftar_akun = list_all_akun_aktif(db, lingkup.user_id)
    teks = pertanyaan.lower()
    # Nama terpanjang didahulukan supaya "Kas Kecil" tidak terbaca sebagai "Kas".
    disebut = [
        akun
        for akun in sorted(daftar_akun, key=lambda akun: len(akun.nama_akun), reverse=True)
        if akun.kode_akun in teks or re.search(rf"\b{re.escape(akun.nama_akun.lower())}\b", teks)
    ]
    if not disebut:
        return "\n".join([
            "## Daftar Akun Aktif",
            *(f"- {akun.kode_akun} {akun.nama_akun} ({akun.kategori.value})" for akun in daftar_akun),
            "\nUntuk melihat buku besar akun tertentu, sebutkan nama atau kode akunnya.",
        ])

    buku = get_buku_besar(db, disebut[0].kode_akun, lingkup.user_id)
    return "\n".join([
        f"## Buku Besar {buku.nama_akun}",
        f"Saldo Awal: {format_rupiah(buku.saldo_awal)}",
        *(
            f"- {b.tanggal} | {b.no_bukti} | {b.deskripsi} | D: {_rupiah_atau_strip(b.debit)}"
            f" | K: {_rupiah_atau_strip(b.kredit)} | Saldo: {format_rupiah(b.saldo_berjalan)}"
            for b in buku.baris
        ),
        f"\n**Saldo Akhir: {format_rupiah(buku.saldo_akhir)}**",
    ])


def _daftar_unggahan(db: Session, lingkup: Lingkup, _pertanyaan: str) -> str:
    berkas = (
        db.query(UploadedFile)
        .filter(UploadedFile.uploaded_by_id == lingkup.user_id)
        .order_by(UploadedFile.created_at.desc())
        .limit(20)
        .all()
    )
    if not berkas:
        return "## File Upload\nTidak ada file yang diupload."
    return "\n".join([
        f"## {len(berkas)} File yang Diupload",
        *(
            f"- {f.original_filename} ({f.file_type.upper()}, {f.file_size_bytes / 1024:.1f} KB), status: {f.status.value}"
            for f in berkas
        ),
    ])


def _anomali(db: Session, lingkup: Lingkup, _pertanyaan: str) -> str:
    berkas = _unggahan_milik(db, lingkup)
    if berkas is None:
        return render_anomaly_context(detect_from_journals(db, lingkup.user_id), "jurnal tersimpan milik pengguna")
    temuan = detect_from_journals(db, lingkup.user_id, upload_id=berkas.id)
    if temuan:
        return render_anomaly_context(temuan, f"file {berkas.original_filename} (jurnal yang sudah tersimpan)")
    tabel = _tabel_unggahan(berkas) if berkas.status in BELUM_DISIMPAN else None
    temuan = [] if tabel is None else detect_from_table(tabel, berkas.original_filename)
    return render_anomaly_context(temuan, f"file {berkas.original_filename}")


def _unggahan_milik(db: Session, lingkup: Lingkup) -> UploadedFile | None:
    if not lingkup.upload_id:
        return None
    return (
        db.query(UploadedFile)
        .filter(UploadedFile.id == lingkup.upload_id, UploadedFile.uploaded_by_id == lingkup.user_id)
        .first()
    )


def _judul_berkas(judul: str, berkas: UploadedFile) -> list[str]:
    return [
        f"## {judul}: {berkas.original_filename}",
        f"**Tipe:** {berkas.file_type.upper()} | **Status:** {berkas.status.value}",
        f"**Ukuran:** {berkas.file_size_bytes / 1024:.1f} KB | **Diupload:** {format_tanggal(berkas.created_at)}",
        "",
    ]


def _tabel_unggahan(berkas: UploadedFile) -> pd.DataFrame | None:
    try:
        return ambil_tabel_transaksi(baca_unggahan(berkas))
    except (FileTidakTerbaca, OSError) as exc:
        logger.warning("File '%s' tidak terbaca untuk konteks asisten: %s", berkas.original_filename, exc)
        return None


def _isi_belum_disimpan(berkas: UploadedFile) -> str | None:
    tabel = _tabel_unggahan(berkas)
    if tabel is None:
        return None
    contoh = tabel.head(10).astype(str)
    return "\n".join([
        *_judul_berkas("Analisis File (belum disimpan ke jurnal)", berkas),
        f"- **Jumlah baris:** {len(tabel)}",
        f"- **Kolom:** {', '.join(str(kolom) for kolom in tabel.columns[:15])}",
        "",
        f"### {len(contoh)} baris pertama",
        *(f"- {' | '.join(baris)}" for baris in contoh.itertuples(index=False, name=None)),
        "",
        "**Catatan:** Data ini belum disimpan ke jurnal. Pengguna bisa meninjau dan menyimpannya di halaman Upload.",
    ])


def _isi_sudah_disimpan(berkas: UploadedFile, jurnal: list[JurnalUmum]) -> str:
    per_akun: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0, 0])
    nilai_jurnal: dict[str, float] = {}
    for j in jurnal:
        for d in j.detail:
            total = per_akun[d.akun.nama_akun]
            total[0] += float(d.debit)
            total[1] += float(d.kredit)
            total[2] += 1
        nilai_jurnal[j.id] = sum(float(d.debit) for d in j.detail)

    terbesar = sorted(jurnal, key=lambda j: nilai_jurnal[j.id], reverse=True)[:10]
    contoh = {j.id: j for j in jurnal[:5] + terbesar + jurnal[-5:]}
    cakupan = "semua" if len(contoh) == len(jurnal) else "5 pertama, 10 terbesar, dan 5 terakhir"
    akun_terbesar = sorted(per_akun.items(), key=lambda item: item[1][0] + item[1][1], reverse=True)
    return "\n".join([
        *_judul_berkas("Analisis File", berkas),
        "### Ringkasan Transaksi",
        f"- **Jumlah Jurnal:** {len(jurnal)}",
        f"- **Total Debit:** {format_rupiah(sum(debit for debit, _, _ in per_akun.values()))}",
        f"- **Total Kredit:** {format_rupiah(sum(kredit for _, kredit, _ in per_akun.values()))}",
        "",
        "### Rincian per Akun",
        "| Nama Akun | Debit | Kredit | Frekuensi |",
        "|-----------|-------|--------|-----------|",
        *(
            f"| {nama} | {_rupiah_atau_strip(debit)} | {_rupiah_atau_strip(kredit)} | {jumlah}x |"
            for nama, (debit, kredit, jumlah) in akun_terbesar
        ),
        "",
        f"### Daftar Transaksi ({len(jurnal)} total, ditampilkan {cakupan})",
        *(b for j in contoh.values() for b in _baris_jurnal(j)),
    ])


def _analisis_unggahan(db: Session, lingkup: Lingkup) -> str | None:
    berkas = _unggahan_milik(db, lingkup)
    if berkas is None:
        return None
    jurnal = (
        db.query(JurnalUmum)
        .filter(JurnalUmum.sumber_upload_id == berkas.id)
        .options(selectinload(JurnalUmum.detail).joinedload(JurnalDetail.akun))
        .order_by(JurnalUmum.tanggal)
        .all()
    )
    if jurnal:
        return _isi_sudah_disimpan(berkas, jurnal)
    return _isi_belum_disimpan(berkas) if berkas.status in BELUM_DISIMPAN else None


PENYUSUN: dict[str, Callable[[Session, Lingkup, str], str]] = {
    "laba_rugi": _laba_rugi,
    "posisi_keuangan": _posisi_keuangan,
    "neraca_saldo": _neraca_saldo,
    "dashboard": _dashboard,
    "jurnal": _jurnal_terakhir,
    "buku_besar": _buku_besar,
    "upload_summary": _daftar_unggahan,
    "anomali": _anomali,
}


def get_financial_context(db: Session, user_id: str, question: str, upload_id: str | None = None) -> str | None:
    """Data keuangan untuk menjawab pertanyaan, atau None kalau pertanyaannya tidak butuh data pengguna."""
    lingkup = Lingkup(user_id, tanggal_transaksi_terakhir(db, user_id), upload_id)
    bagian = [_analisis_unggahan(db, lingkup)]
    bagian += [PENYUSUN[topik](db, lingkup, question) for topik in _detect_intent(question)]
    return "\n\n---\n\n".join(teks for teks in bagian if teks) or None

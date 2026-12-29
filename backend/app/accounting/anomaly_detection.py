import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date
from statistics import median

import pandas as pd
from sqlalchemy.orm import Session

from app.accounting.format import baca_nominal, format_rupiah
from app.database.models import JurnalUmum
from app.services.ingestion.kolom_transaksi import DESKRIPSI, JUMLAH, TANGGAL, kenali_kolom

MAX_JURNAL_DIPERIKSA = 500
MAX_TEMUAN = 20


@dataclass
class TemuanAnomali:
    jenis: str
    tingkat: str
    no_bukti: str
    tanggal: str
    deskripsi: str
    detail: str
    nominal: float | None = None


def _normal_deskripsi(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").lower()).strip()


def _tambah(daftar: list[TemuanAnomali], temuan: TemuanAnomali) -> None:
    if len(daftar) < MAX_TEMUAN:
        daftar.append(temuan)


def _batas_outlier(values: list[float]) -> tuple[float, float] | None:
    if len(values) < 5:
        return None
    tengah = median(values)
    deviasi = [abs(value - tengah) for value in values]
    mad = median(deviasi)
    if mad == 0:
        mad = max(deviasi) or 1.0
    rentang = 3 * 1.4826 * mad
    return tengah - rentang, tengah + rentang


def _di_luar_rentang(batas: tuple[float, float]) -> str:
    bawah, atas = batas
    return f"Nominal di luar rentang wajar {format_rupiah(max(bawah, 0))} sampai {format_rupiah(atas)}"


def detect_from_journals(
    db: Session,
    user_id: str,
    upload_id: str | None = None,
) -> list[TemuanAnomali]:
    query = db.query(JurnalUmum).filter(JurnalUmum.created_by_id == user_id)
    if upload_id:
        query = query.filter(JurnalUmum.sumber_upload_id == upload_id)
    jurnals = query.order_by(JurnalUmum.tanggal.asc()).limit(MAX_JURNAL_DIPERIKSA).all()
    if not jurnals:
        return []

    temuan: list[TemuanAnomali] = []
    grup_duplikat: dict[tuple, list[JurnalUmum]] = defaultdict(list)
    nilai_jurnal: dict[str, float] = {}
    hari_ini = date.today()

    for jurnal in jurnals:
        details = jurnal.detail
        total_debit = sum(float(d.debit or 0) for d in details)
        total_kredit = sum(float(d.kredit or 0) for d in details)
        nilai_jurnal[jurnal.id] = round(total_debit, 2)
        tanggal = jurnal.tanggal.isoformat() if jurnal.tanggal else "-"

        if round(total_debit, 2) != round(total_kredit, 2):
            selisih = abs(total_debit - total_kredit)
            _tambah(temuan, TemuanAnomali(
                jenis="Jurnal tidak balance",
                tingkat="TINGGI",
                no_bukti=jurnal.no_bukti,
                tanggal=tanggal,
                deskripsi=jurnal.deskripsi,
                detail=f"Debit {format_rupiah(total_debit)} vs kredit {format_rupiah(total_kredit)}, selisih {format_rupiah(selisih)}",
                nominal=selisih,
            ))

        if len(details) < 2:
            _tambah(temuan, TemuanAnomali(
                jenis="Jumlah baris tidak lazim",
                tingkat="SEDANG",
                no_bukti=jurnal.no_bukti,
                tanggal=tanggal,
                deskripsi=jurnal.deskripsi,
                detail=f"Jurnal hanya memiliki {len(details)} baris detail",
            ))

        for detail in details:
            debit = float(detail.debit or 0)
            kredit = float(detail.kredit or 0)
            nama_akun = detail.akun.nama_akun if detail.akun else "Unknown"
            if (debit > 0 and kredit > 0) or (debit <= 0 and kredit <= 0):
                _tambah(temuan, TemuanAnomali(
                    jenis="Baris debit/kredit tidak valid",
                    tingkat="TINGGI",
                    no_bukti=jurnal.no_bukti,
                    tanggal=tanggal,
                    deskripsi=jurnal.deskripsi,
                    detail=f"Akun {nama_akun} memiliki debit {format_rupiah(debit)} dan kredit {format_rupiah(kredit)}",
                ))
            if detail.akun is not None and not detail.akun.is_active:
                _tambah(temuan, TemuanAnomali(
                    jenis="Akun nonaktif digunakan",
                    tingkat="SEDANG",
                    no_bukti=jurnal.no_bukti,
                    tanggal=tanggal,
                    deskripsi=jurnal.deskripsi,
                    detail=f"Akun {nama_akun} berstatus nonaktif",
                ))

        if jurnal.tanggal and jurnal.tanggal > hari_ini:
            _tambah(temuan, TemuanAnomali(
                jenis="Tanggal di masa depan",
                tingkat="SEDANG",
                no_bukti=jurnal.no_bukti,
                tanggal=tanggal,
                deskripsi=jurnal.deskripsi,
                detail=f"Tanggal jurnal {tanggal} lebih baru dari hari ini ({hari_ini.isoformat()})",
            ))

        kunci = (jurnal.tanggal, _normal_deskripsi(jurnal.deskripsi), round(total_debit, 2))
        grup_duplikat[kunci].append(jurnal)

    for (tanggal, deskripsi, nominal), grup in grup_duplikat.items():
        if len(grup) < 2:
            continue
        no_bukti = ", ".join(j.no_bukti for j in grup[:5])
        tanggal_str = tanggal.isoformat() if tanggal else "-"
        _tambah(temuan, TemuanAnomali(
            jenis="Transaksi duplikat",
            tingkat="SEDANG",
            no_bukti=no_bukti,
            tanggal=tanggal_str,
            deskripsi=deskripsi or "-",
            detail=f"{len(grup)} transaksi dengan tanggal, deskripsi, dan nominal sama",
            nominal=float(nominal),
        ))

    batas = _batas_outlier(list(nilai_jurnal.values()))
    if batas:
        bawah, atas = batas
        for jurnal in jurnals:
            nilai = nilai_jurnal.get(jurnal.id, 0.0)
            if nilai < bawah or nilai > atas:
                tanggal = jurnal.tanggal.isoformat() if jurnal.tanggal else "-"
                _tambah(temuan, TemuanAnomali(
                    jenis="Nominal outlier",
                    tingkat="SEDANG",
                    no_bukti=jurnal.no_bukti,
                    tanggal=tanggal,
                    deskripsi=jurnal.deskripsi,
                    detail=_di_luar_rentang(batas),
                    nominal=nilai,
                ))

    return temuan


def detect_from_table(tabel: pd.DataFrame, nama_file: str) -> list[TemuanAnomali]:
    """Baris kembar dan nominal mencolok di file yang belum disimpan ke jurnal."""
    tabel = kenali_kolom(tabel)
    if JUMLAH not in tabel.columns:
        return []

    baris_tabel = [
        (
            str(baris.get(TANGGAL, "-")),
            str(baris.get(DESKRIPSI, "-")),
            abs(baca_nominal(baris[JUMLAH]) or 0.0),
        )
        for baris in tabel.to_dict("records")
    ]
    temuan: list[TemuanAnomali] = []
    kembar = Counter((tanggal, _normal_deskripsi(deskripsi), nominal) for tanggal, deskripsi, nominal in baris_tabel)
    for (tanggal, deskripsi, nominal), jumlah in kembar.items():
        if jumlah > 1:
            _tambah(temuan, TemuanAnomali(
                jenis="Baris duplikat",
                tingkat="SEDANG",
                no_bukti=nama_file,
                tanggal=tanggal,
                deskripsi=deskripsi,
                detail=f"{jumlah} baris dengan tanggal, deskripsi, dan nominal sama",
                nominal=nominal,
            ))

    batas = _batas_outlier([nominal for _, _, nominal in baris_tabel if nominal])
    for tanggal, deskripsi, nominal in baris_tabel if batas else ():
        if nominal and not batas[0] <= nominal <= batas[1]:
            _tambah(temuan, TemuanAnomali(
                jenis="Nominal outlier",
                tingkat="SEDANG",
                no_bukti=nama_file,
                tanggal=tanggal,
                deskripsi=deskripsi,
                detail=_di_luar_rentang(batas),
                nominal=nominal,
            ))
    return temuan


def render_anomaly_context(temuan: list[TemuanAnomali], sumber: str) -> str:
    lines = [
        "## Hasil Pemeriksaan Anomali",
        f"Sumber: {sumber}",
        "Pemeriksaan terbatas: jurnal tidak balance, nominal outlier, transaksi duplikat, tanggal/akun/baris tidak valid.",
        "Daftar ini bersifat tertutup. Jangan menambah temuan di luar daftar berikut.",
        "",
    ]
    if not temuan:
        lines.append("Tidak ditemukan anomali dari pemeriksaan di atas.")
        return "\n".join(lines)

    lines.append("| Jenis | Tingkat | No. Bukti | Tanggal | Deskripsi | Detail | Nominal |")
    lines.append("|-------|---------|-----------|---------|-----------|--------|---------|")
    for item in temuan:
        nominal = format_rupiah(item.nominal) if item.nominal is not None else "-"
        lines.append(
            f"| {item.jenis} | {item.tingkat} | {item.no_bukti} | {item.tanggal} | "
            f"{item.deskripsi} | {item.detail} | {nominal} |"
        )
    return "\n".join(lines)

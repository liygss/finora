import math
import re
from datetime import date
from numbers import Real

NAMA_BULAN = (
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
)
PENGALI = {"miliar": 1e9, "milyar": 1e9, "juta": 1e6, "jt": 1e6, "ribu": 1e3, "rb": 1e3}


def format_rupiah(nilai: float) -> str:
    desimal = 0 if nilai == int(nilai) else 2
    angka = f"{abs(nilai):,.{desimal}f}".translate(str.maketrans(",.", ".,"))
    return f"-Rp{angka}" if nilai < 0 else f"Rp{angka}"


def format_tanggal(tanggal: date) -> str:
    return f"{tanggal.day} {NAMA_BULAN[tanggal.month - 1]} {tanggal.year}"


def format_bulan(tanggal: date) -> str:
    return f"{NAMA_BULAN[tanggal.month - 1]} {tanggal.year}"


def singkatan_bulan(tanggal: date) -> str:
    return NAMA_BULAN[tanggal.month - 1][:3]


def baca_nominal(nilai) -> float | None:
    """Membaca nominal yang ditulis orang, LLM, atau Excel: 25000000, "Rp25.000.000", "1,5 juta", "(30 rb)"."""
    if isinstance(nilai, bool) or not isinstance(nilai, (Real, str)):
        return None
    if not isinstance(nilai, str):
        return float(nilai) if math.isfinite(nilai) else None

    teks = re.sub(r"rp\.?|idr|\s", "", nilai.lower())
    tanda = -1 if teks.startswith(("-", "(")) else 1
    pengali = next((besar for satuan, besar in PENGALI.items() if satuan in teks), 1)
    teks = re.sub("|".join(PENGALI), "", teks).strip(".,-()")
    if re.fullmatch(r"\d{1,3}(\.\d{3})+(,\d+)?", teks):
        teks = teks.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", teks):
        teks = teks.replace(",", "")
    else:
        teks = teks.replace(",", ".")
    try:
        angka = float(teks)
    except ValueError:
        return None
    return angka * pengali * tanda if math.isfinite(angka) else None

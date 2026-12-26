from datetime import date

NAMA_BULAN = (
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
)


def format_rupiah(nilai: float) -> str:
    desimal = 0 if nilai == int(nilai) else 2
    return "Rp " + f"{nilai:,.{desimal}f}".translate(str.maketrans(",.", ".,"))


def format_tanggal(tanggal: date) -> str:
    return f"{tanggal.day} {NAMA_BULAN[tanggal.month - 1]} {tanggal.year}"


def format_bulan(tanggal: date) -> str:
    return f"{NAMA_BULAN[tanggal.month - 1]} {tanggal.year}"


def singkatan_bulan(tanggal: date) -> str:
    return NAMA_BULAN[tanggal.month - 1][:3]

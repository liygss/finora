"""
Helper query untuk Akun (Chart of Accounts).
Dipisah dari router supaya bisa dipakai ulang oleh buku_besar, neraca_saldo,
laporan_laba_rugi, laporan_posisi_keuangan, dan tax_engine tanpa bergantung
pada FastAPI request/response.
"""

from collections.abc import Iterable

from sqlalchemy.orm import Session

from app.database.models import Akun, KategoriAkun, SaldoNormal

DataAkun = tuple[str, str, KategoriAkun, str | None, SaldoNormal]


def get_akun_by_kode(db: Session, kode_akun: str, user_id: str) -> Akun | None:
    return db.query(Akun).filter(Akun.user_id == user_id, Akun.kode_akun == kode_akun).first()


def list_all_akun_aktif(db: Session, user_id: str) -> list[Akun]:
    return (
        db.query(Akun)
        .filter(Akun.user_id == user_id, Akun.is_active.is_(True))
        .order_by(Akun.kode_akun)
        .all()
    )


def tambah_akun_yang_belum_ada(db: Session, user_id: str, daftar_akun: Iterable[DataAkun]) -> int:
    """Tambahkan akun ke sesi tanpa commit; kode yang sudah dimiliki pengguna dilewati."""
    kode_terpakai = {kode for (kode,) in db.query(Akun.kode_akun).filter(Akun.user_id == user_id)}
    akun_baru = [
        Akun(
            user_id=user_id,
            kode_akun=kode,
            nama_akun=nama,
            kategori=kategori,
            sub_kategori=sub_kategori,
            saldo_normal=saldo_normal,
        )
        for kode, nama, kategori, sub_kategori, saldo_normal in daftar_akun
        if kode not in kode_terpakai
    ]
    db.add_all(akun_baru)
    return len(akun_baru)


def saldo_bertambah_di_debit(saldo_normal: SaldoNormal) -> bool:
    """True kalau debit menambah saldo akun (Aset & Beban), False kalau kredit yang menambah."""
    return saldo_normal == SaldoNormal.DEBIT


def hitung_saldo_akun(akun: Akun, total_debit: float, total_kredit: float) -> float:
    """
    Menghitung saldo akhir akun berdasarkan saldo normalnya.
    - Akun bersaldo normal DEBIT (Aset, Beban): saldo = total_debit - total_kredit
    - Akun bersaldo normal KREDIT (Liabilitas, Modal, Pendapatan): saldo = total_kredit - total_debit
    """
    if saldo_bertambah_di_debit(akun.saldo_normal):
        return round(total_debit - total_kredit, 2)
    return round(total_kredit - total_debit, 2)

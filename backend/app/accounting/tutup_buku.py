"""
Tutup Buku (Closing Entries) Tahunan.

Urutan sesuai siklus akuntansi SAK EMKM:
    1. Hitung saldo akun Pendapatan & Beban sepanjang tahun fiskal.
    2. Buat Jurnal Penutup (jenis = PENUTUP) yang "men-nol-kan" akun tersebut:
       - D semua akun Pendapatan (menghilangkan saldo kreditnya)
       - K semua akun Beban (menghilangkan saldo debitnya)
       - selisihnya (laba/rugi bersih) dipindah ke Laba Ditahan (3-3000)
    3. Bila ada saldo Prive (3-2000): tutup ke Modal Pemilik (3-1000).
    4. Kunci (is_locked=True) semua jurnal bertanggal di tahun tersebut.
    5. Catat satu record tutup_buku per (user, tahun) agar tidak dobel.
"""

from dataclasses import asdict, dataclass, field
from datetime import date

from sqlalchemy import extract
from sqlalchemy.orm import Session

from app.accounting.jurnal_umum import JurnalDetailInputDTO, JurnalError, next_no_bukti, tambah_jurnal
from app.accounting.neraca_saldo import get_neraca_saldo
from app.database.models import JenisJurnal, JurnalUmum, KategoriAkun, TutupBuku

KODE_LABA_DITAHAN = "3-3000"
KODE_PRIVE = "3-2000"
KODE_MODAL_PEMILIK = "3-1000"


@dataclass
class TutupBukuStatusRow:
    tahun: int
    is_closed: bool
    laba_bersih: float | None = None
    tanggal_tutup: date | None = None


@dataclass
class TutupBukuAkunSaldo:
    kode_akun: str
    nama_akun: str
    saldo: float  # negatif kalau akun bersaldo di sisi kebalikannya, mis. retur penjualan


@dataclass
class TutupBukuReview:
    tahun: int
    tanggal_per: date
    pendapatan: list[TutupBukuAkunSaldo] = field(default_factory=list)
    beban: list[TutupBukuAkunSaldo] = field(default_factory=list)
    total_pendapatan: float = 0.0
    total_beban: float = 0.0
    laba_bersih: float = 0.0
    prive: float = 0.0


@dataclass
class TutupBukuResult:
    tahun: int
    tanggal_tutup: date
    laba_bersih: float
    jurnal_penutup_id: str
    jurnal_penutup_no_bukti: str
    jurnal_prive_id: str | None = None
    jurnal_prive_no_bukti: str | None = None


def get_status(db: Session, user_id: str) -> list[TutupBukuStatusRow]:
    tahun_jurnal = extract("year", JurnalUmum.tanggal)
    daftar_tahun = db.query(tahun_jurnal).filter(JurnalUmum.created_by_id == user_id).distinct().order_by(tahun_jurnal)
    penutupan = {t.tahun: t for t in db.query(TutupBuku).filter(TutupBuku.user_id == user_id)}
    return [
        TutupBukuStatusRow(
            tahun=tahun,
            is_closed=tahun in penutupan,
            laba_bersih=float(penutupan[tahun].laba_bersih) if tahun in penutupan else None,
            tanggal_tutup=penutupan[tahun].tanggal_tutup if tahun in penutupan else None,
        )
        for (tahun,) in daftar_tahun
    ]


def review_tutup_buku(db: Session, user_id: str, tahun: int) -> TutupBukuReview:
    """Pendapatan, beban, laba, dan prive satu tahun, sebelum jurnal penutup."""
    akhir_tahun = date(tahun, 12, 31)
    saldo = get_neraca_saldo(
        db, user_id=user_id, tanggal_mulai=date(tahun, 1, 1), tanggal_akhir=akhir_tahun, tanpa_penutup=True
    )
    pendapatan = [
        TutupBukuAkunSaldo(b.kode_akun, b.nama_akun, b.saldo_kredit)
        for b in saldo.baris
        if b.kategori == KategoriAkun.PENDAPATAN.value and b.saldo_kredit
    ]
    beban = [
        TutupBukuAkunSaldo(b.kode_akun, b.nama_akun, b.saldo_debit)
        for b in saldo.baris
        if b.kategori == KategoriAkun.BEBAN.value and b.saldo_debit
    ]
    total_pendapatan = round(sum(p.saldo for p in pendapatan), 2)
    total_beban = round(sum(b.saldo for b in beban), 2)
    return TutupBukuReview(
        tahun=tahun,
        tanggal_per=akhir_tahun,
        pendapatan=pendapatan,
        beban=beban,
        total_pendapatan=total_pendapatan,
        total_beban=total_beban,
        laba_bersih=round(total_pendapatan - total_beban, 2),
        prive=sum(b.saldo_debit for b in saldo.baris if b.kode_akun == KODE_PRIVE),
    )


def _tolak_kalau_tahun_lama_terbuka(db: Session, user_id: str, tahun: int) -> None:
    """Setelah satu tahun ditutup, tahun-tahun sebelumnya terkunci dan labanya tidak bisa dipindahkan lagi."""
    status = get_status(db, user_id)
    tertutup_terakhir = max((s.tahun for s in status if s.is_closed), default=0)
    for s in status:
        if not tertutup_terakhir < s.tahun < tahun:
            continue
        review = review_tutup_buku(db, user_id, s.tahun)
        if review.pendapatan or review.beban:
            raise JurnalError(f"Tutup buku tahun {s.tahun} lebih dulu, baru tahun {tahun}.")


def _baris_penutup(kode_akun: str, debit_bersih: float) -> JurnalDetailInputDTO:
    return JurnalDetailInputDTO(kode_akun, debit=max(0.0, debit_bersih), kredit=max(0.0, -debit_bersih))


def tutup_buku(db: Session, user_id: str, tahun: int) -> TutupBukuResult:
    review = review_tutup_buku(db, user_id, tahun)
    if not review.pendapatan and not review.beban:
        raise JurnalError(
            f"Tidak ada transaksi pendapatan/beban pada tahun {tahun}, "
            "sehingga tutup buku tidak dapat dilakukan."
        )
    _tolak_kalau_tahun_lama_terbuka(db, user_id, tahun)

    def catat_penutup(deskripsi: str, detail: list[JurnalDetailInputDTO]) -> JurnalUmum:
        return tambah_jurnal(
            db,
            no_bukti=next_no_bukti(db, f"PBK-{tahun}", user_id),
            tanggal=review.tanggal_per,
            deskripsi=deskripsi,
            detail=detail,
            created_by_id=user_id,
            jenis=JenisJurnal.PENUTUP,
        )

    detail = [
        *(_baris_penutup(p.kode_akun, p.saldo) for p in review.pendapatan),
        *(_baris_penutup(b.kode_akun, -b.saldo) for b in review.beban),
    ]
    if review.laba_bersih:
        detail.append(_baris_penutup(KODE_LABA_DITAHAN, -review.laba_bersih))
    jurnal_penutup = catat_penutup(f"Tutup Buku Tahun {tahun}", detail)

    jurnal_prive = None
    if review.prive > 0:
        jurnal_prive = catat_penutup(
            f"Penutupan Prive Tahun {tahun}",
            [_baris_penutup(KODE_MODAL_PEMILIK, review.prive), _baris_penutup(KODE_PRIVE, -review.prive)],
        )

    db.query(JurnalUmum).filter(
        JurnalUmum.created_by_id == user_id,
        JurnalUmum.tanggal >= date(tahun, 1, 1),
        JurnalUmum.tanggal <= review.tanggal_per,
    ).update({JurnalUmum.is_locked: True}, synchronize_session=False)

    hasil = TutupBukuResult(
        tahun=tahun,
        tanggal_tutup=review.tanggal_per,
        laba_bersih=review.laba_bersih,
        jurnal_penutup_id=jurnal_penutup.id,
        jurnal_penutup_no_bukti=jurnal_penutup.no_bukti,
        jurnal_prive_id=jurnal_prive.id if jurnal_prive else None,
        jurnal_prive_no_bukti=jurnal_prive.no_bukti if jurnal_prive else None,
    )
    db.add(TutupBuku(user_id=user_id, **asdict(hasil)))
    db.commit()
    return hasil

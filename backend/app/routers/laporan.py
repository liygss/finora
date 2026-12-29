"""Endpoint neraca saldo, laba rugi, posisi keuangan, CALK, dan ekspornya."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.accounting.calk import get_calk
from app.accounting.laporan_laba_rugi import get_laporan_laba_rugi
from app.accounting.laporan_posisi_keuangan import get_laporan_posisi_keuangan
from app.accounting.neraca_saldo import get_neraca_saldo
from app.database.database import get_db
from app.database.models import User
from app.middleware.auth import require_active_user
from app.schemas.report_schema import (
    CalkResponse,
    LaporanLabaRugiResponse,
    LaporanPosisiKeuanganResponse,
    NeracaSaldoResponse,
)
from app.services.ekspor_laporan import buat_csv, buat_excel

router = APIRouter(prefix="/accounting/laporan", tags=["Accounting"])

PENGHITUNG = {
    "neraca-saldo": get_neraca_saldo,
    "laba-rugi": get_laporan_laba_rugi,
    "posisi-keuangan": get_laporan_posisi_keuangan,
    "calk": get_calk,
}


@router.get("/neraca-saldo", response_model=NeracaSaldoResponse)
def neraca_saldo(
    tanggal_per: date | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> NeracaSaldoResponse:
    hasil = get_neraca_saldo(db, tanggal_per, user_id=current_user.id)
    return NeracaSaldoResponse.model_validate(hasil, from_attributes=True)


@router.get("/laba-rugi", response_model=LaporanLabaRugiResponse)
def laporan_laba_rugi(
    tanggal_per: date | None = None,
    tanggal_mulai: date | None = None,
    tanggal_akhir: date | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> LaporanLabaRugiResponse:
    hasil = get_laporan_laba_rugi(
        db, tanggal_per, user_id=current_user.id,
        tanggal_mulai=tanggal_mulai, tanggal_akhir=tanggal_akhir,
    )
    return LaporanLabaRugiResponse.model_validate(hasil, from_attributes=True)


@router.get("/posisi-keuangan", response_model=LaporanPosisiKeuanganResponse)
def laporan_posisi_keuangan(
    tanggal_per: date | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> LaporanPosisiKeuanganResponse:
    hasil = get_laporan_posisi_keuangan(db, tanggal_per, user_id=current_user.id)
    return LaporanPosisiKeuanganResponse.model_validate(hasil, from_attributes=True)


@router.get("/calk", response_model=CalkResponse)
def laporan_calk(
    tanggal_per: date | None = None,
    ambang_material: float = 0,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> CalkResponse:
    hasil = get_calk(db, tanggal_per, ambang_material, user_id=current_user.id)
    return CalkResponse.model_validate(hasil, from_attributes=True)


def _hitung(
    jenis: str,
    db: Session,
    user_id: str,
    tanggal_per: date | None,
    tanggal_mulai: date | None,
    tanggal_akhir: date | None,
):
    rentang = {"tanggal_mulai": tanggal_mulai, "tanggal_akhir": tanggal_akhir} if jenis == "laba-rugi" else {}
    return PENGHITUNG[jenis](db, tanggal_per, user_id=user_id, **rentang)


def _unduhan(laporan_per_jenis: dict[str, object], nama: str, format: str, tanggal_per: date | None) -> Response:
    nama_berkas = f"{nama}_{tanggal_per or date.today():%Y%m%d}.{format}"
    if format == "xlsx":
        isi = buat_excel(laporan_per_jenis)
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        isi = buat_csv(laporan_per_jenis)
        media_type = "text/csv; charset=utf-8"
    return Response(isi, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{nama_berkas}"'})


@router.get("/{report_type}/export")
def export_laporan(
    report_type: str,
    format: str = Query("xlsx", pattern="^(xlsx|csv)$"),
    tanggal_per: date | None = None,
    tanggal_mulai: date | None = None,
    tanggal_akhir: date | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
):
    if report_type not in PENGHITUNG:
        raise HTTPException(status_code=404, detail=f"Jenis laporan '{report_type}' tidak dikenal")
    laporan = _hitung(report_type, db, current_user.id, tanggal_per, tanggal_mulai, tanggal_akhir)
    return _unduhan({report_type: laporan}, report_type, format, tanggal_per)


@router.get("/export-all")
def export_all_laporan(
    format: str = Query("xlsx", pattern="^(xlsx|csv)$"),
    tanggal_per: date | None = None,
    tanggal_mulai: date | None = None,
    tanggal_akhir: date | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
):
    laporan_per_jenis = {
        jenis: _hitung(jenis, db, current_user.id, tanggal_per, tanggal_mulai, tanggal_akhir) for jenis in PENGHITUNG
    }
    return _unduhan(laporan_per_jenis, "laporan-keuangan-semua", format, tanggal_per)

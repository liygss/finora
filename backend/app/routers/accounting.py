"""Endpoint akun, jurnal umum, jurnal penyesuaian, dan buku besar."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.accounting import jurnal_penyesuaian
from app.accounting.akun import get_akun_by_kode
from app.accounting.buku_besar import get_buku_besar
from app.accounting.jurnal_umum import JurnalDetailInputDTO, JurnalError
from app.accounting.jurnal_umum import buat_jurnal as service_buat_jurnal
from app.accounting.jurnal_umum import list_jurnal as service_list_jurnal
from app.database.database import get_db
from app.database.models import Akun, JenisJurnal, JurnalUmum, User
from app.middleware.auth import require_active_user
from app.schemas.report_schema import (
    BukuBesarResponse,
    PenyesuaianPenyusutanInput,
    PenyesuaianPerlengkapanInput,
)
from app.schemas.transaction_schema import (
    AkunCreate,
    AkunResponse,
    JurnalDetailResponse,
    JurnalUmumCreate,
    JurnalUmumResponse,
)

router = APIRouter(prefix="/accounting", tags=["Accounting"])


@router.get("/akun", response_model=list[AkunResponse])
def list_akun(
    kategori: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> list[Akun]:
    query = db.query(Akun).filter(Akun.user_id == current_user.id, Akun.is_active.is_(True))
    if kategori:
        query = query.filter(Akun.kategori == kategori.upper())
    return query.order_by(Akun.kode_akun).all()


@router.post("/akun", response_model=AkunResponse, status_code=status.HTTP_201_CREATED)
def create_akun(
    payload: AkunCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> Akun:
    if get_akun_by_kode(db, payload.kode_akun, current_user.id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Kode akun {payload.kode_akun} sudah dipakai",
        )
    akun = Akun(user_id=current_user.id, **payload.model_dump())
    db.add(akun)
    db.commit()
    db.refresh(akun)
    return akun


def _to_jurnal_response(jurnal: JurnalUmum) -> JurnalUmumResponse:
    detail_responses = [
        JurnalDetailResponse(
            kode_akun=d.akun.kode_akun,
            nama_akun=d.akun.nama_akun,
            debit=float(d.debit),
            kredit=float(d.kredit),
            keterangan=d.keterangan,
        )
        for d in jurnal.detail
    ]
    return JurnalUmumResponse(
        id=jurnal.id,
        no_bukti=jurnal.no_bukti,
        tanggal=jurnal.tanggal,
        deskripsi=jurnal.deskripsi,
        detail=detail_responses,
        created_at=jurnal.created_at,
    )


@router.get("/jurnal", response_model=list[JurnalUmumResponse])
def list_jurnal(
    tanggal_mulai: date | None = None,
    tanggal_akhir: date | None = None,
    jenis: JenisJurnal | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> list[JurnalUmumResponse]:
    jurnal_list = service_list_jurnal(db, tanggal_mulai, tanggal_akhir, jenis, user_id=current_user.id)
    return [_to_jurnal_response(j) for j in jurnal_list]


@router.post("/jurnal", response_model=JurnalUmumResponse, status_code=status.HTTP_201_CREATED)
def create_jurnal(
    payload: JurnalUmumCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> JurnalUmumResponse:
    detail_dto = [
        JurnalDetailInputDTO(d.kode_akun, d.debit, d.kredit, d.keterangan) for d in payload.detail
    ]
    try:
        jurnal = service_buat_jurnal(
            db,
            no_bukti=payload.no_bukti,
            tanggal=payload.tanggal,
            deskripsi=payload.deskripsi,
            detail=detail_dto,
            created_by_id=current_user.id,
        )
    except JurnalError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return _to_jurnal_response(jurnal)


@router.post("/jurnal-penyesuaian/perlengkapan", response_model=JurnalUmumResponse, status_code=status.HTTP_201_CREATED)
def create_penyesuaian_perlengkapan(
    payload: PenyesuaianPerlengkapanInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> JurnalUmumResponse:
    try:
        jurnal = jurnal_penyesuaian.penyesuaian_perlengkapan_terpakai(
            db, created_by_id=current_user.id, **payload.model_dump()
        )
    except JurnalError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return _to_jurnal_response(jurnal)


@router.post("/jurnal-penyesuaian/penyusutan", response_model=JurnalUmumResponse, status_code=status.HTTP_201_CREATED)
def create_penyesuaian_penyusutan(
    payload: PenyesuaianPenyusutanInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> JurnalUmumResponse:
    try:
        jurnal = jurnal_penyesuaian.penyesuaian_penyusutan_aset(
            db, created_by_id=current_user.id, **payload.model_dump()
        )
    except JurnalError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return _to_jurnal_response(jurnal)


@router.get("/buku-besar/{kode_akun}", response_model=BukuBesarResponse)
def buku_besar(
    kode_akun: str,
    tanggal_mulai: date | None = None,
    tanggal_akhir: date | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> BukuBesarResponse:
    try:
        hasil = get_buku_besar(db, kode_akun, current_user.id, tanggal_mulai, tanggal_akhir)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return BukuBesarResponse.model_validate(hasil, from_attributes=True)


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "module": "accounting"}

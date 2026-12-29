"""Endpoint penutupan buku tahunan."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.accounting import tutup_buku as tutup_buku_engine
from app.accounting.jurnal_umum import JurnalError
from app.accounting.periode import get_tahun_tertutup
from app.database.database import get_db
from app.database.models import User
from app.middleware.auth import require_active_user
from app.schemas.report_schema import (
    TutupBukuRequest,
    TutupBukuResultResponse,
    TutupBukuReviewResponse,
    TutupBukuStatusRow,
)

router = APIRouter(prefix="/accounting/tutup-buku", tags=["Accounting"])


@router.get("/status", response_model=list[TutupBukuStatusRow])
def tutup_buku_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
):
    return tutup_buku_engine.get_status(db, current_user.id)


@router.get("/{tahun}/review", response_model=TutupBukuReviewResponse)
def tutup_buku_review(
    tahun: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
):
    return tutup_buku_engine.review_tutup_buku(db, current_user.id, tahun)


@router.post("", response_model=TutupBukuResultResponse, status_code=status.HTTP_201_CREATED)
def create_tutup_buku(
    payload: TutupBukuRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
):
    if payload.tahun in get_tahun_tertutup(db, current_user.id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Tahun {payload.tahun} sudah ditutup.")
    try:
        return tutup_buku_engine.tutup_buku(db, current_user.id, payload.tahun)
    except JurnalError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

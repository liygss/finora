"""Endpoint kalkulator PPh Final UMKM dan PPN."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.accounting import tax_engine
from app.database.models import User
from app.middleware.auth import require_active_user
from app.schemas.report_schema import (
    PPhFinalUMKMRequest,
    PPhFinalUMKMResponse,
    PPNRequest,
    PPNResponse,
)
from app.services import konsultasi_pajak

router = APIRouter(prefix="/accounting/pajak", tags=["Accounting"])


@router.post("/pph-final-umkm", response_model=PPhFinalUMKMResponse)
def hitung_pph_final_umkm(
    payload: PPhFinalUMKMRequest,
    _: User = Depends(require_active_user),
) -> PPhFinalUMKMResponse:
    try:
        hasil = konsultasi_pajak.hitung_pph(payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return PPhFinalUMKMResponse.model_validate(hasil, from_attributes=True)


@router.post("/ppn", response_model=PPNResponse)
def hitung_ppn(
    payload: PPNRequest,
    _: User = Depends(require_active_user),
) -> PPNResponse:
    hitung = tax_engine.hitung_ppn_dari_harga_termasuk_pajak if payload.sudah_termasuk_ppn else tax_engine.hitung_ppn
    try:
        hasil = hitung(payload.nilai, payload.barang_mewah)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return PPNResponse.model_validate(hasil, from_attributes=True)

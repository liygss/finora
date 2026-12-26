"""Endpoint asisten untuk mencatat jurnal dari teks dan melihat hasil file yang diunggah."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.accounting.jurnal_umum import JurnalError
from app.config.logging import get_logger
from app.database.database import get_db
from app.database.models import UploadedFile, User
from app.llm.ollama_service import chat_completion
from app.middleware.auth import require_active_user
from app.routers.panggil_ai import panggil_ai
from app.schemas.chatbot_schema import (
    CreateDatasetRequest,
    CreateDatasetResponse,
    CreateJournalRequest,
    FollowUpSuggestion,
    JournalCreated,
    ParseDatasetRequest,
    ParseDatasetResponse,
    ParseTransactionRequest,
    ParseTransactionResponse,
    UpdateTransactionRequest,
    UploadResultResponse,
)
from app.services import hasil_unggahan, jurnal_dari_teks

router = APIRouter(prefix="/chatbot", tags=["Chatbot"])
logger = get_logger(__name__)


@router.post("/parse-transaction", response_model=ParseTransactionResponse)
async def parse_transaction(
    payload: ParseTransactionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> ParseTransactionResponse:
    pesan = jurnal_dari_teks.susun_pesan(db, current_user.id, jurnal_dari_teks.PROMPT_TRANSAKSI, payload.message)
    jawaban = await panggil_ai(chat_completion, pesan, temperature=0.1)
    return jurnal_dari_teks.baca_transaksi(db, current_user.id, jawaban)


@router.post("/parse-dataset", response_model=ParseDatasetResponse)
async def parse_dataset(
    payload: ParseDatasetRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> ParseDatasetResponse:
    pesan = jurnal_dari_teks.susun_pesan(
        db, current_user.id, jurnal_dari_teks.PROMPT_BANYAK_TRANSAKSI, payload.message
    )
    jawaban = await panggil_ai(chat_completion, pesan, temperature=0.1)
    return jurnal_dari_teks.baca_banyak_transaksi(db, current_user.id, jawaban)


@router.post("/update-transaction")
async def update_transaction(
    payload: UpdateTransactionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> dict:
    pesan = jurnal_dari_teks.susun_pesan_perubahan(
        db, current_user.id, payload.current_transaction, payload.update_command
    )
    jawaban = await panggil_ai(chat_completion, pesan, temperature=0.1)
    return jurnal_dari_teks.baca_perubahan(db, current_user.id, jawaban, payload.current_transaction)


@router.post("/create-journal")
async def create_journal_from_chat(
    payload: CreateJournalRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> dict:
    try:
        jurnal = jurnal_dari_teks.catat_transaksi(db, current_user.id, payload)
    except JurnalError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {
        "status": "ok",
        "message": f"Jurnal {jurnal.no_bukti} berhasil dibuat",
        "jurnal_id": jurnal.id,
        "no_bukti": jurnal.no_bukti,
    }


@router.post("/create-dataset", response_model=CreateDatasetResponse)
async def create_dataset(
    payload: CreateDatasetRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> CreateDatasetResponse:
    """Transaksi yang ditolak dilewati supaya yang lain tetap tersimpan."""
    tersimpan = []
    for transaksi in payload.items:
        try:
            jurnal = jurnal_dari_teks.catat_transaksi(db, current_user.id, transaksi)
        except JurnalError as exc:
            logger.warning("Transaksi '%s' tidak disimpan: %s", transaksi.deskripsi, exc)
            continue
        tersimpan.append(JournalCreated(jurnal_id=jurnal.id, no_bukti=jurnal.no_bukti))
    return CreateDatasetResponse(status="ok", total=len(tersimpan), journals=tersimpan)


def _unggahan_milik_pengguna(
    upload_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> UploadedFile:
    berkas = (
        db.query(UploadedFile)
        .filter(UploadedFile.id == upload_id, UploadedFile.uploaded_by_id == current_user.id)
        .first()
    )
    if berkas is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Upload tidak ditemukan")
    return berkas


@router.get("/upload/{upload_id}/result", response_model=UploadResultResponse)
def get_upload_result(
    berkas: UploadedFile = Depends(_unggahan_milik_pengguna), db: Session = Depends(get_db)
) -> UploadResultResponse:
    return hasil_unggahan.rangkum_unggahan(db, berkas)


@router.get("/upload/{upload_id}/follow-ups", response_model=list[FollowUpSuggestion])
def get_upload_follow_ups(
    berkas: UploadedFile = Depends(_unggahan_milik_pengguna), db: Session = Depends(get_db)
) -> list[FollowUpSuggestion]:
    return hasil_unggahan.saran_pertanyaan(db, berkas)

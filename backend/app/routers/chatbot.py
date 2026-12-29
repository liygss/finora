"""Endpoint tanya jawab asisten: pertanyaan umum dan konsultasi pajak."""

import asyncio
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.database.database import (
    check_db_connection,
    check_qdrant_connection,
    get_database_size_mb,
    get_db,
)
from app.database.models import User
from app.llm.embedding_service import is_embedding_ready
from app.llm.ollama_service import OllamaError
from app.middleware.auth import require_active_user
from app.rag.prompt_builder import INJECTION_ANSWER, detect_domain, is_prompt_injection, normalize_query
from app.rag.rag_pipeline import ask
from app.rag.retriever import RetrievedChunk
from app.routers.panggil_ai import jalankan_di_thread, panggil_ai
from app.schemas.chatbot_schema import (
    ChatRequest,
    ChatResponse,
    RetrievedSource,
    TaxChatRequest,
    TaxChatResponse,
    TaxConsultRequest,
    TaxConsultResponse,
)
from app.schemas.report_schema import PPhFinalUMKMRequest
from app.services import konsultasi_pajak
from app.services.data_context_service import get_financial_context
from app.services.konsultasi_pajak import HasilKonsultasi

router = APIRouter(prefix="/chatbot", tags=["Chatbot"])

LABEL_DATA_PAJAK = "## Data Perhitungan Pajak Pengguna:\n\n"


def _sesi_lokal(session_id: str | None) -> str:
    """Jawaban yang tidak lewat LLM tidak disimpan, jadi tidak punya sesi di database."""
    return session_id or f"local-{uuid4().hex}"


def _sumber(potongan: list[RetrievedChunk]) -> list[RetrievedSource]:
    return [
        RetrievedSource(
            chunk_id=p.qdrant_point_id,
            content_snippet=p.content[:200],
            score=p.score,
            source_filename=p.source_filename,
        )
        for p in potongan
    ]


@router.get("/health")
def health() -> dict:
    """Hanya memeriksa koneksi, tidak memanggil LLM, supaya tetap cepat."""
    db_ok = check_db_connection()
    qdrant_ok = check_qdrant_connection()
    embedding_ready = is_embedding_ready()

    degraded = []
    if not db_ok:
        degraded.append("database")
    if not qdrant_ok:
        degraded.append("qdrant")
    if not embedding_ready:
        degraded.append("embedding_belum_warm")

    # Kalau kuota habis, penyedia database menghentikan seluruh aplikasi, jadi perlu terlihat lebih awal.
    db_size_mb = get_database_size_mb() if db_ok else None
    if db_size_mb is not None and db_size_mb >= settings.DB_SIZE_WARN_MB:
        degraded.append(f"penyimpanan_database_mendekati_kuota({db_size_mb}MB)")

    pakai_qdrant = settings.EMBEDDING_PROVIDER.lower() == "qdrant"
    return {
        "status": "ok" if db_ok else "degraded",
        "module": "chatbot",
        "rag": {
            "database": db_ok,
            "qdrant": qdrant_ok,
            "embedding_ready": embedding_ready,
            "embedding_provider": settings.EMBEDDING_PROVIDER,
            "embedding_model": settings.QDRANT_INFERENCE_MODEL if pakai_qdrant else settings.EMBEDDING_MODEL,
        },
        "database_size_mb": db_size_mb,
        "degraded": degraded,
    }


@router.post("/ask", response_model=ChatResponse)
async def ask_chatbot(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> ChatResponse:
    pesan = normalize_query(payload.message)
    pesan_diperbaiki = pesan if pesan != payload.message else None
    data_keuangan = None

    if not is_prompt_injection(pesan):
        hitungan = _lanjutkan_hitungan(payload.data_pajak, pesan)
        if not hitungan.ada and detect_domain(pesan) == "tax":
            hitungan = konsultasi_pajak.hitung_dari_parameter(konsultasi_pajak.ekstrak_parameter_lokal(pesan))
        if hitungan.ada:
            return ChatResponse(
                session_id=_sesi_lokal(payload.session_id),
                answer=konsultasi_pajak.susun_jawaban(hitungan),
                has_financial_data=hitungan.data_pajak is None,
                corrected_message=pesan_diperbaiki,
                data_pajak=hitungan.data_pajak,
            )
        data_keuangan = get_financial_context(db, current_user.id, pesan, upload_id=payload.upload_id)

    hasil = await panggil_ai(ask, db, current_user.id, payload.session_id, pesan, data_keuangan, payload.page)
    return ChatResponse(
        session_id=hasil.session_id,
        answer=hasil.answer,
        sources=_sumber(hasil.sources),
        has_financial_data=data_keuangan is not None,
        corrected_message=pesan_diperbaiki,
        data_pajak=payload.data_pajak,
    )


def _lanjutkan_hitungan(data_pajak: PPhFinalUMKMRequest | None, pesan: str) -> HasilKonsultasi:
    return konsultasi_pajak.lanjutkan_hitungan(data_pajak, pesan) if data_pajak else HasilKonsultasi()


async def _parameter_pajak(pesan: str) -> dict | None:
    parameter_lokal = konsultasi_pajak.ekstrak_parameter_lokal(pesan)
    if konsultasi_pajak.minta_hitungan(parameter_lokal):
        return parameter_lokal
    try:
        parameter = await asyncio.to_thread(konsultasi_pajak.ekstrak_parameter, pesan)
    except OllamaError:
        return parameter_lokal
    return konsultasi_pajak.gabungkan_parameter(parameter, parameter_lokal)


@router.post("/tax-chat", response_model=TaxChatResponse)
async def tax_chat(
    payload: TaxChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> TaxChatResponse:
    """Permintaan hitung dijawab kalkulator; pertanyaan lain diteruskan ke LLM."""
    pesan = normalize_query(payload.message)
    pesan_diperbaiki = pesan if pesan != payload.message else None

    if not is_prompt_injection(pesan):
        hitungan = _lanjutkan_hitungan(payload.data_pajak, pesan)
        if not hitungan.ada:
            hitungan = konsultasi_pajak.hitung_dari_parameter(await _parameter_pajak(pesan))
        if hitungan.ada:
            return TaxChatResponse(
                session_id=_sesi_lokal(payload.session_id),
                answer=konsultasi_pajak.susun_jawaban(hitungan),
                calculation=konsultasi_pajak.susun_perhitungan(hitungan),
                corrected_message=pesan_diperbaiki,
                data_pajak=hitungan.data_pajak,
            )

    hasil = await panggil_ai(ask, db, current_user.id, payload.session_id, pesan, None, payload.page)
    return TaxChatResponse(
        session_id=hasil.session_id,
        answer=hasil.answer,
        sources=_sumber(hasil.sources),
        corrected_message=pesan_diperbaiki,
        data_pajak=payload.data_pajak,
    )


@router.post("/tax-consult", response_model=TaxConsultResponse)
async def tax_consult(
    payload: TaxConsultRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> TaxConsultResponse:
    """Hitung pajak dari isian kalkulator, lalu minta LLM menjelaskan kalau ada pertanyaan."""
    isian = PPhFinalUMKMRequest.model_validate(payload.model_dump())
    try:
        pph = konsultasi_pajak.hitung_pph(isian)
        ppn = None
        if payload.include_ppn:
            if payload.nilai_transaksi is None:
                raise ValueError("Nilai transaksi diperlukan untuk menghitung PPN.")
            ppn = konsultasi_pajak.hitung_ppn(
                payload.nilai_transaksi, payload.sudah_termasuk_ppn, payload.barang_mewah
            )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    hitungan = HasilKonsultasi(isian, pph, ppn)
    pertanyaan = normalize_query(payload.pertanyaan) if payload.pertanyaan else None
    jawaban_kalkulator = TaxConsultResponse(
        session_id=_sesi_lokal(payload.session_id),
        answer=konsultasi_pajak.susun_jawaban(hitungan),
        pph=pph.__dict__,
        ppn=ppn.__dict__ if ppn else None,
        corrected_message=pertanyaan if pertanyaan != payload.pertanyaan else None,
    )
    if not pertanyaan:
        return jawaban_kalkulator
    if is_prompt_injection(pertanyaan):
        return jawaban_kalkulator.model_copy(update={"answer": INJECTION_ANSWER})

    konteks = konsultasi_pajak.susun_konteks(hitungan)
    try:
        hasil = await jalankan_di_thread(
            ask, db, current_user.id, payload.session_id, pertanyaan, konteks, payload.page, LABEL_DATA_PAJAK
        )
    except (asyncio.TimeoutError, OllamaError):
        return jawaban_kalkulator

    penjelasan = {"session_id": hasil.session_id, "sources": _sumber(hasil.sources)}
    if not konsultasi_pajak.adalah_penolakan(hasil.answer):
        penjelasan["answer"] = hasil.answer
    return jawaban_kalkulator.model_copy(update=penjelasan)

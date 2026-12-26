"""Menjalankan fungsi LLM dengan batas waktu dan menerjemahkan kegagalannya ke galat HTTP."""

import asyncio
from collections.abc import Callable
from typing import TypeVar

from fastapi import HTTPException, status

from app.config.logging import get_logger
from app.llm.ollama_service import OllamaError

logger = get_logger(__name__)

BATAS_WAKTU_DETIK = 60
Hasil = TypeVar("Hasil")


async def jalankan_di_thread(fungsi: Callable[..., Hasil], *args, batas_detik: int = BATAS_WAKTU_DETIK, **kwargs) -> Hasil:
    return await asyncio.wait_for(asyncio.to_thread(fungsi, *args, **kwargs), timeout=batas_detik)


async def panggil_ai(fungsi: Callable[..., Hasil], *args, batas_detik: int = BATAS_WAKTU_DETIK, **kwargs) -> Hasil:
    try:
        return await jalankan_di_thread(fungsi, *args, batas_detik=batas_detik, **kwargs)
    except asyncio.TimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Layanan AI terlalu lama merespons. Coba lagi nanti.",
        ) from exc
    except OllamaError as exc:
        logger.warning("Panggilan AI gagal: %s", exc)
        raise _galat_http(exc) from exc


def _galat_http(exc: OllamaError) -> HTTPException:
    pesan = str(exc).lower()
    if "prompt is too long" in pesan or "context length" in pesan:
        return HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=(
                "Data terlalu besar untuk diproses AI dalam satu permintaan. "
                "Coba pertanyaan yang lebih spesifik, atau gunakan data yang lebih kecil."
            ),
        )
    if getattr(exc, "quota_exceeded", False):
        detail = (
            "Kuota layanan AI sedang habis dan layanan cadangan tidak tersedia. "
            "Silakan coba lagi nanti atau hubungi admin."
        )
    else:
        detail = "Layanan AI sedang tidak tersedia. Silakan coba lagi nanti."
    return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=detail)

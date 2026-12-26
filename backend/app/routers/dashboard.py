"""Endpoint dashboard: ringkasan, tren, rincian beban, proyeksi, peringatan, dan Insight AI."""

import asyncio
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.accounting.dashboard_metrics import get_statistik_produk
from app.config.logging import get_logger
from app.database.database import get_db
from app.database.models import JenisJurnal, JurnalUmum, StatusUpload, UploadedFile, User
from app.llm.ollama_service import OllamaError, chat_completion
from app.middleware.auth import require_active_user
from app.schemas.report_schema import (
    DashboardAlertsResponse,
    DashboardInsightResponse,
    DashboardOverviewResponse,
    DashboardSummaryResponse,
    KategoriBreakdown,
    MonthlyTrendResponse,
    PiutangUtangResponse,
    ProyeksiResponse,
    StatistikProdukItem,
)
from app.services import dashboard as layanan
from app.services.dashboard import Lingkup

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])
logger = get_logger(__name__)

INSIGHT_TIMEOUT_SECONDS = 90


def _tanggal_transaksi_terakhir(db: Session, user_id: str, upload_id: str | None) -> date:
    query = db.query(func.max(JurnalUmum.tanggal)).filter(
        JurnalUmum.created_by_id == user_id, JurnalUmum.jenis != JenisJurnal.PENUTUP
    )
    if upload_id:
        query = query.filter(JurnalUmum.sumber_upload_id == upload_id)
    return query.scalar() or date.today()


def get_lingkup(
    tanggal_per: date | None = None,
    upload_id: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> Lingkup:
    """Tanpa `tanggal_per`, dashboard mengikuti tanggal transaksi terakhir."""
    if upload_id:
        berkas = db.query(UploadedFile.id).filter(
            UploadedFile.id == upload_id,
            UploadedFile.uploaded_by_id == current_user.id,
            UploadedFile.status == StatusUpload.POSTED,
        )
        if berkas.first() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="File upload tidak ditemukan atau belum committed"
            )
    tanggal = tanggal_per or _tanggal_transaksi_terakhir(db, current_user.id, upload_id)
    return Lingkup(current_user.id, tanggal, upload_id)


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "module": "dashboard"}


@router.get("/summary", response_model=DashboardSummaryResponse)
def summary(lingkup: Lingkup = Depends(get_lingkup), db: Session = Depends(get_db)) -> DashboardSummaryResponse:
    return DashboardSummaryResponse.model_validate(layanan.ringkasan(db, lingkup), from_attributes=True)


@router.get("/monthly", response_model=list[MonthlyTrendResponse])
def monthly(
    tanggal_mulai: date | None = None,
    jumlah_bulan: int = 6,
    lingkup: Lingkup = Depends(get_lingkup),
    db: Session = Depends(get_db),
) -> list[MonthlyTrendResponse]:
    tren = layanan.tren_bulanan(db, lingkup, jumlah_bulan, tanggal_mulai)
    return [MonthlyTrendResponse.model_validate(b, from_attributes=True) for b in tren]


@router.get("/kategori", response_model=list[KategoriBreakdown])
def kategori(
    tanggal_mulai: date | None = None,
    lingkup: Lingkup = Depends(get_lingkup),
    db: Session = Depends(get_db),
) -> list[KategoriBreakdown]:
    return layanan.beban_terbesar(db, lingkup, tanggal_mulai=tanggal_mulai)


@router.get("/insight", response_model=DashboardInsightResponse)
async def insight(
    lingkup: Lingkup = Depends(get_lingkup),
    db: Session = Depends(get_db),
) -> DashboardInsightResponse:
    data = layanan.ringkasan(db, lingkup)
    if data.belum_ada_data:
        return DashboardInsightResponse(
            insight=(
                "Belum ada data transaksi untuk dianalisis. Upload file transaksi "
                "atau buat jurnal baru, lalu Insight AI akan otomatis merangkum "
                "kondisi keuangan usaha Anda."
            ),
            generated_at=date.today(),
            has_data=False,
        )

    pesan = layanan.susun_pesan_insight(db, lingkup, data)
    try:
        jawaban = await asyncio.wait_for(
            asyncio.to_thread(chat_completion, pesan, temperature=0.3),
            timeout=INSIGHT_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Insight AI terlalu lama merespons. Silakan coba lagi nanti.",
        ) from exc
    except OllamaError as exc:
        logger.warning("Insight AI gagal: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Layanan AI sedang sibuk. Silakan coba lagi.",
        ) from exc

    return DashboardInsightResponse(
        insight=jawaban.strip() or "Belum ada insight yang bisa disusun.",
        generated_at=date.today(),
        has_data=True,
    )


@router.get("/piutang-utang", response_model=PiutangUtangResponse)
def piutang_utang(lingkup: Lingkup = Depends(get_lingkup), db: Session = Depends(get_db)) -> PiutangUtangResponse:
    return layanan.piutang_dan_utang(db, lingkup)


@router.get("/proyeksi", response_model=ProyeksiResponse)
def proyeksi(lingkup: Lingkup = Depends(get_lingkup), db: Session = Depends(get_db)) -> ProyeksiResponse:
    return ProyeksiResponse(tanggal_per=lingkup.tanggal_per, proyeksi=layanan.proyeksi_kas(db, lingkup))


@router.get("/alerts", response_model=DashboardAlertsResponse)
def alerts(lingkup: Lingkup = Depends(get_lingkup), db: Session = Depends(get_db)) -> DashboardAlertsResponse:
    data = layanan.ringkasan(db, lingkup)
    return DashboardAlertsResponse(alerts=layanan.susun_peringatan(db, lingkup, data))


@router.get("/overview", response_model=DashboardOverviewResponse)
def overview(
    tanggal_mulai: date | None = None,
    jumlah_bulan: int = 6,
    lingkup: Lingkup = Depends(get_lingkup),
    db: Session = Depends(get_db),
) -> DashboardOverviewResponse:
    """Seluruh isi dashboard dalam satu request, kecuali proyeksi dan Insight AI."""
    data = layanan.ringkasan(db, lingkup, tanggal_mulai)
    produk = get_statistik_produk(db, lingkup.tanggal_per, **lingkup.sumber)
    return DashboardOverviewResponse(
        summary=DashboardSummaryResponse.model_validate(data, from_attributes=True),
        monthly=monthly(tanggal_mulai, jumlah_bulan, lingkup, db),
        alerts=layanan.susun_peringatan(db, lingkup, data),
        piutang_utang=layanan.piutang_dan_utang(db, lingkup),
        kategori=layanan.beban_terbesar(db, lingkup, tanggal_mulai=tanggal_mulai),
        produk=[StatistikProdukItem.model_validate(p, from_attributes=True) for p in produk],
    )

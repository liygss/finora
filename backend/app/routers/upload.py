"""Endpoint unggah file: simpan dulu (STAGED), tinjau, lalu jadikan jurnal lewat commit."""

import uuid

from fastapi import APIRouter, Depends, Form, HTTPException, Request, UploadFile, status
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from app.config.logging import get_logger
from app.database.database import get_db
from app.database.models import JurnalUmum, RoleUser, StatusUpload, UploadedFile, User
from app.middleware.auth import require_active_user
from app.schemas.upload_schema import CommitResponse, TinjauanUploadResponse, UploadedFileResponse
from app.services import unggahan
from app.services.ingestion.file_loader import FileTidakTerbaca
from app.services.ingestion.ingestion_pipeline import pesan_gagal, process_uploaded_file
from app.services.ingestion.validator import validate_upload

router = APIRouter(prefix="/upload", tags=["Upload"])
logger = get_logger(__name__)
limiter = Limiter(key_func=get_remote_address)

BELUM_DIPROSES = {StatusUpload.STAGED, StatusUpload.FAILED}


def get_berkas(
    upload_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> UploadedFile:
    try:
        uuid.UUID(upload_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="upload_id harus berupa UUID yang valid"
        ) from exc
    berkas = (
        db.query(UploadedFile)
        .filter(UploadedFile.id == upload_id, UploadedFile.uploaded_by_id == current_user.id)
        .first()
    )
    if berkas is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Upload tidak ditemukan")
    return berkas


def _jadikan_jurnal(db: Session, berkas: UploadedFile) -> None:
    try:
        process_uploaded_file(db, berkas)
    except FileTidakTerbaca as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001 - rinciannya sudah dicatat process_uploaded_file
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Gagal memproses file: {pesan_gagal(exc)}"
        ) from exc
    unggahan.lepas_isi(db, berkas)


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "module": "upload"}


@router.post("/file", response_model=UploadedFileResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def upload_file(
    request: Request,
    file: UploadFile,
    context: str | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_active_user),
) -> UploadedFile:
    """Dengan `context=setup` file langsung dijadikan jurnal, tanpa menunggu commit."""
    isi = await file.read()
    validasi = validate_upload(file.filename, len(isi))
    if not validasi.is_valid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=validasi.error)

    konteks = (context or request.query_params.get("context") or "chat").lower()
    berkas = UploadedFile(
        original_filename=file.filename,
        stored_path=unggahan.simpan_ke_disk(isi, file.filename),
        file_bytes=isi,
        file_type=validasi.file_type,
        file_size_bytes=len(isi),
        uploaded_by_id=current_user.id,
        status=StatusUpload.STAGED,
        context=konteks if konteks == "setup" else "chat",
    )
    db.add(berkas)
    db.commit()
    if berkas.context == "setup":
        _jadikan_jurnal(db, berkas)
    return berkas


@router.get("/", response_model=list[UploadedFileResponse])
def list_uploads(
    db: Session = Depends(get_db), current_user: User = Depends(require_active_user)
) -> list[UploadedFile]:
    return (
        db.query(UploadedFile)
        .filter(UploadedFile.uploaded_by_id == current_user.id)
        .order_by(UploadedFile.created_at.desc())
        .all()
    )


@router.delete("/reset", status_code=status.HTTP_204_NO_CONTENT)
def reset_user_data(db: Session = Depends(get_db), current_user: User = Depends(require_active_user)) -> None:
    """Hapus semua file dan jurnal milik pengguna, termasuk jurnal yang dicatat manual."""
    if current_user.role not in (RoleUser.OWNER, RoleUser.ADMIN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Hanya owner atau admin yang boleh mereset data"
        )
    unggahan.kosongkan_pembukuan(db, current_user.id)


@router.get("/{upload_id}", response_model=UploadedFileResponse)
def get_upload_status(berkas: UploadedFile = Depends(get_berkas)) -> UploadedFile:
    return berkas


@router.get("/{upload_id}/tinjauan", response_model=TinjauanUploadResponse)
def tinjau_upload(
    berkas: UploadedFile = Depends(get_berkas), db: Session = Depends(get_db)
) -> TinjauanUploadResponse:
    """Jurnal yang akan terbentuk kalau file ini di-commit. Tidak mengubah data."""
    if berkas.status not in BELUM_DIPROSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="File ini sudah diproses, tidak ada yang perlu ditinjau."
        )
    try:
        return unggahan.tinjau(db, berkas)
    except (FileTidakTerbaca, OSError) as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=pesan_gagal(exc)) from exc


@router.delete("/{upload_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_upload(berkas: UploadedFile = Depends(get_berkas), db: Session = Depends(get_db)) -> None:
    terkunci = unggahan.jurnal_terkunci(db, berkas)
    if terkunci:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"File ini berisi transaksi tahun {terkunci.tanggal.year} yang bukunya sudah ditutup, jadi tidak bisa dihapus.",
        )
    unggahan.hapus(db, berkas)


@router.post("/{upload_id}/commit", response_model=CommitResponse)
@limiter.limit("10/minute")
def commit_upload(
    request: Request, berkas: UploadedFile = Depends(get_berkas), db: Session = Depends(get_db)
) -> CommitResponse:
    """Jadikan jurnal. File yang pernah gagal boleh dicoba lagi."""
    if berkas.status not in BELUM_DIPROSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File ini sudah diproses. Buka jurnal untuk melihat hasilnya.",
        )
    _jadikan_jurnal(db, berkas)
    jumlah = db.query(JurnalUmum).filter(JurnalUmum.sumber_upload_id == berkas.id).count()
    return CommitResponse(status=berkas.status.value, journal_count=jumlah, upload_id=berkas.id)

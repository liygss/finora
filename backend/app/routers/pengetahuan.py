"""Endpoint admin untuk dokumen yang dipelajari asisten."""

from contextlib import suppress

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.database import SessionLocal, get_db
from app.database.models import DocumentChunk, UploadedFile, User
from app.middleware.auth import require_admin
from app.schemas.upload_schema import KnowledgeInput, KnowledgeResponse
from app.services import unggahan
from app.services.ingestion.ingestion_pipeline import ingest_static_markdown

router = APIRouter(prefix="/upload/knowledge", tags=["Upload"], dependencies=[Depends(require_admin)])


def _pelajari(upload_id: str, konten: str, kategori: str) -> None:
    # Kegagalan sudah dicatat di status dokumen dan log.
    with SessionLocal() as db, suppress(Exception):
        ingest_static_markdown(db, db.get(UploadedFile, upload_id), konten, category=kategori)


@router.post("", response_model=KnowledgeResponse, status_code=status.HTTP_201_CREATED)
def add_knowledge(
    payload: KnowledgeInput,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> UploadedFile:
    judul, konten = payload.judul.strip(), payload.konten.strip()
    if not judul or not konten:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Judul dan konten tidak boleh kosong")

    dokumen = UploadedFile(
        original_filename=f"{judul}.md",
        stored_path="",
        file_type="knowledge",
        file_size_bytes=len(konten.encode("utf-8")),
        uploaded_by_id=current_user.id,
    )
    db.add(dokumen)
    db.commit()
    background_tasks.add_task(_pelajari, dokumen.id, konten, payload.kategori)
    return dokumen


@router.get("", response_model=list[KnowledgeResponse])
def list_knowledge(db: Session = Depends(get_db)) -> list[KnowledgeResponse]:
    jumlah_potongan = dict(
        db.query(DocumentChunk.source_file_id, func.count()).group_by(DocumentChunk.source_file_id).all()
    )
    daftar = (
        db.query(UploadedFile)
        .filter(UploadedFile.file_type == "knowledge")
        .order_by(UploadedFile.created_at.desc())
        .all()
    )
    return [
        KnowledgeResponse.model_validate(dokumen).model_copy(update={"chunk_count": jumlah_potongan.get(dokumen.id, 0)})
        for dokumen in daftar
    ]


@router.delete("/{upload_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_knowledge(upload_id: str, db: Session = Depends(get_db)) -> None:
    dokumen = (
        db.query(UploadedFile)
        .filter(UploadedFile.id == upload_id, UploadedFile.file_type == "knowledge")
        .first()
    )
    if dokumen is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge tidak ditemukan")
    unggahan.hapus(db, dokumen)

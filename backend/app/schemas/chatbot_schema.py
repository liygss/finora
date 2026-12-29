"""Schema untuk endpoint chatbot (RAG)."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.database.models import ChatRole
from app.schemas.report_schema import PPhFinalUMKMRequest
from app.schemas.transaction_schema import JurnalDetailInput


class ChatRequest(BaseModel):
    session_id: str | None = None  # None = mulai sesi baru
    message: str
    page: str | None = None  # label halaman aktif user (untuk jawaban kontekstual)
    upload_id: str | None = None  # ID file upload untuk analisis mendalam
    data_pajak: PPhFinalUMKMRequest | None = None


class RetrievedSource(BaseModel):
    chunk_id: str
    content_snippet: str
    score: float
    source_filename: str | None = None


class ChatResponse(BaseModel):
    session_id: str
    answer: str
    sources: list[RetrievedSource] = []
    has_financial_data: bool = False  # True jika jawaban menggunakan data keuangan user
    corrected_message: str | None = None
    data_pajak: PPhFinalUMKMRequest | None = None  # terisi selama hitungan pajak masih menunggu data


class TaxConsultRequest(PPhFinalUMKMRequest):
    session_id: str | None = None
    include_ppn: bool = False
    nilai_transaksi: float | None = None
    sudah_termasuk_ppn: bool = False
    barang_mewah: bool = False
    pertanyaan: str | None = None
    page: str | None = "Kalkulator Pajak"


class TaxConsultResponse(BaseModel):
    session_id: str
    answer: str
    pph: dict
    ppn: dict | None = None
    sources: list[RetrievedSource] = []
    corrected_message: str | None = None


class TaxChatRequest(BaseModel):
    session_id: str | None = None
    message: str
    page: str | None = "Kalkulator Pajak"
    data_pajak: PPhFinalUMKMRequest | None = None


class TaxChatResponse(BaseModel):
    session_id: str
    answer: str
    calculation: dict | None = None
    sources: list[RetrievedSource] = []
    corrected_message: str | None = None
    data_pajak: PPhFinalUMKMRequest | None = None


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role: ChatRole
    content: str
    created_at: datetime


class ParseTransactionRequest(BaseModel):
    message: str


class ParsedJournalLine(BaseModel):
    kode_akun: str
    nama_akun: str
    debit: float = 0
    kredit: float = 0
    keterangan: str | None = None


class DatasetItem(BaseModel):
    deskripsi: str
    tanggal: str
    detail: list[ParsedJournalLine]


class ParseTransactionResponse(DatasetItem):
    raw_response: str | None = None


class ParseDatasetRequest(BaseModel):
    message: str  # bisa multi-baris, satu transaksi per baris


class ParseDatasetResponse(BaseModel):
    items: list[DatasetItem]
    raw_response: str | None = None


class CreateJournalRequest(BaseModel):
    deskripsi: str
    tanggal: date
    detail: list[JurnalDetailInput]


class CreateDatasetRequest(BaseModel):
    items: list[CreateJournalRequest]


class JournalCreated(BaseModel):
    jurnal_id: str
    no_bukti: str


class CreateDatasetResponse(BaseModel):
    status: str
    total: int
    journals: list[JournalCreated]


class UploadResultResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    original_filename: str
    file_type: str
    file_size_bytes: int
    status: str
    error_message: str | None = None
    journal_count: int = 0
    chunk_count: int = 0
    journal_total_debit: float = 0
    journal_total_kredit: float = 0
    transactions: list[dict] = []  # daftar transaksi ringkas
    account_breakdown: list[dict] = []  # breakdown per akun


class FollowUpSuggestion(BaseModel):
    text: str
    icon: str | None = None  # nama icon lucide


class UpdateTransactionRequest(BaseModel):
    current_transaction: dict  # {deskripsi, tanggal, detail: [{kode_akun, nama_akun, debit, kredit, keterangan}]}
    update_command: str        # perintah perubahan dari user, misal "ubah nominal jadi 75000"

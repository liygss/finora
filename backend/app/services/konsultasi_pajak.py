"""Membaca angka pajak dari kalimat pengguna, menghitungnya, dan menyusun jawabannya."""

import json
import re
from dataclasses import dataclass
from datetime import date

from app.accounting import tax_engine
from app.accounting.format import baca_nominal, format_rupiah
from app.accounting.tax_engine import BISA, TIDAK_BISA, HasilPPhFinalUMKM, HasilPPN, ProfilPajak
from app.llm.ollama_service import chat_completion
from app.schemas.report_schema import PPhFinalUMKMRequest
from app.services.ingestion.kolom_transaksi import NilaiTidakTerbaca, baca_tanggal

PROMPT_EKSTRAKSI = """\
Kamu adalah ekstraktor data untuk kalkulator pajak UMKM Indonesia.
Baca pesan user lalu kembalikan HANYA JSON valid tanpa markdown atau teks lain.

Format JSON:
{
  "butuh_hitung": true,
  "jenis_wajib_pajak": "orang_pribadi",
  "jenis_penghasilan": "usaha",
  "tanggal_terdaftar": null,
  "omzet_tahun_lalu": 900000000,
  "omzet_bulan_ini": 25000000,
  "omzet_kumulatif_sebelum_bulan_ini": null,
  "pernah_keluar_skema": false,
  "include_ppn": false,
  "nilai_transaksi": null,
  "sudah_termasuk_ppn": false,
  "barang_mewah": false
}

Aturan:
- butuh_hitung=true hanya jika user meminta hitung pajak/PPH/PPN atau menyebut omzet/nilai transaksi yang jelas.
- jenis_wajib_pajak = orang_pribadi, pt_perorangan, koperasi, cv, firma, pt, atau bumdes; null jika tidak disebut.
- jenis_penghasilan = jasa_keahlian untuk pekerjaan bebas (dokter, konsultan, notaris, agen asuransi, kreator konten); final_lain untuk sewa tanah/bangunan dan jasa konstruksi; selain itu usaha.
- tanggal_terdaftar = tanggal usaha terdaftar atau didirikan (YYYY-MM-DD); null jika tidak disebut.
- omzet_tahun_lalu = omzet setahun penuh tahun sebelumnya; null jika tidak disebut.
- omzet_bulan_ini = omzet bulan ini dalam rupiah; null jika tidak disebut.
- omzet_kumulatif_sebelum_bulan_ini = omzet sejak Januari sebelum bulan ini; null jika tidak disebut.
- pernah_keluar_skema=true jika user pernah memilih tarif umum.
- include_ppn=true jika user ingin menghitung PPN dari nilai transaksi.
- nilai_transaksi = nilai transaksi untuk PPN; null jika tidak ada.
- sudah_termasuk_ppn=true jika user menyebut harga sudah termasuk PPN.
- barang_mewah=true jika user menyebut barang mewah/PPnBM.
- Konversi: ribu=1.000, juta=1.000.000, miliar=1.000.000.000.
- Jika informasi tidak ada, gunakan null/false. Jangan mengarang angka.
"""


TANDA_PENOLAKAN = (
    "tidak bisa membantu",
    "tidak dapat membantu",
    "tidak bisa menjawab",
    "di luar topik",
    "maaf, saya hanya bisa",
)
POLA_NOMINAL = re.compile(r"(?:rp\.?\s*)?\d[\d.,]*\s*(?:(juta|jt|miliar|milyar|ribu|rb)\b)?", re.IGNORECASE)

POLA_WAJIB_PAJAK = {
    "pt_perorangan": r"\b(?:pt|perseroan) perorangan\b",
    "koperasi": r"\bkoperasi\b",
    "bumdes": r"\bbumdes(?:ma)?\b",
    "cv": r"\bcv\b",
    "firma": r"\bfirma\b",
    "pt": r"\b(?:pt|perseroan)\b",
    "orang_pribadi": r"\b(?:pribadi|perorangan)\b",
}
POLA_PENGHASILAN = {
    "jasa_keahlian": (
        r"\b(?:pekerjaan bebas|jasa keahlian|dokter|notaris|pengacara|akuntan|arsitek|konsultan|aktuaris|"
        r"agen asuransi|influencer|selebgram|youtuber|(?:konten kreator|kreator konten))\b"
    ),
    "final_lain": r"\b(?:menyewakan|omzet sewa|penghasilan sewa|hasil sewa|jasa konstruksi|kontraktor)\b",
}
# Urutan penting: "tahun sebelumnya" dan "sebelum bulan ini" memuat penanda di bawahnya.
PENANDA_WAKTU = {
    "omzet_tahun_lalu": r"tahun (?:lalu|kemarin|sebelumnya)",
    "omzet_kumulatif_sebelum_bulan_ini": r"kumulatif(?: sebelumnya)?|sebelum bulan ini|sebelumnya|sejak januari",
    "omzet_bulan_ini": r"bulan ini",
}
PENANDA_JENIS = {
    "nilai_transaksi": r"transaksi|harga|dpp|penyerahan",
    "omzet": r"omzet|peredaran|penjualan|penghasilan|pendapatan",
}
POLA_WAKTU_SESUDAH = re.compile(r"\s*(?:di |pada |untuk |selama )?((?:tahun|bulan) \w+)")
POLA_USAHA_BARU = r"\bbaru (?:mulai|buka|berdiri)\b|\btahun lalu (?:belum|tidak|nol)\b"
POLA_KELUAR_SKEMA = r"(?<!belum )(?<!tidak )\bpernah (?:pakai|memakai|memilih|pindah ke) tarif (?:umum|biasa|normal)\b"
POLA_TERDAFTAR = re.compile(
    r"\b(?:terdaftar|berdiri|didirikan)\D{0,30}?((?:\d{1,2}[\s/-]+)?(?:[a-z]+\s+|\d{1,2}[/-])?((?:19|20)\d\d))\b"
    r"(?!\s*(?:juta|jt|miliar|milyar|ribu|rb))"
)
POLA_PERTANYAAN = r"\b(?:apa|apakah|bagaimana|gimana|kenapa|mengapa|cara|jelaskan|siapa|kapan)\b"

CONTOH_JAWABAN = {
    "jenis wajib pajak": "orang pribadi",
    "tanggal terdaftar": "terdaftar 12 Mei 2023",
    "omzet usaha tahun lalu": "omzet tahun lalu 900 juta",
}


@dataclass
class HasilKonsultasi:
    isian: PPhFinalUMKMRequest | None = None
    pph: HasilPPhFinalUMKM | None = None
    ppn: HasilPPN | None = None

    @property
    def ada(self) -> bool:
        return self.pph is not None or self.ppn is not None

    @property
    def data_pajak(self) -> PPhFinalUMKMRequest | None:
        """Isian yang perlu dikirim lagi bersama jawaban pengguna, karena masih ada data yang kurang."""
        return self.isian if self.pph and self.pph.data_kurang else None


def _baca_bool(nilai, default: bool = False) -> bool:
    if isinstance(nilai, str):
        return nilai.strip().lower() in {"true", "1", "ya", "yes", "y"}
    return default if nilai is None else bool(nilai)


def ekstrak_parameter(pesan: str) -> dict | None:
    raw = chat_completion(
        [
            {"role": "system", "content": PROMPT_EKSTRAKSI},
            {"role": "user", "content": pesan},
        ],
        temperature=0.0,
    )
    match = re.search(r"\{[^{}]*\}", raw, re.S)
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def minta_hitungan(params: dict | None) -> bool:
    return bool(params) and _baca_bool(params.get("butuh_hitung"))


def hitung_pph(isian: PPhFinalUMKMRequest) -> HasilPPhFinalUMKM:
    profil = isian.model_dump(exclude={"omzet_bulan_ini", "omzet_kumulatif_sebelum_bulan_ini"})
    return tax_engine.hitung_pph_final_umkm(
        isian.omzet_bulan_ini, isian.omzet_kumulatif_sebelum_bulan_ini, ProfilPajak(**profil)
    )


def hitung_ppn(nilai: float, sudah_termasuk_ppn: bool, barang_mewah: bool) -> HasilPPN:
    hitung = tax_engine.hitung_ppn_dari_harga_termasuk_pajak if sudah_termasuk_ppn else tax_engine.hitung_ppn
    return hitung(nilai, barang_mewah)


def _tanggal_atau_none(teks) -> date | None:
    try:
        return baca_tanggal(teks)
    except NilaiTidakTerbaca:
        return None


def _susun_isian(params: dict) -> PPhFinalUMKMRequest | None:
    """Keluaran LLM bisa berisi apa saja, jadi hanya nilai yang dikenal yang dipakai."""
    omzet = baca_nominal(params.get("omzet_bulan_ini"))
    if omzet is None:
        return None
    jenis = params.get("jenis_wajib_pajak")
    penghasilan = params.get("jenis_penghasilan")
    return PPhFinalUMKMRequest(
        omzet_bulan_ini=omzet,
        omzet_kumulatif_sebelum_bulan_ini=baca_nominal(params.get("omzet_kumulatif_sebelum_bulan_ini")) or 0,
        jenis_wajib_pajak=jenis if jenis in tax_engine.LABEL_WAJIB_PAJAK else None,
        jenis_penghasilan=penghasilan if penghasilan in tax_engine.LABEL_PENGHASILAN else "usaha",
        tanggal_terdaftar=_tanggal_atau_none(params.get("tanggal_terdaftar")),
        omzet_tahun_lalu=baca_nominal(params.get("omzet_tahun_lalu")),
        pernah_keluar_skema=_baca_bool(params.get("pernah_keluar_skema")),
    )


def hitung_dari_parameter(params: dict | None) -> HasilKonsultasi:
    if not minta_hitungan(params):
        return HasilKonsultasi()

    isian = _susun_isian(params)
    nilai = baca_nominal(params.get("nilai_transaksi")) if _baca_bool(params.get("include_ppn")) else None
    ppn = None
    if nilai is not None:
        ppn = hitung_ppn(nilai, _baca_bool(params.get("sudah_termasuk_ppn")), _baca_bool(params.get("barang_mewah")))
    return HasilKonsultasi(isian, hitung_pph(isian) if isian else None, ppn)


def _baris_pph(isian: PPhFinalUMKMRequest, pph: HasilPPhFinalUMKM) -> list[str]:
    baris = [f"Omzet bulan ini: {format_rupiah(pph.omzet_bulan_ini)}"]
    if pph.kelayakan == BISA:
        baris += [
            f"Omzet bulan-bulan sebelumnya: {format_rupiah(isian.omzet_kumulatif_sebelum_bulan_ini)}",
            f"Omzet kena pajak: {format_rupiah(pph.omzet_kena_pajak)}",
            f"PPh Final UMKM: {format_rupiah(pph.pph_final_terutang)}",
        ]
    elif pph.kelayakan == TIDAK_BISA:
        baris.append("PPh Final UMKM: tarif 0,5% tidak bisa dipakai, pajaknya dihitung dengan ketentuan lain")
    else:
        baris.append("PPh Final UMKM: belum bisa dihitung")
    baris.append(f"Catatan: {pph.catatan}")
    if pph.dasar_hukum:
        baris.append(f"Dasar: {pph.dasar_hukum}")
    if pph.kelayakan != BISA:
        return baris

    anggapan = [
        tax_engine.LABEL_WAJIB_PAJAK[isian.jenis_wajib_pajak],
        f"tahun pajak {isian.tahun_pajak}",
        f"omzet tahun lalu {format_rupiah(isian.omzet_tahun_lalu)}",
        f"penghasilan dari {tax_engine.LABEL_PENGHASILAN[isian.jenis_penghasilan]}",
        "belum pernah pindah ke tarif umum",
        "tidak ada omzet lain yang harus digabung" if not isian.omzet_lain_tahun_lalu
        else f"omzet lain tahun lalu {format_rupiah(isian.omzet_lain_tahun_lalu)}",
    ]
    return [*baris, f"Dihitung dengan anggapan: {', '.join(anggapan)}"]


def _baris_ppn(ppn: HasilPPN) -> list[str]:
    return [
        f"DPP: {format_rupiah(ppn.dasar_pengenaan_pajak)}",
        f"Tarif PPN: {ppn.tarif_digunakan * 100:.0f}%",
        f"PPN: {format_rupiah(ppn.ppn)}",
        f"Harga termasuk PPN: {format_rupiah(ppn.harga_termasuk_ppn)}",
        f"Catatan: {ppn.catatan}",
    ]


def susun_konteks(hasil: HasilKonsultasi) -> str:
    baris = _baris_pph(hasil.isian, hasil.pph) if hasil.pph else []
    if hasil.ppn:
        baris += ["", "Perhitungan PPN:", *_baris_ppn(hasil.ppn)]
    return "\n".join(baris)


def _baca_nominal_berpenanda(teks: str) -> dict[str, float]:
    """Menamai tiap nominal menurut kata terdekat sebelumnya, atau tepat sesudahnya ("60 juta bulan ini")."""
    hasil: dict[str, float] = {}
    akhir_sebelumnya = 0
    for temuan in POLA_NOMINAL.finditer(teks):
        angka = temuan.group(0)
        if "rp" not in angka and not temuan.group(1) and len(re.sub(r"\D", "", angka)) < 5:
            continue
        nominal = baca_nominal(angka)
        if not nominal:
            continue
        sebelum = teks[akhir_sebelumnya:temuan.start()]
        akhir_sebelumnya = temuan.end()
        penanda = _penanda_terdekat(PENANDA_WAKTU, sebelum)
        if not penanda and (sesudah := POLA_WAKTU_SESUDAH.match(teks, temuan.end())):
            penanda = _penanda_terdekat(PENANDA_WAKTU, sesudah.group(1))
            akhir_sebelumnya = sesudah.end() if penanda else akhir_sebelumnya
        hasil.setdefault(penanda or _penanda_terdekat(PENANDA_JENIS, sebelum) or "tanpa_penanda", nominal)
    return hasil


def _penanda_terdekat(pola: dict[str, str], teks: str) -> str | None:
    posisi = {nama: max((t.end() for t in re.finditer(isi, teks)), default=0) for nama, isi in pola.items()}
    nama = max(posisi, key=posisi.get)
    return nama if posisi[nama] else None


def _cocok_pertama(pola: dict[str, str], teks: str) -> str | None:
    return next((nama for nama, isi in pola.items() if re.search(isi, teks)), None)


def _baca_tanggal_terdaftar(teks: str) -> date | None:
    temuan = POLA_TERDAFTAR.search(teks)
    if not temuan:
        return None
    tahun = int(temuan.group(2))
    if tahun != tax_engine.TANGGAL_BERLAKU_PP_20.year:
        return date(tahun, 1, 1)
    # Di 2026 aturannya berganti di tengah tahun, jadi tahun saja tidak cukup.
    return _tanggal_atau_none(temuan.group(1))


def _baca_profil(teks: str) -> dict:
    profil = {
        "jenis_wajib_pajak": _cocok_pertama(POLA_WAJIB_PAJAK, teks),
        "jenis_penghasilan": _cocok_pertama(POLA_PENGHASILAN, teks),
        "tanggal_terdaftar": _baca_tanggal_terdaftar(teks),
        "omzet_tahun_lalu": 0.0 if re.search(POLA_USAHA_BARU, teks) else None,
        "pernah_keluar_skema": bool(re.search(POLA_KELUAR_SKEMA, teks)) or None,
    }
    return {nama: nilai for nama, nilai in profil.items() if nilai is not None}


def ekstrak_parameter_lokal(message: str) -> dict | None:
    """Ekstraksi sederhana sebagai fallback kalau LLM tidak tersedia."""
    lower = message.lower()
    if not re.search(
        r"\b(pph|ppn|pajak|umkm|omzet|peredaran|penjualan|penghasilan|transaksi)\b",
        lower,
    ):
        return None

    nominal = _baca_nominal_berpenanda(lower)
    omzet = nominal.get("omzet_bulan_ini", nominal.get("omzet"))
    nilai_transaksi = nominal.get("nilai_transaksi")
    include_ppn = bool(re.search(r"\b(ppn|ppnbm)\b", lower))
    if include_ppn and nilai_transaksi is None:
        nilai_transaksi = omzet
        if not re.search(r"\b(pph|umkm|omzet)\b", lower):
            omzet = None

    if omzet is None and nilai_transaksi is None:
        return {"butuh_hitung": False}

    return {
        **_baca_profil(lower),
        **nominal,
        "butuh_hitung": True,
        "omzet_bulan_ini": omzet,
        "include_ppn": include_ppn,
        "nilai_transaksi": nilai_transaksi,
        "sudah_termasuk_ppn": bool(
            re.search(r"(sudah|termasuk)\s+ppn|harga\s+termasuk", lower)
        ),
        "barang_mewah": bool(re.search(r"barang\s+mewah|ppnbm", lower)),
    }


def lanjutkan_isian(sebelumnya: PPhFinalUMKMRequest, pesan: str) -> PPhFinalUMKMRequest | None:
    """Jawaban susulan seperti "CV, terdaftar 2023" baru berarti kalau digabung dengan isian sebelumnya."""
    teks = pesan.lower()
    if re.search(POLA_PERTANYAAN, teks):
        return None

    baru = _baca_profil(teks)
    nominal = _baca_nominal_berpenanda(teks)
    baru |= {nama: nilai for nama, nilai in nominal.items() if nama in PENANDA_WAKTU}
    omzet = nominal.get("omzet", nominal.get("tanpa_penanda"))
    if omzet is not None and sebelumnya.omzet_tahun_lalu is None:
        baru.setdefault("omzet_tahun_lalu", omzet)
    jenis = baru.get("jenis_wajib_pajak", sebelumnya.jenis_wajib_pajak)
    if jenis in tax_engine.LAMA_TAHUN_PAJAK and not sebelumnya.tanggal_terdaftar and "tanggal_terdaftar" not in baru:
        baru["tanggal_terdaftar"] = _baca_tanggal_terdaftar(f"terdaftar {teks}")
    if not any(nilai is not None for nilai in baru.values()):
        return None
    return sebelumnya.model_copy(update=baru)


def lanjutkan_hitungan(sebelumnya: PPhFinalUMKMRequest, pesan: str) -> HasilKonsultasi:
    isian = lanjutkan_isian(sebelumnya, pesan)
    return HasilKonsultasi(isian, hitung_pph(isian)) if isian else HasilKonsultasi()


def gabungkan_parameter(params: dict | None, local_params: dict | None) -> dict | None:
    if not local_params:
        return params
    if not params:
        return local_params
    if minta_hitungan(local_params) and not minta_hitungan(params):
        return local_params
    return params | {k: v for k, v in local_params.items() if params.get(k) is None and v is not None}


def susun_perhitungan(hasil: HasilKonsultasi) -> dict:
    return {
        "pph": hasil.pph.__dict__ if hasil.pph else None,
        "ppn": hasil.ppn.__dict__ if hasil.ppn else None,
    }


def susun_jawaban(hasil: HasilKonsultasi) -> str:
    pph, ppn = hasil.pph, hasil.ppn
    if pph and pph.data_kurang and not ppn:
        contoh = ", ".join(CONTOH_JAWABAN[data] for data in pph.data_kurang)
        return (
            f"PPh Final 0,5% belum bisa saya hitung. {pph.catatan}\n\n"
            f"Balas saja dengan data itu, misalnya: \"{contoh}\"."
        )
    lines = ["Berikut hasil perhitungan pajak Anda:"]
    if pph:
        lines += [f"- {baris}" for baris in _baris_pph(hasil.isian, pph)]
    if ppn:
        lines += [f"- {baris}" for baris in _baris_ppn(ppn)]
    lines.append("")
    lines.append(
        "Hasil ini dihitung otomatis oleh kalkulator pajak. Tarif/aturan dapat "
        "berubah, jadi verifikasi ke pajak.go.id atau konsultan pajak untuk "
        "keputusan resmi."
    )
    return "\n".join(lines)


def adalah_penolakan(jawaban: str) -> bool:
    jawaban = jawaban.lower()
    return any(tanda in jawaban for tanda in TANDA_PENOLAKAN)

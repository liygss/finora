"""Membaca angka pajak dari kalimat pengguna, menghitungnya, dan menyusun jawabannya."""

import json
import re

from app.accounting import tax_engine
from app.accounting.format import baca_nominal, format_rupiah
from app.accounting.tax_engine import HasilPPhFinalUMKM, HasilPPN
from app.llm.ollama_service import chat_completion

PROMPT_EKSTRAKSI = """\
Kamu adalah ekstraktor data untuk kalkulator pajak UMKM Indonesia.
Baca pesan user lalu kembalikan HANYA JSON valid tanpa markdown atau teks lain.

Format JSON:
{
  "butuh_hitung": true,
  "wp_orang_pribadi": true,
  "omzet_bulan_ini": 25000000,
  "omzet_kumulatif_sebelum_bulan_ini": 0,
  "include_ppn": false,
  "nilai_transaksi": null,
  "sudah_termasuk_ppn": false,
  "barang_mewah": false
}

Aturan:
- butuh_hitung=true hanya jika user meminta hitung pajak/PPH/PPN atau menyebut omzet/nilai transaksi yang jelas.
- omzet_bulan_ini = omzet bulan ini dalam rupiah; null jika tidak disebut.
- omzet_kumulatif_sebelum_bulan_ini = omzet kumulatif sebelum bulan ini; null jika tidak disebut.
- wp_orang_pribadi=false jika user menyebut badan/PT/CV; selain itu true.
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
POLA_NOMINAL = re.compile(
    r"(?:rp\.?\s*)?(\d[\d.,]*)\s*(juta|jt|miliar|milyar|ribu|rb)?",
    re.IGNORECASE,
)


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


def adalah_orang_pribadi(params: dict) -> bool:
    return _baca_bool(params.get("wp_orang_pribadi"), default=True)


def omzet_sebelumnya(params: dict) -> float:
    return baca_nominal(params.get("omzet_kumulatif_sebelum_bulan_ini")) or 0.0


def hitung_ppn(nilai: float, sudah_termasuk_ppn: bool, barang_mewah: bool) -> HasilPPN:
    hitung = tax_engine.hitung_ppn_dari_harga_termasuk_pajak if sudah_termasuk_ppn else tax_engine.hitung_ppn
    return hitung(nilai, barang_mewah)


def hitung_dari_parameter(params: dict | None) -> tuple[HasilPPhFinalUMKM | None, HasilPPN | None]:
    if not minta_hitungan(params):
        return None, None

    omzet = baca_nominal(params.get("omzet_bulan_ini"))
    pph = None
    if omzet is not None:
        pph = tax_engine.hitung_pph_final_umkm(
            omzet_bulan_ini=omzet,
            omzet_kumulatif_sebelum_bulan_ini=omzet_sebelumnya(params),
            wp_orang_pribadi=adalah_orang_pribadi(params),
        )

    nilai = baca_nominal(params.get("nilai_transaksi")) if _baca_bool(params.get("include_ppn")) else None
    if nilai is None:
        return pph, None
    return pph, hitung_ppn(nilai, _baca_bool(params.get("sudah_termasuk_ppn")), _baca_bool(params.get("barang_mewah")))


def susun_konteks(
    pph: HasilPPhFinalUMKM | None, ppn: HasilPPN | None, wp_orang_pribadi: bool, kumulatif: float
) -> str:
    lines: list[str] = []
    if pph:
        lines.extend([
            "Jenis wajib pajak: " + ("Orang Pribadi" if wp_orang_pribadi else "Badan"),
            f"Omzet bulan ini: {format_rupiah(pph.omzet_bulan_ini)}",
            f"Omzet kumulatif sebelum bulan ini: {format_rupiah(kumulatif)}",
            f"Omzet kumulatif tahun berjalan: {format_rupiah(pph.omzet_kumulatif_tahun_berjalan)}",
            f"Omzet kena pajak: {format_rupiah(pph.omzet_kena_pajak)}",
            f"PPh Final UMKM terutang: {format_rupiah(pph.pph_final_terutang)}",
            f"Catatan PPh: {pph.catatan}",
        ])
    if ppn:
        if lines:
            lines.append("")
        lines.extend([
            "Perhitungan PPN:",
            f"DPP: {format_rupiah(ppn.dasar_pengenaan_pajak)}",
            f"Tarif: {ppn.tarif_digunakan * 100:.0f}%",
            f"PPN: {format_rupiah(ppn.ppn)}",
            f"Harga termasuk PPN: {format_rupiah(ppn.harga_termasuk_ppn)}",
            f"Catatan PPN: {ppn.catatan}",
        ])
    return "\n".join(lines)


def _nominal_dekat(text: str, keywords: tuple[str, ...]) -> float | None:
    """Ambil nominal pertama setelah salah satu keyword (fallback tanpa LLM)."""
    lower = text.lower()
    for keyword in keywords:
        start = lower.find(keyword)
        if start == -1:
            continue
        snippet = lower[start:start + 100]
        for match in POLA_NOMINAL.finditer(snippet):
            raw = match.group(0).strip()
            has_currency = "rp" in raw
            has_unit = match.group(2) is not None
            digits = re.sub(r"\D", "", raw)
            if not has_currency and not has_unit and len(digits) < 5:
                continue
            amount = baca_nominal(raw)
            if amount is not None and amount > 0:
                return amount
    return None


def ekstrak_parameter_lokal(message: str) -> dict | None:
    """Ekstraksi sederhana sebagai fallback kalau LLM tidak tersedia."""
    lower = message.lower()
    if not re.search(
        r"\b(pph|ppn|pajak|umkm|omzet|peredaran|penjualan|penghasilan|transaksi)\b",
        lower,
    ):
        return None

    omzet = _nominal_dekat(
        message,
        ("omzet", "peredaran", "penjualan", "penghasilan"),
    )
    kumulatif = _nominal_dekat(
        message,
        ("kumulatif", "sebelum bulan ini"),
    )
    nilai_transaksi = _nominal_dekat(
        message,
        ("nilai transaksi", "transaksi", "harga", "dpp", "penyerahan"),
    )

    include_ppn = bool(re.search(r"\b(ppn|ppnbm)\b", lower))
    if include_ppn and nilai_transaksi is None:
        nilai_transaksi = omzet

    if omzet is None and nilai_transaksi is None:
        return {"butuh_hitung": False}

    return {
        "butuh_hitung": True,
        "wp_orang_pribadi": not bool(
            re.search(r"\b(pt|cv|badan|perseroan|firma)\b", lower)
        ),
        "omzet_bulan_ini": omzet,
        "omzet_kumulatif_sebelum_bulan_ini": kumulatif,
        "include_ppn": include_ppn,
        "nilai_transaksi": nilai_transaksi,
        "sudah_termasuk_ppn": bool(
            re.search(r"(sudah|termasuk)\s+ppn|harga\s+termasuk", lower)
        ),
        "barang_mewah": bool(re.search(r"barang\s+mewah|ppnbm", lower)),
    }


def gabungkan_parameter(params: dict | None, local_params: dict | None) -> dict | None:
    if not local_params:
        return params
    if not params:
        return local_params
    if minta_hitungan(local_params) and not minta_hitungan(params):
        return local_params
    for key in (
        "omzet_bulan_ini",
        "omzet_kumulatif_sebelum_bulan_ini",
        "nilai_transaksi",
    ):
        if params.get(key) is None and local_params.get(key) is not None:
            params[key] = local_params[key]
    return params


def susun_perhitungan(pph: HasilPPhFinalUMKM | None, ppn: HasilPPN | None) -> dict | None:
    if not (pph or ppn):
        return None
    return {
        "pph": pph.__dict__ if pph else None,
        "ppn": ppn.__dict__ if ppn else None,
    }


def susun_jawaban(pph: HasilPPhFinalUMKM | None, ppn: HasilPPN | None) -> str:
    lines = ["Berikut hasil perhitungan pajak Anda:"]
    if pph:
        lines.extend([
            f"- Omzet bulan ini: {format_rupiah(pph.omzet_bulan_ini)}",
            f"- Omzet kena pajak: {format_rupiah(pph.omzet_kena_pajak)}",
            f"- PPh Final UMKM: {format_rupiah(pph.pph_final_terutang)}",
            f"- Catatan: {pph.catatan}",
        ])
    if ppn:
        lines.extend([
            f"- DPP: {format_rupiah(ppn.dasar_pengenaan_pajak)}",
            f"- Tarif PPN: {ppn.tarif_digunakan * 100:.0f}%",
            f"- PPN: {format_rupiah(ppn.ppn)}",
            f"- Harga termasuk PPN: {format_rupiah(ppn.harga_termasuk_ppn)}",
            f"- Catatan: {ppn.catatan}",
        ])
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

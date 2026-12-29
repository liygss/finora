"""
Tax engine untuk kebutuhan UMKM: PPh Final UMKM dan PPN.

PENTING: modul ini adalah alat bantu hitung berdasarkan aturan umum yang
berlaku (per pengecekan terakhir, Desember 2026). Aturan pajak bisa berubah
sewaktu-waktu lewat PMK/Peraturan Dirjen baru. Selalu validasi ke
konsultan pajak atau situs resmi DJP (pajak.go.id) sebelum dipakai untuk
pelaporan resmi; jangan jadikan hasil fungsi ini sebagai satu-satunya
dasar pelaporan SPT.

Referensi utama:
- UU No. 7/2021 (UU HPP), terutama Pasal 7 ayat (2a) UU PPh
- PP No. 55/2022 sebagaimana diubah PP No. 20/2026 (PPh Final 0,5%)
- PMK No. 164/2023 tentang tata cara PPh Final 0,5%
- PMK No. 131/2024 tentang tarif PPN 12% khusus barang mewah (PPnBM)
"""

from dataclasses import dataclass, field
from datetime import date

TARIF_PPH_FINAL_UMKM = 0.005
BATAS_OMZET_BEBAS_PAJAK = 500_000_000
BATAS_OMZET_PPH_FINAL = 4_800_000_000

TAHUN_PAJAK_PERTAMA = 2025
TANGGAL_BERLAKU_PP_20 = date(2026, 4, 22)
TAHUN_AKHIR_PERALIHAN = 2026
TAHUN_AKHIR_KOPERASI_LAMA = 2029

BISA = "bisa"
TIDAK_BISA = "tidak_bisa"
BELUM_PASTI = "belum_pasti"

LABEL_WAJIB_PAJAK = {
    "orang_pribadi": "orang pribadi",
    "pt_perorangan": "PT perorangan",
    "koperasi": "koperasi",
    "cv": "CV",
    "firma": "firma",
    "pt": "PT",
    "bumdes": "BUMDes",
}
LABEL_PENGHASILAN = {
    "usaha": "usaha",
    "jasa_keahlian": "jasa keahlian atau pekerjaan bebas",
    "final_lain": "penghasilan dengan PPh final tersendiri",
}

# PP 55/2022 Pasal 59, dan PP 20/2026 Pasal 57 ayat (2) huruf f untuk koperasi.
LAMA_TAHUN_PAJAK = {"koperasi": 4, "cv": 4, "firma": 4, "bumdes": 4, "pt": 3}

# Jangka waktu usaha yang sudah ada dihitung sejak skemanya berlaku: PP 23/2018, atau PP 55/2022 untuk BUMDes.
TAHUN_MULAI_SKEMA = 2018
TAHUN_MULAI_SKEMA_BUMDES = 2022


@dataclass
class ProfilPajak:
    tahun_pajak: int
    jenis_wajib_pajak: str | None = None
    jenis_penghasilan: str = "usaha"
    tanggal_terdaftar: date | None = None
    omzet_tahun_lalu: float | None = None
    omzet_lain_tahun_lalu: float = 0
    pernah_keluar_skema: bool = False


@dataclass
class Kelayakan:
    status: str
    alasan: str = ""
    dasar_hukum: str = ""
    data_kurang: list[str] = field(default_factory=list)


@dataclass
class HasilPPhFinalUMKM:
    kelayakan: str
    omzet_bulan_ini: float
    omzet_kumulatif_tahun_berjalan: float
    omzet_kena_pajak: float | None
    pph_final_terutang: float | None
    catatan: str
    dasar_hukum: str
    data_kurang: list[str]


def _data_kurang(profil: ProfilPajak) -> list[str]:
    kurang = []
    if profil.jenis_wajib_pajak is None:
        kurang.append("jenis wajib pajak")
    if profil.jenis_wajib_pajak in LAMA_TAHUN_PAJAK and profil.tanggal_terdaftar is None:
        kurang.append("tanggal terdaftar")
    if profil.omzet_tahun_lalu is None:
        kurang.append("omzet usaha tahun lalu")
    return kurang


def _kelayakan_orang_pribadi_dan_pt_perorangan(profil: ProfilPajak) -> Kelayakan:
    jasa_keahlian = profil.jenis_penghasilan == "jasa_keahlian"
    gabungan_lewat = profil.omzet_tahun_lalu + profil.omzet_lain_tahun_lalu > BATAS_OMZET_PPH_FINAL
    if not jasa_keahlian and not gabungan_lewat:
        return Kelayakan(BISA, dasar_hukum="PP 20/2026 Pasal 57 ayat (1)")
    if profil.tahun_pajak <= TAHUN_AKHIR_PERALIHAN:
        return Kelayakan(
            BISA,
            f"Untuk data ini tarif 0,5% hanya bisa dipakai sampai tahun pajak {TAHUN_AKHIR_PERALIHAN}.",
            "PP 20/2026 Pasal II angka 1 huruf f",
        )
    if jasa_keahlian:
        return Kelayakan(
            TIDAK_BISA,
            "PT perorangan yang menjual jasa keahlian pendirinya tidak bisa lagi memakai tarif 0,5% mulai 2027.",
            "PP 20/2026 Pasal 57 ayat (2) huruf b",
        )
    return Kelayakan(
        TIDAK_BISA,
        "Omzet gabungan tahun lalu lewat Rp4,8 miliar. Mulai 2027 omzet pekerjaan bebas, pasangan, "
        "dan PT perorangan milik sendiri ikut dijumlahkan.",
        "PP 20/2026 Pasal 57 ayat (2) huruf e dan Pasal 58",
    )


def _kelayakan_koperasi(profil: ProfilPajak, tahun_terakhir: int) -> Kelayakan:
    if profil.tanggal_terdaftar < TANGGAL_BERLAKU_PP_20:
        dasar = "PP 20/2026 Pasal II angka 1 huruf b"
        if tahun_terakhir >= TAHUN_PAJAK_PERTAMA - 1:
            tahun_terakhir = TAHUN_AKHIR_KOPERASI_LAMA
    else:
        dasar = "PP 20/2026 Pasal 57 ayat (2) huruf f"
        if profil.omzet_tahun_lalu + profil.omzet_lain_tahun_lalu > BATAS_OMZET_PPH_FINAL:
            return Kelayakan(TIDAK_BISA, "Omzet gabungan tahun lalu lewat Rp4,8 miliar.", "PP 20/2026 Pasal 58")
    return _kelayakan_menurut_jangka_waktu(profil, tahun_terakhir, dasar)


def _kelayakan_menurut_jangka_waktu(profil: ProfilPajak, tahun_terakhir: int, dasar_hukum: str) -> Kelayakan:
    nama = LABEL_WAJIB_PAJAK[profil.jenis_wajib_pajak]
    if profil.tahun_pajak > tahun_terakhir:
        return Kelayakan(
            TIDAK_BISA,
            f"Jangka waktu tarif 0,5% untuk {nama} ini habis di tahun pajak {tahun_terakhir}.",
            dasar_hukum,
        )
    return Kelayakan(BISA, f"Usaha ini bisa memakai tarif 0,5% sampai tahun pajak {tahun_terakhir}.", dasar_hukum)


def _kelayakan_badan(profil: ProfilPajak) -> Kelayakan:
    jenis = profil.jenis_wajib_pajak
    mulai_skema = TAHUN_MULAI_SKEMA_BUMDES if jenis == "bumdes" else TAHUN_MULAI_SKEMA
    tahun_terakhir = max(profil.tanggal_terdaftar.year, mulai_skema) + LAMA_TAHUN_PAJAK[jenis] - 1
    if jenis == "koperasi":
        return _kelayakan_koperasi(profil, tahun_terakhir)
    if profil.tanggal_terdaftar >= TANGGAL_BERLAKU_PP_20:
        return Kelayakan(
            TIDAK_BISA,
            f"Usaha berbentuk {LABEL_WAJIB_PAJAK[jenis]} yang terdaftar sejak 22 April 2026 tidak bisa memakai tarif 0,5%.",
            "PP 20/2026 Pasal 57 ayat (1)",
        )
    if jenis in ("cv", "firma") and profil.jenis_penghasilan == "jasa_keahlian":
        return Kelayakan(
            TIDAK_BISA,
            "CV dan firma yang menjual jasa keahlian pendirinya tidak bisa memakai tarif 0,5%.",
            "PP 55/2022 Pasal 57 ayat (2) huruf b",
        )
    return _kelayakan_menurut_jangka_waktu(
        profil, tahun_terakhir, "PP 55/2022 Pasal 59 dan PP 20/2026 Pasal II angka 1 huruf e"
    )


def periksa_kelayakan(profil: ProfilPajak) -> Kelayakan:
    if profil.tahun_pajak < TAHUN_PAJAK_PERTAMA:
        return Kelayakan(
            BELUM_PASTI, f"Aturan sebelum {TAHUN_PAJAK_PERTAMA} berbeda dan tidak ada di kalkulator ini."
        )
    if profil.jenis_penghasilan == "final_lain":
        return Kelayakan(
            TIDAK_BISA,
            "Penghasilan ini sudah punya PPh final dengan tarif sendiri, misalnya sewa bangunan dan jasa konstruksi.",
            "PP 20/2026 Pasal 56 ayat (3) huruf c",
        )
    if profil.jenis_penghasilan == "jasa_keahlian" and profil.jenis_wajib_pajak == "orang_pribadi":
        return Kelayakan(
            TIDAK_BISA,
            "Penghasilan dari pekerjaan bebas dihitung dengan tarif umum, bukan 0,5%.",
            "PP 20/2026 Pasal 56 ayat (3) huruf a",
        )
    if profil.pernah_keluar_skema:
        return Kelayakan(
            TIDAK_BISA,
            "Usaha yang pernah pindah ke tarif umum tidak bisa kembali memakai tarif 0,5%.",
            "PP 20/2026 Pasal 57 ayat (4)",
        )

    kurang = _data_kurang(profil)
    if kurang:
        return Kelayakan(BELUM_PASTI, f"Data yang masih kurang: {', '.join(kurang)}.", data_kurang=kurang)
    if profil.tanggal_terdaftar and profil.tanggal_terdaftar.year > profil.tahun_pajak:
        return Kelayakan(BELUM_PASTI, "Tanggal terdaftar lebih akhir daripada tahun pajak yang dihitung.")
    if profil.omzet_tahun_lalu > BATAS_OMZET_PPH_FINAL:
        return Kelayakan(
            TIDAK_BISA, "Omzet tahun lalu lewat Rp4,8 miliar.", "PP 20/2026 Pasal 57 ayat (1) dan Pasal 58"
        )
    if profil.jenis_wajib_pajak in LAMA_TAHUN_PAJAK:
        return _kelayakan_badan(profil)
    return _kelayakan_orang_pribadi_dan_pt_perorangan(profil)


def _catatan_hitungan(profil: ProfilPajak, kumulatif: float, kena_pajak: float, omzet_bulan_ini: float) -> str:
    if profil.jenis_wajib_pajak != "orang_pribadi":
        catatan = "Batas bebas Rp500 juta hanya untuk orang pribadi, jadi seluruh omzet bulan ini kena 0,5%."
    elif kumulatif <= BATAS_OMZET_BEBAS_PAJAK:
        catatan = "Omzet sejak Januari belum lewat Rp500 juta, jadi belum ada PPh."
    elif kena_pajak < omzet_bulan_ini:
        catatan = "Hanya bagian omzet di atas Rp500 juta yang kena 0,5%."
    else:
        catatan = "Omzet sejak Januari sudah lewat Rp500 juta, jadi seluruh omzet bulan ini kena 0,5%."
    if kumulatif > BATAS_OMZET_PPH_FINAL:
        catatan += (
            f" Omzet tahun ini sudah lewat Rp4,8 miliar: tarif 0,5% tetap dipakai sampai akhir {profil.tahun_pajak}, "
            f"lalu tarif umum mulai {profil.tahun_pajak + 1}."
        )
    return catatan


def hitung_pph_final_umkm(
    omzet_bulan_ini: float, omzet_kumulatif_sebelum_bulan_ini: float, profil: ProfilPajak
) -> HasilPPhFinalUMKM:
    """PPh Final 0,5% untuk satu bulan. Nilai pajaknya None kalau tarif ini tidak bisa atau belum pasti bisa dipakai."""
    for label, nilai in (
        ("Omzet bulan ini", omzet_bulan_ini),
        ("Omzet bulan-bulan sebelumnya", omzet_kumulatif_sebelum_bulan_ini),
        ("Omzet tahun lalu", profil.omzet_tahun_lalu or 0),
        ("Omzet lain tahun lalu", profil.omzet_lain_tahun_lalu),
    ):
        if nilai < 0:
            raise ValueError(f"{label} tidak boleh negatif.")

    kumulatif = omzet_kumulatif_sebelum_bulan_ini + omzet_bulan_ini
    kelayakan = periksa_kelayakan(profil)
    if kelayakan.status != BISA:
        return HasilPPhFinalUMKM(
            kelayakan=kelayakan.status,
            omzet_bulan_ini=omzet_bulan_ini,
            omzet_kumulatif_tahun_berjalan=kumulatif,
            omzet_kena_pajak=None,
            pph_final_terutang=None,
            catatan=kelayakan.alasan,
            dasar_hukum=kelayakan.dasar_hukum,
            data_kurang=kelayakan.data_kurang,
        )

    kena_pajak = omzet_bulan_ini
    dasar_hukum = kelayakan.dasar_hukum
    if profil.jenis_wajib_pajak == "orang_pribadi":
        sisa_bebas = max(0, BATAS_OMZET_BEBAS_PAJAK - omzet_kumulatif_sebelum_bulan_ini)
        kena_pajak = max(0, omzet_bulan_ini - sisa_bebas)
        dasar_hukum += "; batas bebas Rp500 juta: UU HPP, Pasal 7 ayat (2a) UU PPh"
    catatan = _catatan_hitungan(profil, kumulatif, kena_pajak, omzet_bulan_ini)
    return HasilPPhFinalUMKM(
        kelayakan=BISA,
        omzet_bulan_ini=omzet_bulan_ini,
        omzet_kumulatif_tahun_berjalan=kumulatif,
        omzet_kena_pajak=round(kena_pajak, 2),
        pph_final_terutang=round(kena_pajak * TARIF_PPH_FINAL_UMKM, 2),
        catatan=f"{catatan} {kelayakan.alasan}".strip(),
        dasar_hukum=dasar_hukum,
        data_kurang=[],
    )


# ---------------------------------------------------------------------------
# PPN (Pajak Pertambahan Nilai)
# ---------------------------------------------------------------------------
# Per pengecekan terakhir (2026): tarif PPN umum tetap 11% untuk barang/jasa
# non-mewah (memakai mekanisme DPP nilai lain 11/12 x tarif 12% sesuai PMK
# 131/2024). Tarif 12% penuh hanya berlaku untuk barang tergolong mewah
# (obyek PPnBM, mis. kendaraan mewah, kapal pesiar, rumah sangat mewah).
TARIF_PPN_UMUM = 0.11
TARIF_PPN_BARANG_MEWAH = 0.12


@dataclass
class HasilPPN:
    dasar_pengenaan_pajak: float
    tarif_digunakan: float
    ppn: float
    harga_termasuk_ppn: float
    catatan: str


def hitung_ppn(dasar_pengenaan_pajak: float, barang_mewah: bool = False) -> HasilPPN:
    """
    Menghitung PPN dari Dasar Pengenaan Pajak (DPP / harga jual sebelum pajak).
    Set `barang_mewah=True` hanya untuk barang yang termasuk obyek PPnBM
    sesuai PMK 131/2024 (kendaraan mewah, kapal pesiar, hunian sangat mewah, dll).
    """
    if dasar_pengenaan_pajak < 0:
        raise ValueError(f"Dasar pengenaan pajak tidak boleh negatif (nilai: {dasar_pengenaan_pajak})")
    tarif = TARIF_PPN_BARANG_MEWAH if barang_mewah else TARIF_PPN_UMUM
    ppn = round(dasar_pengenaan_pajak * tarif, 2)
    nama_tarif = "12% (barang mewah/PPnBM)" if barang_mewah else "11% (PPN umum, DPP nilai lain)"
    return HasilPPN(
        dasar_pengenaan_pajak=dasar_pengenaan_pajak,
        tarif_digunakan=tarif,
        ppn=ppn,
        harga_termasuk_ppn=round(dasar_pengenaan_pajak + ppn, 2),
        catatan=f"Tarif {nama_tarif}. Harga sebelum pajak × {tarif*100:.0f}% = PPN.",
    )


def hitung_ppn_dari_harga_termasuk_pajak(harga_termasuk_ppn: float, barang_mewah: bool = False) -> HasilPPN:
    """Kebalikan dari hitung_ppn(): dipakai kalau harga yang diketahui sudah termasuk PPN."""
    if harga_termasuk_ppn < 0:
        raise ValueError(f"Harga termasuk PPN tidak boleh negatif (nilai: {harga_termasuk_ppn})")
    tarif = TARIF_PPN_BARANG_MEWAH if barang_mewah else TARIF_PPN_UMUM
    dpp = round(harga_termasuk_ppn / (1 + tarif), 2)
    ppn = round(harga_termasuk_ppn - dpp, 2)
    nama_tarif = "12% (barang mewah/PPnBM)" if barang_mewah else "11% (PPN umum, DPP nilai lain)"
    return HasilPPN(
        dasar_pengenaan_pajak=dpp,
        tarif_digunakan=tarif,
        ppn=ppn,
        harga_termasuk_ppn=harga_termasuk_ppn,
        catatan=(
            f"Harga termasuk PPN dibalik menjadi DPP = {dpp:,.0f} + PPN = {ppn:,.0f} "
            f"(tarif {nama_tarif.split('(')[0].strip()})."
        ),
    )

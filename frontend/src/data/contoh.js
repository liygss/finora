export const NAMA_CONTOH = 'Toko Sari'

const BULAN = [
  ['2026-07', 41_910_000, 35_150_000],
  ['2026-08', 42_305_000, 35_400_000],
  ['2026-09', 39_870_000, 33_800_000],
  ['2026-10', 40_655_000, 34_500_000],
  ['2026-11', 41_230_000, 35_099_000],
  ['2026-12', 43_707_000, 36_465_000],
]

export const RINGKASAN_CONTOH = {
  summary: {
    tanggal_per: '2026-12-26',
    saldo_kas: 6_318_000,
    saldo_bank: 21_450_000,
    total_kas_dan_bank: 27_768_000,
    pendapatan_bulan_ini: 43_707_000,
    beban_bulan_ini: 36_465_000,
    laba_rugi_bulan_ini: 7_242_000,
    total_pendapatan_tahun_berjalan: 486_142_000,
    jumlah_transaksi_bulan_ini: 214,
  },
  monthly: BULAN.map(([bulan, pendapatan, beban]) => ({ bulan, pendapatan, beban, laba_rugi: pendapatan - beban })),
  alerts: [
    { level: 'warning', judul: 'Omzet tahun ini mendekati Rp500 juta', deskripsi: 'Tersisa Rp13.858.000 sebelum bagian omzet di atasnya mulai kena PPh Final.' },
    { level: 'info', judul: 'Utang usaha Rp4.620.000 belum dilunasi', deskripsi: 'Terbesar ke CV Sumber Beras, jatuh tempo 30 Desember.' },
  ],
  piutang_utang: { piutang_usaha: 1_875_000, utang_usaha: 4_620_000, utang_pajak: 0, utang_bank: 0, selisih: -2_745_000 },
  kategori: [
    { kode_akun: '5-1000', nama_akun: 'Harga Pokok Penjualan', nilai: 31_240_000 },
    { kode_akun: '5-2000', nama_akun: 'Beban Gaji', nilai: 2_400_000 },
    { kode_akun: '5-2100', nama_akun: 'Beban Sewa', nilai: 2_000_000 },
    { kode_akun: '5-2200', nama_akun: 'Beban Listrik, Air, dan Telepon', nilai: 640_000 },
    { kode_akun: '5-2300', nama_akun: 'Beban Perlengkapan', nilai: 185_000 },
  ],
  produk: [
    { produk: 'Belanja beras', nilai: 14_300_000, jumlah: 6 },
    { produk: 'Belanja minyak goreng', nilai: 8_120_000, jumlah: 4 },
    { produk: 'Penjualan tunai harian', nilai: 6_940_000, jumlah: 26 },
  ],
}

export const PROYEKSI_CONTOH = [
  { bulan: '2027-01', proyeksi_laba: 6_511_000, kas_akhir: 34_279_000 },
  { bulan: '2027-02', proyeksi_laba: 6_511_000, kas_akhir: 40_790_000 },
  { bulan: '2027-03', proyeksi_laba: 6_511_000, kas_akhir: 47_301_000 },
]

const KAS = { kode_akun: '1-1000', nama_akun: 'Kas' }
const PENJUALAN = { kode_akun: '4-1000', nama_akun: 'Pendapatan Penjualan' }
const jurnal = (nomor, tanggal, deskripsi, debit, kredit, nilai) => ({
  id: nomor,
  no_bukti: nomor,
  tanggal,
  deskripsi,
  detail: [{ ...debit, debit: nilai, kredit: 0 }, { ...kredit, debit: 0, kredit: nilai }],
})

export const JURNAL_CONTOH = [
  jurnal('JU-0412', '2026-12-26', 'Penjualan tunai', KAS, PENJUALAN, 142_000),
  jurnal('JU-0411', '2026-12-26', 'Belanja beras dari CV Sumber Beras', { kode_akun: '1-1300', nama_akun: 'Persediaan Barang Dagang' }, { kode_akun: '2-1000', nama_akun: 'Utang Usaha' }, 2_860_000),
  jurnal('JU-0410', '2026-12-25', 'Bayar listrik Desember', { kode_akun: '5-2200', nama_akun: 'Beban Listrik, Air, dan Telepon' }, { kode_akun: '1-1100', nama_akun: 'Bank' }, 640_000),
  jurnal('JU-0409', '2026-12-25', 'Terima pembayaran Bu Ratna', KAS, { kode_akun: '1-1200', nama_akun: 'Piutang Usaha' }, 425_000),
  jurnal('JU-0408', '2026-12-24', 'Setor kas ke bank', { kode_akun: '1-1100', nama_akun: 'Bank' }, KAS, 3_500_000),
]

export const LABA_RUGI_CONTOH = {
  pendapatan: [{ ...PENJUALAN, nilai: 43_707_000 }],
  hpp: [{ kode_akun: '5-1000', nama_akun: 'Harga Pokok Penjualan', nilai: 31_240_000 }],
  beban_operasional: [
    { kode_akun: '5-2000', nama_akun: 'Beban Gaji', nilai: 2_400_000 },
    { kode_akun: '5-2100', nama_akun: 'Beban Sewa', nilai: 2_000_000 },
    { kode_akun: '5-2200', nama_akun: 'Beban Listrik, Air, dan Telepon', nilai: 640_000 },
    { kode_akun: '5-2300', nama_akun: 'Beban Perlengkapan', nilai: 185_000 },
  ],
  total_pendapatan: 43_707_000,
  total_hpp: 31_240_000,
  laba_kotor: 12_467_000,
  total_beban_operasional: 5_225_000,
  laba_bersih: 7_242_000,
}

export const POSISI_CONTOH = {
  aset: [
    { ...KAS, nilai: 6_318_000 },
    { kode_akun: '1-1100', nama_akun: 'Bank', nilai: 21_450_000 },
    { kode_akun: '1-1200', nama_akun: 'Piutang Usaha', nilai: 1_875_000 },
    { kode_akun: '1-1300', nama_akun: 'Persediaan Barang Dagang', nilai: 18_940_000 },
    { kode_akun: '1-1400', nama_akun: 'Perlengkapan', nilai: 415_000 },
    { kode_akun: '1-2000', nama_akun: 'Peralatan', nilai: 12_000_000 },
    { kode_akun: '1-2100', nama_akun: 'Akumulasi Penyusutan Peralatan', nilai: -2_400_000 },
  ],
  liabilitas: [{ kode_akun: '2-1000', nama_akun: 'Utang Usaha', nilai: 4_620_000 }],
  modal: [
    { kode_akun: '3-1000', nama_akun: 'Modal Pemilik', nilai: 25_000_000 },
    { kode_akun: '3-2000', nama_akun: 'Prive', nilai: -48_000_000 },
  ],
  laba_rugi_berjalan: 76_978_000,
  total_aset: 58_598_000,
  total_liabilitas: 4_620_000,
  total_modal: 53_978_000,
  total_liabilitas_dan_modal: 58_598_000,
  is_balance: true,
}

export const PPH_CONTOH = {
  omzet_bulan_ini: 43_707_000,
  omzet_kumulatif_tahun_berjalan: 486_142_000,
  omzet_kena_pajak: 0,
  pph_final_terutang: 0,
}

export const TINJAUAN_CONTOH = {
  berisi_transaksi: true,
  jurnal: [
    { no_bukti: '1', tanggal: '2026-12-26', deskripsi: 'Penjualan tunai', akun_debit: '1-1000 Kas', akun_kredit: '4-1000 Pendapatan Penjualan', jumlah: 142_000 },
    { no_bukti: '2', tanggal: '2026-12-25', deskripsi: 'Bayar listrik Desember', akun_debit: '5-2200 Beban Listrik, Air, dan Telepon', akun_kredit: '1-1000 Kas', jumlah: 640_000 },
    { no_bukti: '3', tanggal: '2026-12-25', deskripsi: 'Bayar gaji Yanti', akun_debit: '5-2000 Beban Gaji', akun_kredit: '1-1000 Kas', jumlah: 1_200_000 },
  ],
  baris_dilewati: ["Baris 5: Tanggal '31/12' tidak terbaca, dilewati"],
}

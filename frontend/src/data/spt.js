export const JENIS_SPT = [
  { nilai: '1770', label: 'Punya usaha', isi: 'Pedagang, wiraswasta, atau pekerja bebas. Boleh juga punya gaji.' },
  { nilai: '1770S', label: 'Karyawan', isi: 'Penghasilan utama dari gaji, dari satu pemberi kerja atau lebih.' },
]
export const labelJenis = (nilai) => JENIS_SPT.find((j) => j.nilai === nilai)?.label ?? nilai

export const STATUS_KAWIN = [
  { nilai: 'TK', label: 'Tidak kawin' },
  { nilai: 'KK', label: 'Kawin, pajak digabung' },
  { nilai: 'HB', label: 'Hidup berpisah (putusan hakim)' },
  { nilai: 'PH', label: 'Kawin, pisah harta' },
  { nilai: 'MT', label: 'Kawin, istri lapor sendiri' },
]

export const BAGIAN_SPT = [
  { nilai: 'identitas', label: 'Identitas' },
  { nilai: 'penghasilan', label: 'Penghasilan' },
  { nilai: 'kredit', label: 'Pajak yang sudah dibayar' },
  { nilai: 'harta', label: 'Harta dan utang' },
  { nilai: 'tanggungan', label: 'Tanggungan' },
  { nilai: 'hasil', label: 'Hasil' },
]

export function barisHasil(jenis, hasil) {
  const usaha = jenis === '1770'
  const gabungan = hasil.penghasilan_neto_pasangan > 0
  return [
    ...(usaha ? [['Penghasilan bersih dari usaha', 'angka_1']] : []),
    ['Penghasilan bersih dari pekerjaan', 'angka_2'],
    ['Penghasilan bersih lain di dalam negeri', 'angka_3'],
    ['Penghasilan bersih dari luar negeri', 'angka_4'],
    ['Jumlah penghasilan bersih', 'angka_5', true],
    ['Zakat atau sumbangan keagamaan', 'angka_6'],
    ...(usaha ? [['Kompensasi kerugian', 'angka_8']] : []),
    ...(gabungan ? [['Penghasilan bersih pasangan', 'penghasilan_neto_pasangan']] : []),
    ['Penghasilan tidak kena pajak (PTKP)', 'angka_10'],
    [gabungan ? 'Penghasilan kena pajak suami dan istri' : 'Penghasilan kena pajak', 'angka_11', true],
    ...(gabungan ? [['PPh suami dan istri, tarif Pasal 17', 'pph_gabungan']] : []),
    [gabungan ? 'Bagian PPh Anda' : 'PPh terutang, tarif Pasal 17', 'angka_12'],
    ['Pengembalian PPh Pasal 24', 'pengembalian_pph_24'],
    ['Jumlah PPh terutang', 'jumlah_pph_terutang', true],
    ['Sudah dipotong pihak lain dan PPh Pasal 24', 'angka_15'],
    ['Harus dibayar sendiri', 'angka_16'],
    ['Lebih dipotong', 'pph_lebih_dipotong'],
    ['Angsuran PPh Pasal 25 yang sudah dibayar', 'angka_17'],
    ['STP PPh Pasal 25', 'stp_pph_25'],
  ]
}

export function sptKosong(jenis = '1770') {
  return {
    identitas: {
      npwp: '', nama: '', jenis_usaha: '', pekerjaan_utama: '', klu: '', no_telepon: '', no_faks: '', status_kawin: 'TK',
      npwp_pasangan: '', istri_digabung: false, neto_pasangan: 0, alamat: '', kelurahan_kecamatan: '', pembetulan_ke: 0, tahun_pajak: new Date().getFullYear() - 1, jenis_form: jenis,
    },
    penghasilan: {
      metode: 'pembukuan',
      usaha: { peredaran_usaha: 0, hpp: 0, biaya_usaha: 0, penyesuaian_positif: [], penyesuaian_negatif: [] },
      usaha_pencatatan: { jenis_usaha: '', norma_persen: 0, peredaran_usaha: 0 },
      pekerjaan: [],
      dalam_negeri_lainnya: [],
      bukan_objek: [],
      final: [],
      luar_negeri: 0,
      zakat: 0,
      kompensasi_kerugian: 0,
      pengembalian_pph_24: 0,
    },
    kredit_pajak: { dalam_negeri: 0, pemotongan: [], pph_dibayar_sendiri_25: 0, stp_pph_25: 0 },
    harta: [],
    utang: [],
    tanggungan: [],
    permohonan: { restitusi: '', angsuran_25: '1_12' },
  }
}

const jumlahkan = (daftar) => daftar.reduce((t, p) => t + p.jumlah, 0)
const jadiObjek = (daftar) => daftar.reduce((hasil, { uraian, jumlah }) => ({ ...hasil, [uraian || 'Penyesuaian']: (hasil[uraian || 'Penyesuaian'] ?? 0) + jumlah }), {})
const jadiDaftar = (objek) => Object.entries(objek ?? {}).map(([uraian, jumlah]) => ({ uraian, jumlah: Number(jumlah) || 0 }))

export function untukServer(spt) {
  const { usaha } = spt.penghasilan
  const bruto = usaha.peredaran_usaha - usaha.hpp
  return {
    ...spt,
    penghasilan: {
      ...spt.penghasilan,
      usaha: {
        ...usaha,
        laba_rugi_bruto: bruto,
        penghasilan_neto_komersial: bruto - usaha.biaya_usaha,
        penyesuaian_positif: jadiObjek(usaha.penyesuaian_positif),
        jumlah_penyesuaian_positif: jumlahkan(usaha.penyesuaian_positif),
        penyesuaian_negatif: jadiObjek(usaha.penyesuaian_negatif),
        jumlah_penyesuaian_negatif: jumlahkan(usaha.penyesuaian_negatif),
      },
    },
  }
}

export function dariServer(data) {
  const { identitas, penghasilan } = data
  return {
    ...data,
    identitas: { ...sptKosong().identitas, ...identitas },
    penghasilan: {
      ...penghasilan,
      usaha: {
        ...penghasilan.usaha,
        penyesuaian_positif: jadiDaftar(penghasilan.usaha.penyesuaian_positif),
        penyesuaian_negatif: jadiDaftar(penghasilan.usaha.penyesuaian_negatif),
      },
    },
  }
}

export function sptContoh(jenis) {
  const spt = sptKosong(jenis)
  const usaha = jenis === '1770'
  return {
    ...spt,
    identitas: {
      ...spt.identitas,
      nama: 'Budi Santoso (contoh)', npwp: '01.234.567.8-901.000', status_kawin: 'KK', alamat: 'Jl. Merdeka No. 1', kelurahan_kecamatan: 'Menteng, Jakarta Pusat', no_telepon: '021-5551234',
      ...(usaha ? { jenis_usaha: 'Toko sembako', pekerjaan_utama: 'Wiraswasta', klu: '47911' } : { pekerjaan_utama: 'Karyawan swasta' }),
    },
    penghasilan: {
      ...spt.penghasilan,
      ...(usaha
        ? { usaha: { ...spt.penghasilan.usaha, peredaran_usaha: 900_000_000, hpp: 400_000_000, biaya_usaha: 150_000_000 }, zakat: 5_000_000, dalam_negeri_lainnya: [{ jenis: 'Royalti buku', penghasilan_bruto: 36_000_000, penghasilan_neto: 30_000_000 }] }
        : { pekerjaan: [{ nama_pemberi_kerja: 'PT Maju Jaya', npwp_pemberi_kerja: '03.456.789.0-123.000', penghasilan_neto: 200_000_000 }] }),
      final: [{ jenis: 'Bunga deposito', dasar_pengenaan: 10_000_000, pph_terutang: 2_000_000 }],
    },
    kredit_pajak: {
      ...spt.kredit_pajak,
      ...(usaha ? { pph_dibayar_sendiri_25: 30_000_000 } : { pemotongan: [{ nama: 'PT Maju Jaya', npwp: '03.456.789.0-123.000', no_bukti: '21-12345', tanggal: `${spt.identitas.tahun_pajak + 1}-01-15`, jenis: '21', jumlah: 14_000_000 }] }),
    },
    harta: [{ kode: '', nama: 'Rumah', tahun_perolehan: 2018, harga_perolehan: 800_000_000, keterangan: 'Tempat tinggal' }],
    utang: [{ kode: '', nama_pemberi: 'Bank ABC', alamat_pemberi: 'Jakarta', tahun_peminjaman: 2019, jumlah: 300_000_000 }],
    tanggungan: [{ nama: 'Anak pertama', nik: '', hubungan: 'Anak', pekerjaan: 'Pelajar' }],
  }
}

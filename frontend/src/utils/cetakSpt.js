import { barisHasil, labelJenis, STATUS_KAWIN } from '../data/spt'
import { aman, cetak, halamanCetak, rupiah } from './cetak'

const PERINGATAN = '<p class="catatan">Kertas kerja untuk membantu mengisi SPT di Coretax. Ini bukan formulir resmi dan bukan bukti lapor.</p>'

const tabel = (judul, kepala, baris) => (baris.length === 0 ? '' : `<h2>${judul}</h2><table>
  <thead><tr>${kepala.map((k) => `<th${k.angka ? ' class="angka"' : ''}>${k.label}</th>`).join('')}</tr></thead>
  <tbody>${baris.map((b) => `<tr>${kepala.map((k) => `<td${k.angka ? ' class="angka"' : ''}>${k.angka ? rupiah(b[k.kunci] || 0) : aman(b[k.kunci] || '-')}</td>`).join('')}</tr>`).join('')}</tbody></table>`)

const teks = (kunci, label) => ({ kunci, label })
const angka = (kunci, label) => ({ kunci, label, angka: true })

export function cetakSpt(spt, hasil) {
  const { identitas: id, penghasilan: ph } = spt
  const lebih = hasil.angka_19b > 0
  const identitas = [
    ['Nama', id.nama], ['NPWP atau NIK', id.npwp], ['Sumber penghasilan utama', labelJenis(id.jenis_form)],
    ['Status', STATUS_KAWIN.find((s) => s.nilai === id.status_kawin)?.label], ['NPWP atau NIK pasangan', id.npwp_pasangan],
    ['Penghasilan istri', id.status_kawin === 'KK' && id.istri_digabung ? 'Digabung di SPT ini' : ''],
    ['Pekerjaan', id.pekerjaan_utama], ['Jenis usaha', id.jenis_usaha], ['KLU', id.klu],
    ['Telepon', id.no_telepon], ['Faksimile', id.no_faks], ['Alamat', [id.alamat, id.kelurahan_kecamatan].filter(Boolean).join(', ')],
    ['Pembetulan ke', id.pembetulan_ke || ''],
  ].filter(([, nilai]) => nilai)

  const usaha = id.jenis_form !== '1770' ? '' : ph.metode === 'pembukuan'
    ? tabel('Usaha, dari pembukuan', [angka('peredaran_usaha', 'Omzet'), angka('hpp', 'Harga pokok'), angka('biaya_usaha', 'Biaya usaha')], [ph.usaha])
      + tabel('Penyesuaian yang menambah laba', [teks('uraian', 'Uraian'), angka('jumlah', 'Jumlah')], ph.usaha.penyesuaian_positif)
      + tabel('Penyesuaian yang mengurangi laba', [teks('uraian', 'Uraian'), angka('jumlah', 'Jumlah')], ph.usaha.penyesuaian_negatif)
    : tabel('Usaha, dengan norma', [teks('jenis_usaha', 'Jenis usaha'), teks('norma_persen', 'Norma (%)'), angka('peredaran_usaha', 'Omzet')], [ph.usaha_pencatatan])

  const ringkasan = `${PERINGATAN}
    <table>${identitas.map(([label, nilai]) => `<tr><td class="redup" style="width:55mm">${label}</td><td>${aman(nilai)}</td></tr>`).join('')}</table>
    <h2>Hitungan pajak</h2>
    <table>${barisHasil(id.jenis_form, hasil).map(([label, kunci, jumlah]) => `<tr${jumlah ? ' class="jumlah"' : ''}><td>${label}</td><td class="angka">${rupiah(hasil[kunci])}</td></tr>`).join('')}
    <tr class="hasil"><td>${lebih ? 'Lebih bayar' : 'Kurang bayar'}</td><td class="angka">${rupiah(lebih ? hasil.angka_19b : hasil.angka_19a)}</td></tr></table>
    <p class="redup">PTKP: ${aman(hasil.ptkp_detail.uraian)}.</p>`

  const rincian = [
    usaha,
    tabel('Penghasilan dari pekerjaan', [teks('nama_pemberi_kerja', 'Pemberi kerja'), teks('npwp_pemberi_kerja', 'NPWP'), angka('penghasilan_neto', 'Neto')], ph.pekerjaan),
    tabel('Penghasilan lain', [teks('jenis', 'Jenis'), angka('penghasilan_bruto', 'Bruto'), angka('penghasilan_neto', 'Neto')], ph.dalam_negeri_lainnya),
    tabel('Penghasilan final', [teks('jenis', 'Jenis'), angka('dasar_pengenaan', 'Nilai'), angka('pph_terutang', 'PPh final')], ph.final),
    tabel('Bukan objek pajak', [teks('jenis', 'Jenis'), angka('jumlah', 'Jumlah')], ph.bukan_objek),
    tabel('Bukti potong', [teks('nama', 'Pemotong'), teks('no_bukti', 'Nomor'), teks('tanggal', 'Tanggal'), teks('jenis', 'Pasal'), angka('jumlah', 'Jumlah')], spt.kredit_pajak.pemotongan),
    tabel('Harta', [teks('kode', 'Kode'), teks('nama', 'Nama'), teks('tahun_perolehan', 'Tahun'), teks('keterangan', 'Keterangan'), angka('harga_perolehan', 'Harga')], spt.harta),
    tabel('Utang', [teks('kode', 'Kode'), teks('nama_pemberi', 'Pemberi pinjaman'), teks('tahun_peminjaman', 'Tahun'), angka('jumlah', 'Jumlah')], spt.utang),
    tabel('Tanggungan', [teks('nama', 'Nama'), teks('hubungan', 'Hubungan'), teks('nik', 'NIK'), teks('pekerjaan', 'Pekerjaan')], spt.tanggungan),
  ].join('')

  const halaman = (judul, isi) => halamanCetak({ judul, keterangan: `Tahun pajak ${id.tahun_pajak}`, usaha: id.nama || 'Tanpa nama', isi, kaki: 'Kertas kerja, bukan formulir resmi. Dalam rupiah penuh.' })
  cetak(`Kertas kerja SPT ${id.tahun_pajak}`, [halaman('Kertas kerja SPT Tahunan Orang Pribadi', ringkasan), ...(rincian ? [halaman('Rincian isian', rincian)] : [])])
}

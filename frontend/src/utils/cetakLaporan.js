import { aman, cetak, halamanCetak, rupiah } from './cetak'

const baris = (b) => `<tr><td class="kode">${aman(b.kode_akun)}</td><td>${aman(b.nama_akun)}${b.catatan ? `<br><span class="redup">${aman(b.catatan)}</span>` : ''}</td><td class="angka">${rupiah(b.nilai)}</td></tr>`
const hasil = (label, nilai, kelas) => `<tr class="${kelas}"><td colspan="2">${label}</td><td class="angka">${rupiah(nilai)}</td></tr>`
const kelompok = (judul, items, total) => {
  if (items.length === 0 && total === undefined) return ''
  return `<tr class="kelompok"><td colspan="3">${judul}</td></tr>${items.map(baris).join('')}${total === undefined ? '' : hasil(`Jumlah ${judul.toLowerCase()}`, total, 'jumlah')}`
}
const daftar = (judul, items) => (items.length ? `<h2>${judul}</h2><ol>${items.map((i) => `<li>${aman(i)}</li>`).join('')}</ol>` : '')

const ISI = {
  'neraca-saldo': (d) => `<table><thead><tr><th>Kode</th><th>Akun</th><th class="angka">Debit</th><th class="angka">Kredit</th></tr></thead><tbody>
    ${d.baris.map((b) => `<tr><td class="kode">${aman(b.kode_akun)}</td><td>${aman(b.nama_akun)}</td><td class="angka">${b.debit ? rupiah(b.debit) : '-'}</td><td class="angka">${b.kredit ? rupiah(b.kredit) : '-'}</td></tr>`).join('')}
    <tr class="hasil"><td colspan="2">Total</td><td class="angka">${rupiah(d.total_debit)}</td><td class="angka">${rupiah(d.total_kredit)}</td></tr></tbody></table>`,
  'laba-rugi': (d) => `<table>
    ${kelompok('Pendapatan', d.pendapatan, d.total_pendapatan)}
    ${kelompok('Harga pokok penjualan', d.hpp, d.total_hpp)}
    ${hasil('Laba kotor', d.laba_kotor, 'jumlah')}
    ${kelompok('Beban operasional', d.beban_operasional, d.total_beban_operasional)}
    ${hasil(d.laba_bersih < 0 ? 'Rugi bersih' : 'Laba bersih', d.laba_bersih, 'hasil')}</table>`,
  'posisi-keuangan': (d) => `<table>
    ${kelompok('Aset', d.aset)}
    ${hasil('Total aset', d.total_aset, 'hasil')}
    ${kelompok('Liabilitas', d.liabilitas, d.total_liabilitas)}
    ${kelompok('Modal', [...d.modal, { nama_akun: 'Laba berjalan', nilai: d.laba_rugi_berjalan }], d.total_modal)}
    ${hasil('Total liabilitas dan modal', d.total_liabilitas_dan_modal, 'hasil')}</table>`,
  calk: (d) => `${daftar('Kebijakan akuntansi', d.kebijakan_akuntansi)}<table>
    ${kelompok('Rincian aset', d.rincian_aset)}
    ${kelompok('Rincian liabilitas', d.rincian_liabilitas)}
    ${kelompok('Rincian pendapatan', d.rincian_pendapatan)}
    ${kelompok('Rincian beban', d.rincian_beban)}</table>
    ${daftar('Catatan tambahan', d.catatan_tambahan)}`,
}

export function cetakLaporan({ usaha, laporan }) {
  cetak(`Laporan keuangan ${usaha}`, laporan.map(({ jenis, judul, periode, data }) => (
    halamanCetak({ judul, keterangan: periode, usaha, isi: ISI[jenis](data) })
  )))
}

const IDR = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 })
const NUM = new Intl.NumberFormat('id-ID')

// Server mengirim waktu UTC tanpa penanda zona.
const keWaktu = (val) => new Date(/T[\d:.]+$/.test(val) ? `${val}Z` : val)

export function formatRupiah(val) {
  return IDR.format(val ?? 0)
}

export function formatRupiahCompact(val) {
  const v = val ?? 0
  const abs = Math.abs(v)
  const sign = v < 0 ? '-' : ''
  if (abs >= 1e12) return `${sign}Rp ${(abs / 1e12).toLocaleString('id-ID', { maximumFractionDigits: 1 })} triliun`
  if (abs >= 1e9) return `${sign}Rp ${(abs / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} miliar`
  if (abs >= 1e6) return `${sign}Rp ${(abs / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} juta`
  if (abs >= 1e3) return `${sign}Rp ${(abs / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 1 })} ribu`
  return `${sign}Rp ${abs.toLocaleString('id-ID')}`
}

export function formatNumber(val) {
  return NUM.format(val ?? 0)
}

export function formatDate(val) {
  if (!val) return '-'
  return keWaktu(val).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDateTime(val) {
  if (!val) return '-'
  return keWaktu(val).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function waktuLalu(val) {
  const menit = Math.floor((Date.now() - keWaktu(val)) / 60000)
  if (menit < 1) return 'baru saja'
  if (menit < 60) return `${menit} menit lalu`
  if (menit < 1440) return `${Math.floor(menit / 60)} jam lalu`
  if (menit < 10080) return `${Math.floor(menit / 1440)} hari lalu`
  return formatDate(val)
}

export function namaBulan(ym) {
  const [tahun, bulan] = ym.split('-').map(Number)
  return new Date(tahun, bulan - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
}

export function ukuranFile(byte) {
  if (byte < 1048576) return `${Math.max(1, Math.round(byte / 1024))} KB`
  return `${(byte / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`
}

export function localDateStr(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

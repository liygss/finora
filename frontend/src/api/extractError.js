const PESAN_STATUS = {
  401: 'Sesi berakhir. Silakan masuk lagi.',
  403: 'Anda tidak punya akses untuk tindakan ini.',
  404: 'Data tidak ditemukan.',
  413: 'Berkas atau isiannya terlalu besar.',
  429: 'Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.',
}
const AWALAN_VALIDATOR = 'Value error, '

// Hanya pesan validator buatan sendiri yang berbahasa Indonesia.
function pesanIsian(rincian) {
  const pesan = rincian.map((r) => r.msg ?? '').filter((m) => m.startsWith(AWALAN_VALIDATOR)).map((m) => m.slice(AWALAN_VALIDATOR.length))
  return pesan.join(' ') || 'Ada isian yang belum sesuai. Periksa lagi, lalu coba lagi.'
}

export function extractError(err, cadangan = 'Terjadi kesalahan. Coba lagi.') {
  const { status, data } = err.response ?? {}
  if (typeof data?.detail === 'string' && data.detail.trim()) return data.detail
  if (Array.isArray(data?.detail)) return pesanIsian(data.detail)
  if (err.code === 'ECONNABORTED') return 'Server terlalu lama menjawab. Coba lagi sebentar lagi.'
  if (!err.response) return 'Server tidak bisa dihubungi. Periksa koneksi, lalu coba lagi.'
  if (status >= 500) return 'Server sedang bermasalah. Coba lagi sebentar lagi.'
  return PESAN_STATUS[status] ?? cadangan
}

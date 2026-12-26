export const KATEGORI_PESAN = [
  { nilai: 'COMPLAINT', label: 'Masalah' },
  { nilai: 'QUESTION', label: 'Pertanyaan' },
  { nilai: 'SUGGESTION', label: 'Saran' },
  { nilai: 'OTHER', label: 'Lainnya' },
]
export const labelPesan = (nilai) => KATEGORI_PESAN.find((k) => k.nilai === nilai)?.label ?? 'Lainnya'

export const STATUS_PESAN = {
  OPEN: { jenis: 'perhatian', label: 'Menunggu balasan' },
  REPLIED: { jenis: 'baik', label: 'Sudah dibalas' },
  CLOSED: { jenis: 'netral', label: 'Selesai' },
}

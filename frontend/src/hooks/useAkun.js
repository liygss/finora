import useData from './useData'

export const KATEGORI = [
  { nilai: 'ASET', label: 'Aset', normal: 'DEBIT' },
  { nilai: 'LIABILITAS', label: 'Liabilitas', normal: 'KREDIT' },
  { nilai: 'MODAL', label: 'Modal', normal: 'KREDIT' },
  { nilai: 'PENDAPATAN', label: 'Pendapatan', normal: 'KREDIT' },
  { nilai: 'BEBAN', label: 'Beban', normal: 'DEBIT' },
]

export const labelKategori = (nilai) => KATEGORI.find((k) => k.nilai === nilai)?.label ?? nilai

export default function useAkun() {
  const { data, ...lain } = useData('/accounting/akun')
  return { akun: data, ...lain }
}

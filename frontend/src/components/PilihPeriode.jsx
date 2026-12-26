import { useState } from 'react'
import { localDateStr } from '../utils/formatters'

export function RentangTanggal({ mulai, akhir, onUbah }) {
  return (
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <input type="date" aria-label="Dari tanggal" value={mulai} max={akhir || undefined} onChange={(e) => onUbah(e.target.value, akhir)} className="isian min-h-10 flex-1 py-1.5 max-sm:px-2 sm:w-40" />
      <span className="text-redup"><span className="sm:hidden">s.d.</span><span className="max-sm:hidden">sampai</span></span>
      <input type="date" aria-label="Sampai tanggal" value={akhir} min={mulai || undefined} onChange={(e) => onUbah(mulai, e.target.value)} className="isian min-h-10 flex-1 py-1.5 max-sm:px-2 sm:w-40" />
    </div>
  )
}

export default function PilihPeriode({ periode, bulanTerbaru, onUbah }) {
  const [rentang, setRentang] = useState({ mulai: periode.mulai ?? '', akhir: periode.akhir ?? '' })
  const ubahRentang = (mulai, akhir) => {
    setRentang({ mulai, akhir })
    if (mulai && akhir) onUbah({ jenis: 'rentang', mulai, akhir })
  }
  const ubahJenis = (jenis) => {
    if (jenis === 'terbaru') onUbah({ jenis })
    if (jenis === 'bulan') onUbah({ jenis, bulan: bulanTerbaru || localDateStr(new Date()).slice(0, 7) })
    if (jenis === 'rentang') onUbah({ jenis, ...rentang })
  }
  return (
    <>
      <select aria-label="Periode" value={periode.jenis} onChange={(e) => ubahJenis(e.target.value)} className="isian min-h-10 flex-1 py-1.5 sm:w-auto">
        <option value="terbaru">Data terbaru</option>
        <option value="bulan">Pilih bulan</option>
        <option value="rentang">Rentang tanggal</option>
      </select>
      {periode.jenis === 'bulan' && (
        <input type="month" aria-label="Bulan" value={periode.bulan} onChange={(e) => e.target.value && onUbah({ jenis: 'bulan', bulan: e.target.value })} className="isian min-h-10 w-44 py-1.5" />
      )}
      {periode.jenis === 'rentang' && <RentangTanggal {...rentang} onUbah={ubahRentang} />}
    </>
  )
}

import { useState } from 'react'
import { extractError } from '../../api/extractError'
import useBerkas from '../../hooks/useBerkas'
import { formatNumber } from '../../utils/formatters'
import KotakUnggah from '../KotakUnggah'
import PeriksaBerkas from '../PeriksaBerkas'
import { Catatan } from '../ui'

export default function LangkahUnggah({ onKembali, onSelesai }) {
  const { unggah, hapus } = useBerkas()
  const [diperiksa, setDiperiksa] = useState(null)
  const [tersimpan, setTersimpan] = useState(null)
  const [galat, setGalat] = useState(null)
  const [sibuk, setSibuk] = useState(false)

  const selesai = async () => {
    setSibuk(true)
    try {
      await onSelesai()
    } catch (err) {
      setGalat(extractError(err, 'Belum bisa diselesaikan. Coba lagi.'))
      setSibuk(false)
    }
  }
  const batalkan = async () => {
    try {
      await hapus(diperiksa.id)
      setDiperiksa(null)
    } catch (err) {
      setGalat(extractError(err, 'Berkas belum bisa dihapus. Coba lagi.'))
    }
  }

  return (
    <div className="space-y-4">
      {diperiksa
        ? <PeriksaBerkas key={diperiksa.id} berkas={diperiksa} onHapus={batalkan} onTutup={() => setDiperiksa(null)} onTersimpan={(jumlah) => { setTersimpan({ nama: diperiksa.original_filename, jumlah }); setDiperiksa(null) }} />
        : <KotakUnggah onUnggah={unggah} onSelesai={(berkas) => { setTersimpan(null); setDiperiksa(berkas) }} />}
      {tersimpan && <Catatan jenis="baik" judul={`${tersimpan.nama} tersimpan`}>{formatNumber(tersimpan.jumlah)} jurnal ditambahkan. Unggah berkas lain atau buka pembukuan Anda.</Catatan>}
      {galat && <p role="alert" className="text-bahaya">{galat}</p>}
      <div className="flex justify-between gap-2">
        <button type="button" onClick={onKembali} className="tombol tombol-biasa">Kembali</button>
        <button type="button" onClick={selesai} disabled={sibuk} className="tombol tombol-utama">{sibuk ? 'Menyiapkan' : 'Buka pembukuan'}</button>
      </div>
    </div>
  )
}

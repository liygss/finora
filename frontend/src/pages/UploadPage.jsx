import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useSearchParams } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import KotakUnggah from '../components/KotakUnggah'
import PeriksaBerkas from '../components/PeriksaBerkas'
import { Gagal, JudulHalaman, Konfirmasi, Kosong, Panel, Rangka, Status } from '../components/ui'
import useBerkas from '../hooks/useBerkas'
import { notifyDataChanged } from '../utils/dashboardStore'
import { formatDateTime, formatNumber, ukuranFile } from '../utils/formatters'

const STATUS = {
  UPLOADED: ['netral', 'Menunggu'],
  STAGED: ['perhatian', 'Belum diperiksa'],
  PROCESSING: ['netral', 'Diproses'],
  NORMALIZED: ['netral', 'Diproses'],
  INGESTED: ['baik', 'Tersimpan, tanpa jurnal'],
  POSTED: ['baik', 'Masuk jurnal'],
  FAILED: ['bahaya', 'Gagal'],
}
const BISA_DIPERIKSA = ['STAGED', 'FAILED']

function BarisBerkas({ berkas, onPeriksa, onHapus }) {
  const [jenis, label] = STATUS[berkas.status]
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-garis px-5 py-3.5 last:border-0">
      <div className="flex-1 basis-60">
        <p className="truncate font-medium">{berkas.original_filename}</p>
        <p className="text-sm text-redup">{ukuranFile(berkas.file_size_bytes)}, {formatDateTime(berkas.created_at)}</p>
        {berkas.error_message && (
          <details className="mt-1 text-sm">
            <summary className="cursor-pointer text-perhatian">{berkas.status === 'FAILED' ? 'Lihat penyebabnya' : 'Ada baris yang dilewati'}</summary>
            <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-line text-redup">{berkas.error_message}</p>
          </details>
        )}
      </div>
      <Status jenis={jenis}>{label}</Status>
      <div className="ml-auto flex items-center gap-1">
        {BISA_DIPERIKSA.includes(berkas.status) && <button type="button" onClick={onPeriksa} className="tombol tombol-biasa">Periksa</button>}
        {berkas.status === 'POSTED' && <Link to={`/dashboard?berkas=${berkas.id}`} className="tombol tombol-polos">Ringkasannya</Link>}
        <button type="button" onClick={onHapus} className="tombol-ikon" aria-label={`Hapus ${berkas.original_filename}`}><Trash2 size={18} /></button>
      </div>
    </li>
  )
}

export default function UploadPage() {
  const { berkas, galat, muat, unggah, hapus } = useBerkas()
  const [, setSearchParams] = useSearchParams()
  const [diperiksa, setDiperiksa] = useState(null)
  const [tersimpan, setTersimpan] = useState(null)
  const [akanDihapus, setAkanDihapus] = useState(null)
  const [kosongkan, setKosongkan] = useState(false)
  const [sibuk, setSibuk] = useState(false)

  const jalankan = async (aksi, pesan) => {
    setSibuk(true)
    try {
      await aksi()
      toast.success(pesan)
    } catch (err) {
      toast.error(extractError(err, 'Belum bisa dihapus. Coba lagi.'))
    }
    setSibuk(false)
    setAkanDihapus(null)
    setKosongkan(false)
  }
  const hapusBerkas = () => jalankan(async () => {
    await hapus(akanDihapus.id)
    if (diperiksa?.id === akanDihapus.id) setDiperiksa(null)
  }, `${akanDihapus.original_filename} dihapus`)
  const hapusSemua = () => jalankan(async () => {
    await client.delete('/upload/reset')
    setDiperiksa(null)
    setTersimpan(null)
    notifyDataChanged()
    await muat()
  }, 'Semua berkas dan jurnal dihapus')

  const periksa = (b) => { setTersimpan(null); setDiperiksa(b); window.scrollTo({ top: 0 }) }
  const selesai = (jumlah) => { setTersimpan({ nama: diperiksa.original_filename, jumlah }); setDiperiksa(null); muat() }

  return (
    <>
      <JudulHalaman judul="Masukkan bukti" keterangan="Unggah catatan penjualan, belanja, atau rekening. Anda memeriksa hasilnya sebelum masuk jurnal." />
      {diperiksa ? (
        <PeriksaBerkas
          key={diperiksa.id}
          berkas={diperiksa}
          onTersimpan={selesai}
          onHapus={() => setAkanDihapus(diperiksa)}
          onTanya={() => setSearchParams({ upload_id: diperiksa.id }, { replace: true })}
          onTutup={() => setDiperiksa(null)}
        />
      ) : (
        <KotakUnggah onUnggah={unggah} onSelesai={periksa} />
      )}
      {tersimpan && (
        <div role="status" className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 border-l-4 border-pandan bg-kertas px-5 py-4">
          <p className="flex-1 basis-64"><strong className="font-semibold">{tersimpan.nama}</strong> {tersimpan.jumlah > 0 ? `sudah masuk sebagai ${formatNumber(tersimpan.jumlah)} jurnal.` : 'tersimpan. Isinya bisa ditanyakan ke asisten.'}</p>
          {tersimpan.jumlah > 0 && <div className="flex gap-2"><Link to="/jurnal" className="tombol tombol-biasa">Lihat jurnal</Link><Link to="/dashboard" className="tombol tombol-polos">Ringkasan</Link></div>}
        </div>
      )}

      <Panel
        className="mt-8"
        judul="Berkas Anda"
        aksi={berkas?.length > 0 && <button type="button" onClick={() => setKosongkan(true)} className="tombol tombol-polos -mx-4 -my-1 text-bahaya">Kosongkan semua data</button>}
        padat
      >
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {!berkas && !galat && <Rangka baris={4} />}
        {berkas?.length === 0 && <Kosong judul="Belum ada berkas">Satu baris di berkas biasanya menjadi satu jurnal. Pastikan ada kolom tanggal, keterangan, dan jumlah.</Kosong>}
        {berkas?.length > 0 && <ul>{berkas.map((b) => <BarisBerkas key={b.id} berkas={b} onPeriksa={() => periksa(b)} onHapus={() => setAkanDihapus(b)} />)}</ul>}
      </Panel>

      {akanDihapus && (
        <Konfirmasi judul={`Hapus ${akanDihapus.original_filename}?`} labelYa="Hapus" sibuk={sibuk} onYa={hapusBerkas} onTutup={() => setAkanDihapus(null)}>
          {akanDihapus.status === 'POSTED' ? 'Jurnal yang berasal dari berkas ini ikut dihapus, dan angka laporan akan berubah.' : 'Berkas ini belum masuk jurnal, jadi laporan tidak berubah.'}
        </Konfirmasi>
      )}
      {kosongkan && (
        <Konfirmasi judul="Kosongkan semua data?" labelYa="Hapus semuanya" sibuk={sibuk} onYa={hapusSemua} onTutup={() => setKosongkan(false)}>
          Semua berkas dan semua jurnal Anda akan dihapus, termasuk yang ditulis sendiri. Tindakan ini tidak bisa dibatalkan.
        </Konfirmasi>
      )}
    </>
  )
}

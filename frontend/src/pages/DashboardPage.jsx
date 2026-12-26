import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileInput, NotebookPen } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import InsightCard from '../components/dashboard/InsightCard'
import RingkasanUsaha from '../components/dashboard/RingkasanUsaha'
import PilihPeriode from '../components/PilihPeriode'
import { Gagal, JudulHalaman, Kosong, Rangka } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { openChatbot } from '../utils/chatbotEvents'
import { getRingkasan, setRingkasan } from '../utils/dashboardStore'

const MAKS_ULANG = 4
const JEDA_ULANG_MS = 2500

const akhirBulan = (ym) => {
  const [tahun, bulan] = ym.split('-').map(Number)
  return `${ym}-${new Date(tahun, bulan, 0).getDate()}`
}

function parameter(periode, uploadId) {
  const params = {}
  if (periode.jenis === 'bulan') params.tanggal_per = akhirBulan(periode.bulan)
  if (periode.jenis === 'rentang' && periode.mulai && periode.akhir) {
    params.tanggal_mulai = periode.mulai
    params.tanggal_per = periode.akhir
  }
  if (uploadId) params.upload_id = uploadId
  return params
}

function useRingkasan(params) {
  const kunci = JSON.stringify(params)
  const [hasil, setHasil] = useState({ data: getRingkasan(kunci), galat: null, menyambung: false })

  const muat = useCallback(async (percobaan = 0) => {
    const params = JSON.parse(kunci)
    try {
      const [ringkasan, proyeksi] = await Promise.all([
        client.get('/dashboard/overview', { params }),
        client.get('/dashboard/proyeksi', { params: { tanggal_per: params.tanggal_per } }).catch(() => null),
      ])
      const data = { ...ringkasan.data, proyeksi: proyeksi?.data.proyeksi ?? [] }
      setRingkasan(kunci, data)
      setHasil({ data, galat: null, menyambung: false })
      return null
    } catch (err) {
      if (!err.response && percobaan < MAKS_ULANG) {
        setHasil((lama) => ({ ...lama, menyambung: true }))
        return percobaan + 1
      }
      setHasil((lama) => ({ ...lama, galat: extractError(err, 'Ringkasan belum bisa dimuat.'), menyambung: false }))
      return null
    }
  }, [kunci])

  useEffect(() => {
    let jadwal
    let batal = false
    const jalankan = async (percobaan) => {
      const berikutnya = await muat(percobaan)
      if (berikutnya && !batal) jadwal = setTimeout(jalankan, JEDA_ULANG_MS, berikutnya)
    }
    const tersimpan = getRingkasan(kunci)
    setHasil({ data: tersimpan, galat: null, menyambung: false })
    if (!tersimpan) jalankan(0)
    const segarkan = () => jalankan(0)
    window.addEventListener('data-changed', segarkan)
    return () => {
      batal = true
      clearTimeout(jadwal)
      window.removeEventListener('data-changed', segarkan)
    }
  }, [kunci, muat])

  return { ...hasil, muatUlang: () => muat(0) }
}

function sapaan() {
  const jam = new Date().getHours()
  if (jam < 11) return 'Selamat pagi'
  if (jam < 15) return 'Selamat siang'
  if (jam < 18) return 'Selamat sore'
  return 'Selamat malam'
}

export default function DashboardPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [periode, setPeriode] = useState({ jenis: 'terbaru' })
  const [berkas, setBerkas] = useState([])
  const uploadId = searchParams.get('berkas') || ''
  const params = parameter(periode, uploadId)
  const { data, galat, menyambung, muatUlang } = useRingkasan(params)

  useEffect(() => {
    client.get('/upload/')
      .then((r) => setBerkas(r.data.filter((f) => f.status === 'POSTED')))
      .catch(() => setBerkas([]))
  }, [])

  const pilihBerkas = (id) => setSearchParams(id ? { berkas: id } : {}, { replace: true })
  const belumAdaData = data && !uploadId && periode.jenis === 'terbaru'
    && data.summary.total_kas_dan_bank === 0
    && data.summary.jumlah_transaksi_bulan_ini === 0
    && data.monthly.every((m) => !m.pendapatan && !m.beban)

  return (
    <>
      <JudulHalaman judul={`${sapaan()}, ${user.full_name.split(' ')[0]}`}>
        {berkas.length > 0 && (
          <select aria-label="Sumber data" value={uploadId} onChange={(e) => pilihBerkas(e.target.value)} className="isian min-h-10 max-w-56 flex-1 truncate py-1.5 sm:w-auto">
            <option value="">Semua transaksi</option>
            {berkas.map((f) => <option key={f.id} value={f.id}>{f.original_filename}</option>)}
          </select>
        )}
        <PilihPeriode periode={periode} bulanTerbaru={data?.summary.tanggal_per?.slice(0, 7)} onUbah={setPeriode} />
      </JudulHalaman>

      {menyambung && <p role="status" className="mb-4 border-l-4 border-kuning bg-kertas px-4 py-3">Server belum menjawab. Mencoba lagi otomatis.</p>}
      {galat && !data && <div className="panel"><Gagal pesan={galat} onUlang={muatUlang} /></div>}
      {!data && !galat && (
        <div className="space-y-4">
          <div className="h-72 animate-berdenyut rounded-lg bg-tinta/85 dark:bg-kertas" />
          <div className="panel"><Rangka baris={6} /></div>
        </div>
      )}
      {belumAdaData && (
        <div className="panel">
          <Kosong
            judul="Pembukuan masih kosong"
            aksi={(
              <>
                <Link to="/upload" className="tombol tombol-utama"><FileInput size={18} /> Masukkan berkas</Link>
                <Link to="/jurnal?baru=1" className="tombol tombol-biasa"><NotebookPen size={18} /> Tulis jurnal</Link>
              </>
            )}
          >
            Unggah catatan yang sudah ada, atau <button type="button" className="tautan" onClick={() => openChatbot()}>ceritakan transaksi pertama ke asisten</button>.
          </Kosong>
        </div>
      )}
      {data && !belumAdaData && (
        <RingkasanUsaha data={data} proyeksi={data.proyeksi}>
          <InsightCard key={JSON.stringify(params)} tanggalPer={params.tanggal_per} uploadId={uploadId} />
          <p className="text-sm text-redup">Angka di halaman ini disusun dari jurnal. Rinciannya ada di <Link to="/laporan" className="tautan">laporan keuangan</Link>.</p>
        </RingkasanUsaha>
      )}
    </>
  )
}

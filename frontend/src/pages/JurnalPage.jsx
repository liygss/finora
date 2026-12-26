import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useSearchParams } from 'react-router-dom'
import { FileInput, Plus, Search } from 'lucide-react'
import FormJurnal from '../components/jurnal/FormJurnal'
import FormPenyesuaian from '../components/jurnal/FormPenyesuaian'
import { RentangTanggal } from '../components/PilihPeriode'
import TabelJurnal from '../components/TabelJurnal'
import { Gagal, Halaman, JudulHalaman, Kosong, Panel, Rangka, Uang } from '../components/ui'
import useAkun from '../hooks/useAkun'
import useData from '../hooks/useData'
import { notifyDataChanged } from '../utils/dashboardStore'
import { formatNumber, localDateStr } from '../utils/formatters'

const PER_HALAMAN = 25
const JENIS = [['', 'Semua jurnal'], ['UMUM', 'Jurnal umum'], ['PENYESUAIAN', 'Penyesuaian'], ['PENUTUP', 'Penutup']]

export default function JurnalPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [saringan, setSaringan] = useState({ mulai: '', akhir: '', jenis: '' })
  const [kata, setKata] = useState('')
  const [halaman, setHalaman] = useState(0)
  const [penyesuaian, setPenyesuaian] = useState(false)
  const [sorot, setSorot] = useState(null)
  const { akun } = useAkun()
  const { data, galat, memuat, muat } = useData('/accounting/jurnal', {
    tanggal_mulai: saringan.mulai || undefined,
    tanggal_akhir: saringan.akhir || undefined,
    jenis: saringan.jenis || undefined,
  })

  const jurnal = useMemo(() => {
    const cari = kata.trim().toLowerCase()
    return [...(data ?? [])]
      .filter((j) => !cari || `${j.no_bukti} ${j.deskripsi} ${j.detail.map((d) => `${d.kode_akun} ${d.nama_akun}`).join(' ')}`.toLowerCase().includes(cari))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.created_at.localeCompare(a.created_at))
  }, [data, kata])
  const total = jurnal.reduce((t, j) => t + j.detail.reduce((s, d) => s + d.debit, 0), 0)

  const nomorBerikutnya = (awalan) => {
    const hari = localDateStr(new Date()).replaceAll('-', '')
    const terpakai = new Set((data ?? []).map((j) => j.no_bukti))
    let urut = 1
    while (terpakai.has(`${awalan}-${hari}-${urut}`)) urut++
    return `${awalan}-${hari}-${urut}`
  }
  const saring = (isi) => { setSaringan({ ...saringan, ...isi }); setHalaman(0) }
  const tulis = searchParams.get('baru') === '1'
  const aturTulis = (buka) => setSearchParams(buka ? { baru: '1' } : {}, { replace: true })
  const tersimpan = (j) => {
    aturTulis(false)
    setPenyesuaian(false)
    setSorot(j.id)
    setHalaman(0)
    toast.success(`Jurnal ${j.no_bukti} tersimpan`)
    notifyDataChanged()
    muat()
  }
  const disaring = kata || saringan.mulai || saringan.akhir || saringan.jenis

  return (
    <>
      <JudulHalaman judul="Jurnal" keterangan="Semua transaksi, yang terbaru di atas.">
        <button type="button" onClick={() => setPenyesuaian(true)} className="tombol tombol-biasa">Penyesuaian</button>
        <button type="button" onClick={() => aturTulis(true)} className="tombol tombol-utama"><Plus size={18} /> Tulis jurnal</button>
      </JudulHalaman>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative flex-1 basis-56">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-redup" aria-hidden="true" />
          <input type="search" aria-label="Cari jurnal" value={kata} onChange={(e) => { setKata(e.target.value); setHalaman(0) }} placeholder="Cari keterangan, nomor bukti, atau akun" className="isian min-h-10 py-1.5 pl-10" />
        </label>
        <select aria-label="Jenis jurnal" value={saringan.jenis} onChange={(e) => saring({ jenis: e.target.value })} className="isian min-h-10 w-auto py-1.5">
          {JENIS.map(([nilai, label]) => <option key={nilai} value={nilai}>{label}</option>)}
        </select>
        <RentangTanggal mulai={saringan.mulai} akhir={saringan.akhir} onUbah={(mulai, akhir) => saring({ mulai, akhir })} />
      </div>

      <Panel padat>
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {memuat && !data && <Rangka baris={8} />}
        {data && jurnal.length === 0 && (disaring
          ? <Kosong judul="Tidak ada jurnal yang cocok" aksi={<button type="button" className="tombol tombol-biasa" onClick={() => { setKata(''); saring({ mulai: '', akhir: '', jenis: '' }) }}>Hapus saringan</button>}>Coba kata atau tanggal lain.</Kosong>
          : <Kosong judul="Belum ada jurnal" aksi={<Link to="/upload" className="tombol tombol-biasa"><FileInput size={18} /> Masukkan berkas</Link>}>Tulis transaksi pertama, atau unggah catatan yang sudah ada.</Kosong>)}
        {jurnal.length > 0 && (
          <>
            <p className="flex flex-wrap justify-between gap-x-6 border-b border-garis px-5 py-3 text-sm text-redup"><span>{formatNumber(jurnal.length)} jurnal</span><span>Total debit dan kredit <Uang nilai={total} className="ml-1 text-teks" /></span></p>
            <TabelJurnal jurnal={jurnal.slice(halaman * PER_HALAMAN, (halaman + 1) * PER_HALAMAN)} sorot={sorot} />
            <Halaman total={jurnal.length} halaman={halaman} ukuran={PER_HALAMAN} onPindah={(h) => { setHalaman(h); window.scrollTo({ top: 0 }) }} />
          </>
        )}
      </Panel>

      {tulis && akun && data && <FormJurnal akun={akun} nomorBerikutnya={nomorBerikutnya('JU')} onTersimpan={tersimpan} onTutup={() => aturTulis(false)} />}
      {penyesuaian && data && <FormPenyesuaian nomorBerikutnya={nomorBerikutnya('JP')} onTersimpan={tersimpan} onTutup={() => setPenyesuaian(false)} />}
    </>
  )
}

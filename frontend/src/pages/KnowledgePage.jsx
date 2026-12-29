import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Plus, Trash2 } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { Field, Gagal, JudulHalaman, Konfirmasi, Kosong, Modal, Panel, Rangka, Status } from '../components/ui'
import useData from '../hooks/useData'
import { formatDateTime, ukuranFile } from '../utils/formatters'

const KATEGORI = [['umum', 'Umum'], ['accounting', 'Akuntansi'], ['tax', 'Pajak'], ['sak_emkm', 'SAK EMKM'], ['regulations', 'Peraturan'], ['faq', 'Tanya jawab']]
const STATUS = { INGESTED: ['baik', 'Siap dipakai'], FAILED: ['bahaya', 'Gagal'] }
const JEDA_PERIKSA_MS = 3000

function FormSumber({ onTersimpan, onTutup }) {
  const [data, setData] = useState({ judul: '', kategori: 'umum', konten: '' })
  const [galat, setGalat] = useState(null)
  const [menyimpan, setMenyimpan] = useState(false)
  const isi = (kunci) => ({ value: data[kunci], onChange: (e) => setData({ ...data, [kunci]: e.target.value }), className: 'isian' })
  const simpan = async (e) => {
    e.preventDefault()
    setMenyimpan(true)
    setGalat(null)
    try {
      await client.post('/upload/knowledge', data)
      onTersimpan()
    } catch (err) {
      setGalat(extractError(err, 'Belum bisa disimpan. Coba lagi.'))
      setMenyimpan(false)
    }
  }
  return (
    <Modal judul="Tambah sumber jawaban" onTutup={onTutup} lebar="max-w-3xl">
      <form onSubmit={simpan} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <Field label="Judul">{(a) => <input {...a} {...isi('judul')} required placeholder="Batas waktu lapor SPT" />}</Field>
          <Field label="Kelompok">{(a) => <select {...a} {...isi('kategori')}>{KATEGORI.map(([nilai, label]) => <option key={nilai} value={nilai}>{label}</option>)}</select>}</Field>
        </div>
        <Field label="Isi" keterangan="Pisahkan bagian dengan baris judul berawalan ## supaya mudah dicari asisten.">{(a) => <textarea {...a} {...isi('konten')} required rows={14} />}</Field>
        {galat && <p role="alert" className="text-bahaya">{galat}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onTutup} className="tombol tombol-biasa">Batal</button>
          <button type="submit" disabled={menyimpan} className="tombol tombol-utama">{menyimpan ? 'Menyimpan' : 'Simpan'}</button>
        </div>
      </form>
    </Modal>
  )
}

const judulSumber = (s) => s.original_filename.replace(/\.md$/, '')

export default function KnowledgePage() {
  const { data, galat, muat } = useData('/upload/knowledge')
  const [tambah, setTambah] = useState(false)
  const [akanDihapus, setAkanDihapus] = useState(null)
  const [sibuk, setSibuk] = useState(false)
  const adaProses = data?.some((s) => !STATUS[s.status])

  useEffect(() => {
    if (!adaProses) return undefined
    const jadwal = setTimeout(muat, JEDA_PERIKSA_MS)
    return () => clearTimeout(jadwal)
  }, [adaProses, data, muat])

  const hapus = async () => {
    setSibuk(true)
    try {
      await client.delete(`/upload/knowledge/${akanDihapus.id}`)
      toast.success(`${judulSumber(akanDihapus)} dihapus`)
      muat()
    } catch (err) {
      toast.error(extractError(err, 'Belum bisa dihapus. Coba lagi.'))
    }
    setSibuk(false)
    setAkanDihapus(null)
  }

  return (
    <>
      <JudulHalaman judul="Sumber jawaban" keterangan="Bahan yang dipakai asisten untuk menjawab semua pengguna. Jangan masukkan data pribadi.">
        <button type="button" onClick={() => setTambah(true)} className="tombol tombol-utama"><Plus size={18} /> Tambah sumber</button>
      </JudulHalaman>
      <Panel padat>
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {!data && !galat && <Rangka baris={5} />}
        {data?.length === 0 && <Kosong judul="Belum ada sumber tambahan">Asisten memakai bahan bawaan tentang SAK EMKM dan pajak. Tambahkan kalau ada yang perlu dilengkapi.</Kosong>}
        {data?.length > 0 && (
          <ul>
            {data.map((s) => {
              const [jenis, label] = STATUS[s.status] ?? ['netral', 'Diproses']
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-garis px-5 py-3.5 last:border-0">
                  <div className="flex-1 basis-60">
                    <p className="font-medium">{judulSumber(s)}</p>
                    <p className="text-sm text-redup">{ukuranFile(s.file_size_bytes)}{s.chunk_count > 0 && `, ${s.chunk_count} potongan`}, {formatDateTime(s.created_at)}</p>
                    {s.error_message && <p className="text-sm text-bahaya">{s.error_message}</p>}
                  </div>
                  <Status jenis={jenis}>{label}</Status>
                  <button type="button" onClick={() => setAkanDihapus(s)} className="tombol-ikon" aria-label={`Hapus ${judulSumber(s)}`}><Trash2 size={18} /></button>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
      {tambah && <FormSumber onTutup={() => setTambah(false)} onTersimpan={() => { setTambah(false); toast.success('Tersimpan dan sedang diproses'); muat() }} />}
      {akanDihapus && <Konfirmasi judul={`Hapus ${judulSumber(akanDihapus)}?`} labelYa="Hapus" sibuk={sibuk} onYa={hapus} onTutup={() => setAkanDihapus(null)}>Asisten tidak akan memakai bahan ini lagi.</Konfirmasi>}
    </>
  )
}

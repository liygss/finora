import { useState } from 'react'
import toast from 'react-hot-toast'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { Field, Gagal, JudulHalaman, Kosong, Modal, Panel, Rangka, Segmen, Status } from '../components/ui'
import { labelPesan, STATUS_PESAN } from '../data/feedback'
import useData from '../hooks/useData'
import useTunda from '../hooks/useTunda'
import { formatDateTime } from '../utils/formatters'

function Balas({ pesan, onTerkirim, onTutup }) {
  const [balasan, setBalasan] = useState(pesan.admin_reply || '')
  const [status, setStatus] = useState('REPLIED')
  const [galat, setGalat] = useState(null)
  const [mengirim, setMengirim] = useState(false)
  const kirim = async (e) => {
    e.preventDefault()
    setMengirim(true)
    try {
      await client.patch(`/feedback/admin/${pesan.id}`, { admin_reply: balasan.trim(), status })
      toast.success('Balasan terkirim')
      onTerkirim()
    } catch (err) {
      setGalat(extractError(err, 'Balasan belum terkirim. Coba lagi.'))
      setMengirim(false)
    }
  }
  return (
    <Modal judul={pesan.subject} keterangan={`${pesan.user_name}, ${pesan.user_email}, ${formatDateTime(pesan.created_at)}`} onTutup={onTutup} lebar="max-w-2xl">
      <p className="whitespace-pre-wrap">{pesan.message}</p>
      <form onSubmit={kirim} className="mt-6 space-y-4 border-t border-garis pt-5">
        <Field label={pesan.admin_reply ? 'Ubah balasan' : 'Balasan'}>{(a) => <textarea {...a} required rows={5} value={balasan} onChange={(e) => setBalasan(e.target.value)} className="isian" />}</Field>
        <Field label="Status setelah dikirim">{(a) => <select {...a} value={status} onChange={(e) => setStatus(e.target.value)} className="isian">{Object.entries(STATUS_PESAN).map(([nilai, s]) => <option key={nilai} value={nilai}>{s.label}</option>)}</select>}</Field>
        {galat && <p role="alert" className="text-bahaya">{galat}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onTutup} className="tombol tombol-biasa">Batal</button>
          <button type="submit" disabled={mengirim || !balasan.trim()} className="tombol tombol-utama">{mengirim ? 'Mengirim' : 'Kirim balasan'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function AdminFeedbackPage() {
  const [status, setStatus] = useState('')
  const [kata, setKata] = useState('')
  const [dibuka, setDibuka] = useState(null)
  const { data, galat, muat } = useData('/feedback/admin/all', { status: status || undefined, search: useTunda(kata.trim()) || undefined })
  const { data: jumlah, muat: muatJumlah } = useData('/feedback/admin/stats')
  const saringan = [['', 'Semua', 'total'], ['OPEN', 'Menunggu', 'open'], ['REPLIED', 'Dibalas', 'replied'], ['CLOSED', 'Selesai', 'closed']]
    .map(([nilai, label, kunci]) => ({ nilai, label: jumlah ? `${label} ${jumlah[kunci]}` : label }))
  return (
    <>
      <JudulHalaman judul="Pesan masuk" keterangan="Pertanyaan dan masalah dari pengguna." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Segmen label="Status pesan" pilihan={saringan} nilai={status} onPilih={setStatus} />
        <input type="search" aria-label="Cari pesan" placeholder="Cari judul, isi, atau pengirim" value={kata} onChange={(e) => setKata(e.target.value)} className="isian min-h-10 flex-1 basis-56 py-1.5" />
      </div>
      <Panel padat>
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {!data && !galat && <Rangka baris={6} />}
        {data?.items.length === 0 && <Kosong judul="Tidak ada pesan">Belum ada pesan dengan saringan ini.</Kosong>}
        {data?.items.map((p) => (
          <button key={p.id} type="button" onClick={() => setDibuka(p)} className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 border-b border-garis px-5 py-3.5 text-left last:border-0 hover:bg-cekung">
            <span className="flex-1 basis-60"><span className="block font-medium">{p.subject}</span><span className="text-sm text-redup">{labelPesan(p.category)} dari {p.user_name}</span></span>
            <span className="text-sm text-redup">{formatDateTime(p.created_at)}</span>
            <Status jenis={STATUS_PESAN[p.status].jenis}>{STATUS_PESAN[p.status].label}</Status>
          </button>
        ))}
      </Panel>
      {dibuka && <Balas pesan={dibuka} onTutup={() => setDibuka(null)} onTerkirim={() => { setDibuka(null); muat(); muatJumlah() }} />}
    </>
  )
}

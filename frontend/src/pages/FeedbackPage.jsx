import { useState } from 'react'
import toast from 'react-hot-toast'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { Field, Gagal, JudulHalaman, Kosong, Panel, Rangka, Status } from '../components/ui'
import { KATEGORI_PESAN, labelPesan, STATUS_PESAN } from '../data/feedback'
import useData from '../hooks/useData'
import { formatDateTime } from '../utils/formatters'

const KOSONG = { category: 'QUESTION', subject: '', message: '' }

function FormPesan({ onTerkirim }) {
  const [data, setData] = useState(KOSONG)
  const [galat, setGalat] = useState(null)
  const [mengirim, setMengirim] = useState(false)
  const isi = (kunci) => ({ value: data[kunci], onChange: (e) => setData({ ...data, [kunci]: e.target.value }), className: 'isian' })

  const kirim = async (e) => {
    e.preventDefault()
    setMengirim(true)
    setGalat(null)
    try {
      await client.post('/feedback', { ...data, subject: data.subject.trim(), message: data.message.trim() })
      setData(KOSONG)
      toast.success('Pesan terkirim')
      onTerkirim()
    } catch (err) {
      setGalat(extractError(err, 'Pesan belum terkirim. Coba lagi.'))
    }
    setMengirim(false)
  }

  return (
    <Panel judul="Tulis pesan">
      <form onSubmit={kirim} className="space-y-4">
        <Field label="Tentang apa?">{(a) => <select {...a} {...isi('category')}>{KATEGORI_PESAN.map((k) => <option key={k.nilai} value={k.nilai}>{k.label}</option>)}</select>}</Field>
        <Field label="Judul">{(a) => <input {...a} {...isi('subject')} required maxLength={200} pattern=".*\S.*" />}</Field>
        <Field label="Pesan" keterangan="Kalau ada yang tidak berjalan, tulis langkah terakhir sebelum masalah muncul.">{(a) => <textarea {...a} {...isi('message')} required rows={6} />}</Field>
        {galat && <p role="alert" className="text-bahaya">{galat}</p>}
        <button type="submit" disabled={mengirim} className="tombol tombol-utama">{mengirim ? 'Mengirim' : 'Kirim pesan'}</button>
      </form>
    </Panel>
  )
}

export default function FeedbackPage() {
  const { data, galat, muat } = useData('/feedback')
  return (
    <>
      <JudulHalaman judul="Bantuan & masukan" keterangan="Pesan dibaca admin FINORA. Balasannya muncul di halaman ini." />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.1fr]">
        <FormPesan onTerkirim={muat} />
        <Panel judul="Pesan Anda" padat>
          {galat && <Gagal pesan={galat} onUlang={muat} />}
          {!data && !galat && <Rangka baris={4} />}
          {data?.items.length === 0 && <Kosong judul="Belum ada pesan">Pertanyaan dan balasannya akan tersimpan di sini.</Kosong>}
          {data?.items.map((p) => (
            <details key={p.id} className="border-b border-garis last:border-0" open={p.status === 'REPLIED'}>
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-cekung [&::-webkit-details-marker]:hidden">
                <span className="flex-1 basis-48"><span className="block font-medium">{p.subject}</span><span className="text-sm text-redup">{labelPesan(p.category)}, {formatDateTime(p.created_at)}</span></span>
                <Status jenis={STATUS_PESAN[p.status].jenis}>{STATUS_PESAN[p.status].label}</Status>
              </summary>
              <div className="space-y-4 px-5 pb-5">
                <p className="whitespace-pre-wrap">{p.message}</p>
                {p.admin_reply && (
                  <div className="border-l-4 border-pandan bg-cekung px-4 py-3">
                    <p className="text-sm text-redup">Balasan {p.replied_by_name || 'admin'}, {formatDateTime(p.replied_at)}</p>
                    <p className="mt-1 whitespace-pre-wrap">{p.admin_reply}</p>
                  </div>
                )}
              </div>
            </details>
          ))}
        </Panel>
      </div>
    </>
  )
}

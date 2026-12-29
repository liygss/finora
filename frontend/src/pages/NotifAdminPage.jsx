import { useState } from 'react'
import toast from 'react-hot-toast'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { Field, Gagal, JudulHalaman, Panel, Rangka } from '../components/ui'
import { MENU } from '../data/menu'
import useData from '../hooks/useData'

const TUJUAN = MENU.flatMap((bagian) => bagian.items)
const KOSONG = { title: '', message: '', link: '' }

function Kirim({ pengguna }) {
  const [penerima, setPenerima] = useState('')
  const [data, setData] = useState(KOSONG)
  const [galat, setGalat] = useState(null)
  const [mengirim, setMengirim] = useState(false)
  const isi = (kunci) => ({ value: data[kunci], onChange: (e) => setData({ ...data, [kunci]: e.target.value }), className: 'isian' })
  const kirim = async (e) => {
    e.preventDefault()
    setMengirim(true)
    setGalat(null)
    try {
      await client.post('/notifications/send', { user_id: penerima, title: data.title.trim(), message: data.message.trim(), link: data.link || null, type: 'ADMIN' })
      toast.success('Notifikasi terkirim')
      setData(KOSONG)
    } catch (err) {
      setGalat(extractError(err, 'Notifikasi belum terkirim. Coba lagi.'))
    }
    setMengirim(false)
  }
  return (
    <form onSubmit={kirim} className="space-y-4">
      <Field label="Penerima">
        {(a) => <select {...a} required value={penerima} onChange={(e) => setPenerima(e.target.value)} className="isian"><option value="">Pilih pengguna</option>{pengguna.map((u) => <option key={u.id} value={u.id}>{u.full_name}, {u.email}</option>)}</select>}
      </Field>
      <Field label="Judul">{(a) => <input {...a} {...isi('title')} required maxLength={150} />}</Field>
      <Field label="Pesan">{(a) => <textarea {...a} {...isi('message')} required rows={4} />}</Field>
      <Field label="Halaman yang dibuka saat diklik" opsional>{(a) => <select {...a} {...isi('link')}><option value="">Tidak ada</option>{TUJUAN.map((t) => <option key={t.to} value={t.to}>{t.label}</option>)}</select>}</Field>
      {galat && <p role="alert" className="text-bahaya">{galat}</p>}
      <button type="submit" disabled={mengirim} className="tombol tombol-utama">{mengirim ? 'Mengirim' : 'Kirim'}</button>
    </form>
  )
}

function RingkasanBulanan({ pengguna }) {
  const [diproses, setDiproses] = useState(null)
  const [hasil, setHasil] = useState(null)
  const buat = async () => {
    let dibuat = 0
    let gagal = 0
    setHasil(null)
    for (const [i, u] of pengguna.entries()) {
      setDiproses(i + 1)
      try {
        const { data } = await client.post('/notifications/monthly', { user_id: u.id, year: null, month: null })
        if (data) dibuat++
      } catch {
        gagal++
      }
    }
    setDiproses(null)
    setHasil({ dibuat, gagal, dilewati: pengguna.length - dibuat - gagal })
  }
  return (
    <>
      <p className="text-redup">Kirim pendapatan, beban, dan laba bulan lalu ke semua pengguna. Yang sudah punya ringkasan atau tidak punya transaksi dilewati.</p>
      <button type="button" onClick={buat} disabled={diproses !== null} className="tombol tombol-biasa mt-4">{diproses ? `Memproses ${diproses} dari ${pengguna.length}` : 'Buat ringkasan bulan lalu'}</button>
      {hasil && <p role="status" className="mt-4">{hasil.dibuat} dibuat, {hasil.dilewati} dilewati{hasil.gagal > 0 && <span className="text-bahaya">, {hasil.gagal} gagal</span>}.</p>}
    </>
  )
}

export default function NotifAdminPage() {
  const { data: pengguna, galat, muat } = useData('/notifications/admin/users')
  return (
    <>
      <JudulHalaman judul="Kirim notifikasi" keterangan="Pesan muncul di lonceng pengguna." />
      {galat && <div className="panel"><Gagal pesan={galat} onUlang={muat} /></div>}
      {!pengguna && !galat && <div className="panel"><Rangka baris={6} /></div>}
      {pengguna && (
        <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Panel judul="Ke satu pengguna"><Kirim pengguna={pengguna} /></Panel>
          <Panel judul="Ringkasan bulanan"><RingkasanBulanan pengguna={pengguna} /></Panel>
        </div>
      )}
    </>
  )
}

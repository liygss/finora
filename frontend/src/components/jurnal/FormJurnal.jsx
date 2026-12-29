import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import client from '../../api/client'
import { extractError } from '../../api/extractError'
import { localDateStr } from '../../utils/formatters'
import PilihAkun from '../PilihAkun'
import { Field, InputNominal, Modal, Status, Uang } from '../ui'

const barisBaru = () => ({ id: crypto.randomUUID(), kode_akun: '', debit: '', kredit: '', keterangan: '' })
const KOLOM = 'md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_8.5rem_8.5rem_2.5rem]'

export default function FormJurnal({ akun, nomorBerikutnya, onTersimpan, onTutup }) {
  const [nomor, setNomor] = useState(nomorBerikutnya)
  const [tanggal, setTanggal] = useState(localDateStr(new Date()))
  const [deskripsi, setDeskripsi] = useState('')
  const [baris, setBaris] = useState(() => [barisBaru(), barisBaru()])
  const [galat, setGalat] = useState(null)
  const [menyimpan, setMenyimpan] = useState(false)

  const ubah = (id, isi) => setBaris(baris.map((b) => (b.id === id ? { ...b, ...isi } : b)))
  const total = (sisi) => baris.reduce((t, b) => t + (Number(b[sisi]) || 0), 0)
  const debit = total('debit')
  const kredit = total('kredit')
  const selisih = Math.abs(debit - kredit)
  const seimbang = debit > 0 && selisih < 0.01

  const simpan = async (e) => {
    e.preventDefault()
    if (!seimbang) return setGalat('Total debit dan kredit harus sama sebelum disimpan.')
    setMenyimpan(true)
    setGalat(null)
    try {
      const { data } = await client.post('/accounting/jurnal', {
        no_bukti: nomor,
        tanggal,
        deskripsi,
        detail: baris.map((b) => ({ kode_akun: b.kode_akun, debit: Number(b.debit) || 0, kredit: Number(b.kredit) || 0, keterangan: b.keterangan || null })),
      })
      onTersimpan(data)
    } catch (err) {
      setGalat(extractError(err, 'Jurnal belum bisa disimpan. Coba lagi.'))
      setMenyimpan(false)
    }
  }

  return (
    <Modal judul="Tulis jurnal" onTutup={onTutup} lebar="max-w-5xl">
      <form onSubmit={simpan}>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr] md:grid-cols-[12rem_12rem_1fr]">
          <Field label="Tanggal">{(a) => <input {...a} type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="isian" />}</Field>
          <Field label="Nomor bukti">{(a) => <input {...a} required value={nomor} onChange={(e) => setNomor(e.target.value)} className="isian font-mono text-sm!" />}</Field>
          <Field label="Keterangan transaksi" className="sm:col-span-2 md:col-span-1">{(a) => <input {...a} required value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="Penjualan tunai" className="isian" />}</Field>
        </div>

        <div className="mt-6">
          <div className={`hidden gap-2 pb-1.5 text-sm text-redup md:grid ${KOLOM}`}><span>Akun</span><span>Catatan baris</span><span className="text-right">Debit</span><span className="text-right">Kredit</span></div>
          {baris.map((b, i) => (
            <fieldset key={b.id} className={`grid grid-cols-2 gap-2 border-t border-garis py-3 md:border-0 md:py-1 ${KOLOM}`}>
              <legend className="sr-only">Baris {i + 1}</legend>
              <PilihAkun aria-label={`Akun baris ${i + 1}`} required akun={akun} nilai={b.kode_akun} onUbah={(kode_akun) => ubah(b.id, { kode_akun })} className="max-md:col-span-2" />
              <input aria-label={`Catatan baris ${i + 1}`} value={b.keterangan} onChange={(e) => ubah(b.id, { keterangan: e.target.value })} placeholder="Opsional" className="isian max-md:col-span-2" />
              <label><span className="text-sm text-redup md:sr-only">Debit</span><InputNominal awalan="" nilai={b.debit} onUbah={(debit) => ubah(b.id, { debit, kredit: '' })} /></label>
              <label><span className="text-sm text-redup md:sr-only">Kredit</span><InputNominal awalan="" nilai={b.kredit} onUbah={(kredit) => ubah(b.id, { kredit, debit: '' })} /></label>
              {baris.length > 2 && (
                <button type="button" onClick={() => setBaris(baris.filter((x) => x.id !== b.id))} aria-label={`Hapus baris ${i + 1}`} className="tombol-ikon max-md:col-span-2 max-md:w-full max-md:gap-2"><X size={18} /><span className="md:hidden">Hapus baris</span></button>
              )}
            </fieldset>
          ))}
          <button type="button" onClick={() => setBaris([...baris, barisBaru()])} className="tombol tombol-polos mt-1 -ml-3"><Plus size={18} /> Tambah baris</button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-2 border-y border-teks py-3">
          <span>Debit <Uang nilai={debit} className="ml-2 font-semibold" /></span>
          <span>Kredit <Uang nilai={kredit} className="ml-2 font-semibold" /></span>
          <span aria-live="polite" className="sm:ml-auto">
            {seimbang ? <Status jenis="baik">Seimbang</Status> : <Status jenis={debit + kredit > 0 ? 'perhatian' : 'netral'}>{debit + kredit > 0 ? <>Selisih <Uang nilai={selisih} /></> : 'Isi debit dan kredit'}</Status>}
          </span>
        </div>
        {galat && <p role="alert" className="mt-4 text-bahaya">{galat}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onTutup} className="tombol tombol-biasa">Batal</button>
          <button type="submit" disabled={menyimpan || !seimbang} className="tombol tombol-utama">{menyimpan ? 'Menyimpan' : 'Simpan jurnal'}</button>
        </div>
      </form>
    </Modal>
  )
}

import { Fragment, useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { Field, Gagal, JudulHalaman, Kosong, Modal, Panel, Rangka, Segmen, Uang } from '../components/ui'
import useAkun, { KATEGORI } from '../hooks/useAkun'
import useData from '../hooks/useData'

function FormAkun({ onTersimpan, onTutup }) {
  const [data, setData] = useState({ kode_akun: '', nama_akun: '', kategori: 'ASET', saldo_normal: 'DEBIT', sub_kategori: '' })
  const [galat, setGalat] = useState(null)
  const [menyimpan, setMenyimpan] = useState(false)
  const isi = (kunci) => ({ value: data[kunci], onChange: (e) => setData({ ...data, [kunci]: e.target.value }), className: 'isian' })
  const pilihKategori = (e) => {
    const { nilai, normal } = KATEGORI.find((k) => k.nilai === e.target.value)
    setData({ ...data, kategori: nilai, saldo_normal: normal })
  }

  const simpan = async (e) => {
    e.preventDefault()
    setMenyimpan(true)
    setGalat(null)
    try {
      const { data: akun } = await client.post('/accounting/akun', { ...data, sub_kategori: data.sub_kategori || null })
      onTersimpan(akun)
    } catch (err) {
      setGalat(extractError(err, 'Akun belum bisa disimpan. Coba lagi.'))
      setMenyimpan(false)
    }
  }

  return (
    <Modal judul="Tambah akun" onTutup={onTutup}>
      <form onSubmit={simpan} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
          <Field label="Kode">{(a) => <input {...a} {...isi('kode_akun')} required placeholder="1-1500" className="isian font-mono text-sm!" />}</Field>
          <Field label="Nama akun">{(a) => <input {...a} {...isi('nama_akun')} required placeholder="Kas kecil" />}</Field>
          <Field label="Kelompok">{(a) => <select {...a} value={data.kategori} onChange={pilihKategori} className="isian">{KATEGORI.map((k) => <option key={k.nilai} value={k.nilai}>{k.label}</option>)}</select>}</Field>
          <Field label="Bertambah di sisi" keterangan="Sudah disesuaikan dengan kelompoknya. Ubah untuk akun pengurang seperti akumulasi penyusutan.">
            {(a) => <select {...a} {...isi('saldo_normal')}><option value="DEBIT">Debit</option><option value="KREDIT">Kredit</option></select>}
          </Field>
        </div>
        <Field label="Subkelompok" opsional>{(a) => <input {...a} {...isi('sub_kategori')} placeholder="Aset lancar" />}</Field>
        {galat && <p role="alert" className="text-bahaya">{galat}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onTutup} className="tombol tombol-biasa">Batal</button>
          <button type="submit" disabled={menyimpan} className="tombol tombol-utama">{menyimpan ? 'Menyimpan' : 'Simpan akun'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function AkunPage() {
  const { akun, galat, muat } = useAkun()
  const { data: neraca, muat: muatSaldo } = useData('/accounting/laporan/neraca-saldo')
  const [kelompok, setKelompok] = useState('')
  const [kata, setKata] = useState('')
  const [tambah, setTambah] = useState(false)

  const saldo = Object.fromEntries((neraca?.baris ?? []).map((b) => [b.kode_akun, b]))
  const nilaiSaldo = (a) => {
    const { debit = 0, kredit = 0 } = saldo[a.kode_akun] ?? {}
    return a.saldo_normal === 'DEBIT' ? debit - kredit : kredit - debit
  }
  const cari = kata.trim().toLowerCase()
  const cocok = (akun ?? []).filter((a) => (!kelompok || a.kategori === kelompok) && (!cari || `${a.kode_akun} ${a.nama_akun}`.toLowerCase().includes(cari)))
  const tersimpan = (a) => {
    setTambah(false)
    toast.success(`Akun ${a.kode_akun} ditambahkan`)
    muat()
    muatSaldo()
  }

  return (
    <>
      <JudulHalaman judul="Daftar akun" keterangan="Tempat mengelompokkan setiap transaksi. Pilih akun untuk melihat riwayatnya.">
        <button type="button" onClick={() => setTambah(true)} className="tombol tombol-utama"><Plus size={18} /> Tambah akun</button>
      </JudulHalaman>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative flex-1 basis-56">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-redup" aria-hidden="true" />
          <input type="search" aria-label="Cari akun" value={kata} onChange={(e) => setKata(e.target.value)} placeholder="Cari kode atau nama" className="isian min-h-10 py-1.5 pl-10" />
        </label>
        <Segmen label="Kelompok akun" pilihan={[{ nilai: '', label: 'Semua' }, ...KATEGORI]} nilai={kelompok} onPilih={setKelompok} />
      </div>
      <Panel padat>
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {!akun && !galat && <Rangka baris={9} />}
        {akun && cocok.length === 0 && <Kosong judul={akun.length ? 'Tidak ada akun yang cocok' : 'Belum ada akun'}>{akun.length ? 'Coba kata lain atau pilih Semua.' : 'Tambahkan akun pertama, misalnya Kas.'}</Kosong>}
        {cocok.length > 0 && (
          <table className="tabel">
            <thead><tr><th>Kode</th><th className="w-full">Nama akun</th><th className="hidden @lg:table-cell">Bertambah di</th><th className="angka">Saldo</th></tr></thead>
            <tbody>
              {KATEGORI.map((k) => {
                const isi = cocok.filter((a) => a.kategori === k.nilai)
                return isi.length > 0 && (
                  <Fragment key={k.nilai}>
                    <tr className="bg-cekung"><th colSpan={4} scope="colgroup" className="border-garis! text-[15px]! font-semibold! text-teks!">{k.label}</th></tr>
                    {isi.map((a) => (
                      <tr key={a.id} className="hover:bg-cekung">
                        <td className="kode">{a.kode_akun}</td>
                        <td><Link to={`/buku-besar?akun=${encodeURIComponent(a.kode_akun)}`} className="hover:underline">{a.nama_akun}</Link></td>
                        <td className="hidden text-redup @lg:table-cell">{a.saldo_normal === 'DEBIT' ? 'Debit' : 'Kredit'}</td>
                        <td className="angka"><Uang nilai={nilaiSaldo(a)} kosong /></td>
                      </tr>
                    ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </Panel>
      {tambah && <FormAkun onTersimpan={tersimpan} onTutup={() => setTambah(false)} />}
    </>
  )
}

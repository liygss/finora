import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { Field, FieldSandi, Gagal, JudulHalaman, Kosong, Modal, Panel, Rangka, Segmen, Status } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import useData from '../hooks/useData'
import useTunda from '../hooks/useTunda'
import { formatNumber, waktuLalu } from '../utils/formatters'
import { sandiKuat, SYARAT_SANDI } from '../utils/sandi'

const PERAN = [['OWNER', 'Pemilik'], ['STAFF', 'Staf'], ['ADMIN', 'Admin']]
const PAKET = [['FREE', 'Gratis'], ['MAINTENANCE', 'Maintenance']]
const label = (daftar, nilai) => daftar.find(([n]) => n === nilai)?.[1] ?? nilai

function Pilihan({ judul, daftar, nilai, onUbah, keterangan, disabled }) {
  return (
    <Field label={judul} keterangan={keterangan}>
      {(a) => <select {...a} disabled={disabled} value={nilai} onChange={(e) => onUbah(e.target.value)} className="isian">{daftar.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select>}
    </Field>
  )
}

function FormPengguna({ pengguna, diriSendiri, onTersimpan, onTutup }) {
  const baru = !pengguna
  const [data, setData] = useState(pengguna
    ? { role: pengguna.role, plan: pengguna.plan, is_active: pengguna.is_active }
    : { full_name: '', email: '', password: '', company_name: '', role: 'OWNER', plan: 'FREE' })
  const [galat, setGalat] = useState(null)
  const [menyimpan, setMenyimpan] = useState(false)
  const isi = (kunci) => ({ value: data[kunci], onChange: (e) => setData({ ...data, [kunci]: e.target.value }) })

  const simpan = async (e) => {
    e.preventDefault()
    if (baru && !sandiKuat(data.password)) return setGalat(SYARAT_SANDI)
    setMenyimpan(true)
    setGalat(null)
    try {
      if (baru) await client.post('/admin/users', { ...data, company_name: data.company_name || null })
      else await client.patch(`/admin/users/${pengguna.id}`, data)
      toast.success(baru ? 'Pengguna dibuat' : 'Perubahan tersimpan')
      onTersimpan()
    } catch (err) {
      setGalat(extractError(err, 'Belum bisa disimpan. Coba lagi.'))
      setMenyimpan(false)
    }
  }

  return (
    <Modal judul={baru ? 'Tambah pengguna' : pengguna.full_name} keterangan={pengguna?.email} onTutup={onTutup}>
      <form onSubmit={simpan} className="space-y-4">
        {baru && (
          <>
            <Field label="Nama lengkap">{(a) => <input {...a} {...isi('full_name')} required className="isian" />}</Field>
            <Field label="Email">{(a) => <input {...a} {...isi('email')} type="email" required autoComplete="off" className="isian" />}</Field>
            <FieldSandi {...isi('password')} required autoComplete="new-password" keterangan={SYARAT_SANDI} />
            <Field label="Nama usaha" opsional>{(a) => <input {...a} {...isi('company_name')} className="isian" />}</Field>
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Pilihan judul="Peran" daftar={PERAN} nilai={data.role} onUbah={(role) => setData({ ...data, role })} disabled={diriSendiri} keterangan={diriSendiri ? 'Peran Anda sendiri tidak bisa diubah.' : undefined} />
          <Pilihan judul="Paket" daftar={PAKET} nilai={data.plan} onUbah={(plan) => setData({ ...data, plan })} />
        </div>
        {!baru && (
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={data.is_active} disabled={diriSendiri} onChange={(e) => setData({ ...data, is_active: e.target.checked })} className="mt-1 size-4.5 accent-pandan" />
            <span>Akun aktif<span className="block text-sm text-redup">Kalau dimatikan, pengguna tidak bisa masuk.</span></span>
          </label>
        )}
        {galat && <p role="alert" className="text-bahaya">{galat}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onTutup} className="tombol tombol-biasa">Batal</button>
          <button type="submit" disabled={menyimpan} className="tombol tombol-utama">{menyimpan ? 'Menyimpan' : 'Simpan'}</button>
        </div>
      </form>
    </Modal>
  )
}

function Angka({ data }) {
  const isi = [['Pengguna', data.total_users], ['Paket maintenance', data.maintenance_users], ['Baru minggu ini', data.new_this_week], ['Baru bulan ini', data.new_this_month], ['Email belum diverifikasi', data.unverified_users]]
  return (
    <dl className="panel mb-4 flex flex-wrap">
      {isi.map(([nama, nilai]) => <div key={nama} className="grow border-r border-b border-garis px-5 py-4"><dt className="text-sm text-redup">{nama}</dt><dd className="mt-1 font-mono text-2xl">{formatNumber(nilai)}</dd></div>)}
    </dl>
  )
}

function Kesehatan() {
  const { data, galat, memuat, muat } = useData('/admin/health')
  const seed = data?.seed_status
  const baris = data && [
    ['Database', data.database === 'connected'],
    ['Pencarian dokumen (Qdrant)', data.qdrant === 'connected'],
    ['Bahan bawaan asisten', seed?.completed === true, seed?.running ? 'Sedang dimuat' : seed?.error],
  ]
  return (
    <Panel judul="Kesehatan sistem" aksi={<button type="button" onClick={muat} disabled={memuat} className="tombol tombol-polos -mx-4 -my-1">Periksa lagi</button>} padat>
      {galat && <Gagal pesan={galat} onUlang={muat} />}
      {!data && !galat && <Rangka baris={3} />}
      {baris && <ul>{baris.map(([nama, sehat, info]) => <li key={nama} className="flex flex-wrap items-center justify-between gap-2 border-b border-garis px-5 py-3 last:border-0"><span>{nama}{info && <span className="block text-sm text-redup">{info}</span>}</span>{sehat ? <Status jenis="baik">Normal</Status> : <Status jenis={info === 'Sedang dimuat' ? 'netral' : 'bahaya'}>{info === 'Sedang dimuat' ? 'Memuat' : 'Bermasalah'}</Status>}</li>)}</ul>}
    </Panel>
  )
}

export default function AdminPage() {
  const { user } = useAuth()
  const [kata, setKata] = useState('')
  const [paket, setPaket] = useState('')
  const [dibuka, setDibuka] = useState(null)
  const { data: ringkasan, muat: muatRingkasan } = useData('/admin/summary')
  const { data: pengguna, galat, muat } = useData('/admin/users', { s: useTunda(kata.trim()) || undefined, plan: paket || undefined })
  const { data: pesan } = useData('/feedback/admin/stats')
  const terbanyak = Math.max(1, ...(ringkasan?.monthly_growth ?? []).map((b) => b.total))

  return (
    <>
      <JudulHalaman judul="Pengguna & sistem">
        <button type="button" onClick={() => setDibuka({ baru: true })} className="tombol tombol-utama"><Plus size={18} /> Tambah pengguna</button>
      </JudulHalaman>
      {pesan?.open > 0 && <p className="mb-4 border-l-4 border-kuning bg-kertas px-4 py-3">{pesan.open} pesan menunggu balasan. <Link to="/admin/feedback" className="tautan">Buka pesan masuk</Link></p>}
      {ringkasan && <Angka data={ringkasan} />}

      <Panel padat>
        <div className="flex flex-wrap gap-2 border-b border-garis p-4">
          <input type="search" aria-label="Cari pengguna" placeholder="Cari nama, email, atau usaha" value={kata} onChange={(e) => setKata(e.target.value)} className="isian min-h-10 flex-1 basis-56 py-1.5" />
          <Segmen label="Paket" pilihan={[{ nilai: '', label: 'Semua' }, ...PAKET.map(([nilai, l]) => ({ nilai, label: l }))]} nilai={paket} onPilih={setPaket} />
        </div>
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {!pengguna && !galat && <Rangka baris={6} />}
        {pengguna?.length === 0 && <Kosong judul="Tidak ada pengguna yang cocok" />}
        {pengguna?.length > 0 && (
          <table className="tabel">
            <thead><tr><th className="w-full">Pengguna</th><th className="hidden @2xl:table-cell">Usaha</th><th className="hidden @lg:table-cell">Peran</th><th className="hidden @lg:table-cell">Paket</th><th className="hidden @2xl:table-cell">Terakhir aktif</th><th><span className="sr-only">Aksi</span></th></tr></thead>
            <tbody>
              {pengguna.map((u) => (
                <tr key={u.id}>
                  <td><span className="font-medium">{u.full_name}</span>{!u.is_active && <span className="ml-2"><Status jenis="bahaya">Nonaktif</Status></span>}<span className="block text-sm break-all text-redup">{u.email}</span></td>
                  <td className="hidden min-w-36 @2xl:table-cell">{u.company_name || '-'}</td>
                  <td className="hidden @lg:table-cell">{label(PERAN, u.role)}</td>
                  <td className="hidden @lg:table-cell">{label(PAKET, u.plan)}</td>
                  <td className="hidden whitespace-nowrap text-redup @2xl:table-cell">{u.last_seen_at ? waktuLalu(u.last_seen_at) : 'Belum pernah'}</td>
                  <td><button type="button" onClick={() => setDibuka(u)} className="tautan">Kelola</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Kesehatan />
        {ringkasan && (
          <Panel judul="Jumlah pengguna per bulan" padat>
            <table className="tabel">
              <thead><tr><th>Bulan</th><th className="w-full"><span className="sr-only">Perbandingan</span></th><th className="angka">Gratis</th><th className="angka">Maintenance</th></tr></thead>
              <tbody>{ringkasan.monthly_growth.map((b) => <tr key={b.month}><td className="whitespace-nowrap">{b.label}</td><td className="align-middle"><span className="block h-1.5 bg-batang" style={{ width: `${(b.total / terbanyak) * 100}%` }} /></td><td className="angka">{b.free}</td><td className="angka">{b.maintenance}</td></tr>)}</tbody>
            </table>
          </Panel>
        )}
      </div>

      {dibuka && <FormPengguna pengguna={dibuka.baru ? null : dibuka} diriSendiri={dibuka.id === user.id} onTutup={() => setDibuka(null)} onTersimpan={() => { setDibuka(null); muat(); muatRingkasan() }} />}
    </>
  )
}

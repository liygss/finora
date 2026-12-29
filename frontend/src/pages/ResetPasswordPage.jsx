import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import client from '../api/client'
import { extractError } from '../api/extractError'
import AuthLayout from '../components/AuthLayout'
import { FieldSandi } from '../components/ui'
import { sandiKuat, SYARAT_SANDI } from '../utils/sandi'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [sandi, setSandi] = useState('')
  const [ulangi, setUlangi] = useState('')
  const [galat, setGalat] = useState({})
  const [keadaan, setKeadaan] = useState('isi')

  const simpan = async (e) => {
    e.preventDefault()
    if (!sandiKuat(sandi)) return setGalat({ sandi: SYARAT_SANDI })
    if (sandi !== ulangi) return setGalat({ ulangi: 'Belum sama dengan kata sandi di atas.' })
    setGalat({})
    setKeadaan('menyimpan')
    try {
      await client.post('/auth/reset-password', { token, password: sandi })
      setKeadaan('selesai')
    } catch (err) {
      setGalat({ umum: extractError(err, 'Kata sandi belum bisa diganti. Coba lagi.') })
      setKeadaan('isi')
    }
  }

  if (!token) {
    return (
      <AuthLayout judul="Tautan tidak lengkap" keterangan="Buka lagi tautan dari email, atau minta yang baru.">
        <Link to="/forgot-password" className="tombol tombol-utama">Minta tautan baru</Link>
      </AuthLayout>
    )
  }
  if (keadaan === 'selesai') {
    return (
      <AuthLayout judul="Kata sandi diganti" keterangan="Silakan masuk dengan kata sandi yang baru.">
        <Link to="/login" className="tombol tombol-utama">Masuk</Link>
      </AuthLayout>
    )
  }
  return (
    <AuthLayout judul="Kata sandi baru">
      <form onSubmit={simpan} className="space-y-5">
        {galat.umum && <p role="alert" className="border-l-4 border-bahaya bg-bahaya-lembut px-4 py-3 text-bahaya">{galat.umum}</p>}
        <FieldSandi label="Kata sandi baru" required autoComplete="new-password" value={sandi} onChange={(e) => setSandi(e.target.value)} keterangan={SYARAT_SANDI} galat={galat.sandi} />
        <FieldSandi label="Ulangi kata sandi" required autoComplete="new-password" value={ulangi} onChange={(e) => setUlangi(e.target.value)} galat={galat.ulangi} />
        <button type="submit" disabled={keadaan === 'menyimpan'} className="tombol tombol-utama min-h-12 w-full">{keadaan === 'menyimpan' ? 'Menyimpan' : 'Simpan kata sandi'}</button>
      </form>
    </AuthLayout>
  )
}

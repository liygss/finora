import { useState } from 'react'
import { Link } from 'react-router-dom'
import client from '../api/client'
import { extractError } from '../api/extractError'
import AuthLayout from '../components/AuthLayout'
import { Field } from '../components/ui'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [keadaan, setKeadaan] = useState('isi')
  const [galat, setGalat] = useState('')

  const kirim = async (e) => {
    e.preventDefault()
    setKeadaan('mengirim')
    setGalat('')
    try {
      await client.post('/auth/forgot-password', { email })
      setKeadaan('terkirim')
    } catch (err) {
      setGalat(extractError(err, 'Tautan belum bisa dikirim. Coba lagi.'))
      setKeadaan('isi')
    }
  }

  if (keadaan === 'terkirim') {
    return (
      <AuthLayout judul="Periksa email Anda" keterangan={`Kalau ${email} terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Periksa juga folder spam.`}>
        <Link to="/login" className="tombol tombol-biasa">Kembali ke halaman masuk</Link>
      </AuthLayout>
    )
  }
  return (
    <AuthLayout judul="Lupa kata sandi" keterangan="Tulis email akun Anda. Kami kirim tautan untuk membuat kata sandi baru.">
      <form onSubmit={kirim} className="space-y-5">
        <Field label="Email" galat={galat}>{(a) => <input {...a} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="isian" />}</Field>
        <button type="submit" disabled={keadaan === 'mengirim'} className="tombol tombol-utama min-h-12 w-full">{keadaan === 'mengirim' ? 'Mengirim' : 'Kirim tautan'}</button>
      </form>
      <Link to="/login" className="tautan mt-6 inline-block">Kembali ke halaman masuk</Link>
    </AuthLayout>
  )
}

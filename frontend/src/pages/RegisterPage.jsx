import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate } from 'react-router-dom'
import { extractError } from '../api/extractError'
import AuthLayout from '../components/AuthLayout'
import { Field, FieldSandi } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { sandiKuat, SYARAT_SANDI } from '../utils/sandi'

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState({ nama: '', email: '', sandi: '', usaha: '' })
  const [galat, setGalat] = useState('')
  const [galatSandi, setGalatSandi] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const isi = (kunci) => ({ value: data[kunci], onChange: (e) => setData({ ...data, [kunci]: e.target.value }) })

  const daftar = async (e) => {
    e.preventDefault()
    setGalat('')
    if (!sandiKuat(data.sandi)) return setGalatSandi(SYARAT_SANDI)
    setGalatSandi('')
    setSibuk(true)
    try {
      await register(data.email, data.sandi, data.nama, data.usaha || null, 'FREE')
      toast.success('Akun dibuat. Silakan masuk.')
      navigate('/login')
    } catch (err) {
      setGalat(extractError(err, 'Akun belum bisa dibuat. Coba lagi.'))
      setSibuk(false)
    }
  }

  return (
    <AuthLayout judul="Buat akun" keterangan="Setelah ini Anda mengisi data usaha dan memilih daftar akun.">
      <form onSubmit={daftar} className="space-y-5">
        {galat && <p role="alert" className="border-l-4 border-bahaya bg-bahaya-lembut px-4 py-3 text-bahaya">{galat}</p>}
        <Field label="Nama lengkap">{(a) => <input {...a} {...isi('nama')} required autoComplete="name" className="isian" />}</Field>
        <Field label="Email">{(a) => <input {...a} {...isi('email')} type="email" required autoComplete="email" className="isian" />}</Field>
        <FieldSandi {...isi('sandi')} required autoComplete="new-password" keterangan={SYARAT_SANDI} galat={galatSandi} />
        <Field label="Nama usaha" opsional>{(a) => <input {...a} {...isi('usaha')} autoComplete="organization" className="isian" />}</Field>
        <button type="submit" disabled={sibuk} className="tombol tombol-utama min-h-12 w-full">{sibuk ? 'Membuat akun' : 'Buat akun'}</button>
      </form>
      <p className="mt-6 text-redup">Sudah punya akun? <Link to="/login" className="tautan">Masuk</Link></p>
    </AuthLayout>
  )
}

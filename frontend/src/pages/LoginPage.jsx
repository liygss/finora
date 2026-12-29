import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { extractError } from '../api/extractError'
import AuthLayout from '../components/AuthLayout'
import { Field, FieldSandi } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [sandi, setSandi] = useState('')
  const [galat, setGalat] = useState('')
  const [sibuk, setSibuk] = useState(false)

  const masuk = async (e) => {
    e.preventDefault()
    setSibuk(true)
    setGalat('')
    try {
      await login(email, sandi)
      navigate('/dashboard')
    } catch (err) {
      setGalat(extractError(err, 'Belum bisa masuk. Coba lagi.'))
      setSibuk(false)
    }
  }

  return (
    <AuthLayout judul="Masuk" keterangan="Lanjutkan pembukuan Anda.">
      <form onSubmit={masuk} className="space-y-5">
        {galat && <p role="alert" className="border-l-4 border-bahaya bg-bahaya-lembut px-4 py-3 text-bahaya">{galat}</p>}
        <Field label="Email">{(a) => <input {...a} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="isian" />}</Field>
        <FieldSandi required autoComplete="current-password" value={sandi} onChange={(e) => setSandi(e.target.value)} />
        <button type="submit" disabled={sibuk} className="tombol tombol-utama min-h-12 w-full">{sibuk ? 'Memeriksa' : 'Masuk'}</button>
      </form>
      <div className="mt-6 flex flex-wrap justify-between gap-3">
        <Link to="/forgot-password" className="tautan">Lupa kata sandi</Link>
        <p className="text-redup">Belum punya akun? <Link to="/register" className="tautan">Daftar</Link></p>
      </div>
    </AuthLayout>
  )
}

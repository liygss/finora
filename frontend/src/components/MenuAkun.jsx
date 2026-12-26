import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, MessageSquareText, PlayCircle, Route } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import useTutupLuar from '../hooks/useTutupLuar'
import LogoutFeedbackModal from './LogoutFeedbackModal'

export default function MenuAkun({ onKeliling }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [terbuka, setTerbuka] = useState(false)
  const [keluar, setKeluar] = useState(false)
  const akar = useRef(null)
  const tutup = useCallback(() => setTerbuka(false), [])
  useTutupLuar(akar, terbuka, tutup)

  const pilih = (aksi) => () => { tutup(); aksi() }
  const kelasBaris = 'flex min-h-10 w-full items-center gap-3 px-4 text-left text-[15px] hover:bg-cekung'

  return (
    <div ref={akar} className="relative">
      <button
        type="button"
        aria-expanded={terbuka}
        aria-label="Menu akun"
        onClick={() => setTerbuka(!terbuka)}
        className="ml-1 flex size-9 items-center justify-center rounded-md bg-tinta font-medium text-white dark:bg-pandan"
      >
        {user?.full_name?.charAt(0)?.toUpperCase() || 'A'}
      </button>
      {terbuka && (
        <div className="panel absolute top-full right-0 z-50 mt-2 w-64 py-1.5 shadow-xl shadow-malam/15">
          <div className="border-b border-garis px-4 pt-1.5 pb-3">
            <p className="truncate font-semibold">{user?.full_name}</p>
            <p className="truncate text-sm text-redup">{user?.email}</p>
          </div>
          <button type="button" className={`${kelasBaris} mt-1.5`} onClick={pilih(() => navigate('/feedback'))}><MessageSquareText size={18} /> Bantuan & masukan</button>
          <button type="button" className={kelasBaris} onClick={pilih(onKeliling)}><Route size={18} /> Keliling aplikasi</button>
          <button type="button" className={kelasBaris} onClick={pilih(() => navigate('/demo'))}><PlayCircle size={18} /> Lihat contoh</button>
          <button type="button" className={`${kelasBaris} border-t border-garis text-bahaya`} onClick={pilih(() => setKeluar(true))}><LogOut size={18} /> Keluar</button>
        </div>
      )}
      {keluar && (
        <LogoutFeedbackModal onTutup={() => setKeluar(false)} onKeluar={async () => { await logout(); navigate('/login') }} />
      )}
    </div>
  )
}

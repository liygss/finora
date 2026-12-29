import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import client from '../api/client'
import { useAuth } from '../context/AuthContext'
import useTutupLuar from '../hooks/useTutupLuar'
import { waktuLalu } from '../utils/formatters'

const JEDA_CEK_MS = 60_000

export default function NotificationsDropdown() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [terbuka, setTerbuka] = useState(false)
  const [items, setItems] = useState([])
  const [belumDibaca, setBelumDibaca] = useState(0)
  const [keadaan, setKeadaan] = useState('memuat')
  const akar = useRef(null)
  const tutup = useCallback(() => setTerbuka(false), [])
  useTutupLuar(akar, terbuka, tutup)

  const muat = useCallback(async () => {
    try {
      const { data } = await client.get('/notifications')
      setItems(data.items || [])
      setBelumDibaca(data.unread_count ?? 0)
      setKeadaan('siap')
    } catch {
      setKeadaan('gagal')
    }
  }, [])

  useEffect(() => {
    if (!user) return undefined
    muat()
    const jadwal = setInterval(muat, JEDA_CEK_MS)
    return () => clearInterval(jadwal)
  }, [muat, user])

  const bacaSemua = async () => {
    await client.post('/notifications/read-all').catch(() => {})
    muat()
  }

  const buka = async (n) => {
    tutup()
    if (!n.is_read) await client.post(`/notifications/${n.id}/read`).catch(() => {})
    muat()
    if (n.link) navigate(n.link)
  }

  return (
    <div ref={akar} className="relative">
      <button
        type="button"
        data-tour="notifikasi"
        aria-expanded={terbuka}
        aria-label={belumDibaca ? `Notifikasi, ${belumDibaca} belum dibaca` : 'Notifikasi'}
        onClick={() => setTerbuka(!terbuka)}
        className="tombol-ikon relative"
      >
        <Bell size={19} />
        {belumDibaca > 0 && (
          <span className="absolute top-1 right-0.5 min-w-4.5 rounded-sm bg-kuning px-1 text-center font-mono text-[11px] leading-4.5 text-tinta">{belumDibaca > 9 ? '9+' : belumDibaca}</span>
        )}
      </button>
      {terbuka && (
        <div className="panel fixed inset-x-3 top-16 z-50 shadow-xl shadow-malam/15 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96">
          <div className="flex min-h-12 items-center justify-between border-b border-garis px-4">
            <p className="font-semibold">Notifikasi</p>
            {belumDibaca > 0 && <button type="button" className="tautan text-sm" onClick={bacaSemua}>Tandai semua dibaca</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && (
              <p className="px-4 py-8 text-center text-redup">
                {{ memuat: 'Memuat notifikasi', gagal: 'Notifikasi belum bisa dimuat.', siap: 'Belum ada notifikasi. Ringkasan bulanan dan pesan admin muncul di sini.' }[keadaan]}
              </p>
            )}
            {items.map((n) => (
              <button key={n.id} type="button" onClick={() => buka(n)} className="block w-full border-b border-garis px-4 py-3 text-left last:border-0 hover:bg-cekung">
                <span className="flex items-baseline justify-between gap-3">
                  <span className={n.is_read ? '' : 'font-semibold'}>{n.title}</span>
                  <span className="shrink-0 text-[13px] text-redup">{waktuLalu(n.created_at)}</span>
                </span>
                <span className="mt-0.5 block text-sm text-redup">{n.message}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

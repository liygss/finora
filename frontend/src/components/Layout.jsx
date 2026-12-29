import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Menu, MessageCircle, Search } from 'lucide-react'
import AskFinoraPanel from './AskFinoraPanel'
import CommandPalette from './CommandPalette'
import { Simbol } from './Logo'
import MenuAkun from './MenuAkun'
import NotificationsDropdown from './NotificationsDropdown'
import Sidebar from './Sidebar'
import ThemeToggle from './ThemeToggle'
import { Memuat } from './ui'

const GuidedTour = lazy(() => import('./GuidedTour'))

const KUNCI_PANEL = 'finora_asisten_terbuka'

export default function Layout() {
  const { pathname, search } = useLocation()
  const [menuTerbuka, setMenuTerbuka] = useState(false)
  const [cariTerbuka, setCariTerbuka] = useState(false)
  const [keliling, setKeliling] = useState(false)
  const [asistenTerbuka, setAsistenTerbuka] = useState(
    () => localStorage.getItem(KUNCI_PANEL) === 'true' && window.innerWidth >= 1280,
  )

  const aturAsisten = useCallback((terbuka) => {
    setAsistenTerbuka(terbuka)
    localStorage.setItem(KUNCI_PANEL, String(terbuka))
  }, [])

  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  useEffect(() => {
    if (search.includes('upload_id=')) aturAsisten(true)
  }, [search, aturAsisten])

  useEffect(() => {
    const buka = () => aturAsisten(true)
    const pintasan = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return
      e.preventDefault()
      setCariTerbuka((terbuka) => !terbuka)
    }
    window.addEventListener('open-chatbot', buka)
    window.addEventListener('keydown', pintasan)
    return () => {
      window.removeEventListener('open-chatbot', buka)
      window.removeEventListener('keydown', pintasan)
    }
  }, [aturAsisten])

  return (
    <div className="flex min-h-dvh">
      <a href="#isi" className="tombol tombol-utama fixed top-2 left-2 z-[70] -translate-y-20 focus:translate-y-0">Langsung ke isi</a>
      <Sidebar terbuka={menuTerbuka} onTutup={() => setMenuTerbuka(false)} />
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-1 border-b border-garis bg-dasar px-3 sm:px-6">
          <button type="button" className="tombol-ikon lg:hidden" onClick={() => setMenuTerbuka(true)} aria-label="Buka menu"><Menu size={21} /></button>
          <Link to="/dashboard" className="text-aksen lg:hidden" aria-label="FINORA, ke ringkasan"><Simbol /></Link>
          <button
            type="button"
            data-tour="cari"
            onClick={() => setCariTerbuka(true)}
            className="ml-auto flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-redup hover:text-teks sm:mr-auto sm:ml-0 sm:w-72 sm:border sm:border-garis-kuat sm:bg-kertas"
          >
            <Search size={18} /> <span className="max-sm:sr-only">Cari halaman</span>
            <kbd className="kode ml-auto hidden sm:inline">Ctrl K</kbd>
          </button>
          <ThemeToggle />
          <NotificationsDropdown />
          <button
            type="button"
            data-tour="asisten"
            aria-expanded={asistenTerbuka}
            aria-label="Asisten"
            onClick={() => aturAsisten(!asistenTerbuka)}
            className="tombol tombol-biasa px-2.5 aria-expanded:bg-tinta aria-expanded:text-white sm:px-4 dark:aria-expanded:bg-pandan"
          >
            <MessageCircle size={18} /> <span className="hidden sm:inline">Asisten</span>
          </button>
          <MenuAkun onKeliling={() => setKeliling(true)} />
        </header>
        <main id="isi" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8">
          <Suspense fallback={<Memuat />}><Outlet /></Suspense>
        </main>
      </div>
      <AskFinoraPanel terbuka={asistenTerbuka} onTutup={() => aturAsisten(false)} />
      {cariTerbuka && <CommandPalette onTutup={() => setCariTerbuka(false)} />}
      <Suspense fallback={null}>
        {keliling && <GuidedTour onTutup={() => setKeliling(false)} />}
      </Suspense>
    </div>
  )
}

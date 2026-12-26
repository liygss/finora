import { useEffect } from 'react'

export default function useTutupLuar(ref, terbuka, tutup) {
  useEffect(() => {
    if (!terbuka) return undefined
    const klik = (e) => { if (!ref.current?.contains(e.target)) tutup() }
    const tombol = (e) => { if (e.key === 'Escape') tutup() }
    document.addEventListener('mousedown', klik)
    document.addEventListener('keydown', tombol)
    return () => {
      document.removeEventListener('mousedown', klik)
      document.removeEventListener('keydown', tombol)
    }
  }, [ref, terbuka, tutup])
}

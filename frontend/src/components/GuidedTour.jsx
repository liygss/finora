import { useLayoutEffect, useState } from 'react'
import { tourSteps } from '../data/tourSteps'

export default function GuidedTour({ onTutup }) {
  const [langkah, setLangkah] = useState(0)
  const [kotak, setKotak] = useState(null)
  const { target, judul, isi } = tourSteps[langkah]
  const terakhir = langkah === tourSteps.length - 1

  useLayoutEffect(() => {
    const ukur = () => {
      const r = document.querySelector(target)?.getBoundingClientRect()
      setKotak(r?.width ? { top: r.top - 4, left: r.left - 4, width: r.width + 8, height: r.height + 8 } : null)
    }
    ukur()
    window.addEventListener('resize', ukur)
    return () => window.removeEventListener('resize', ukur)
  }, [target])

  return (
    <>
      {kotak && <div className="pointer-events-none fixed z-[60] rounded-md outline-3 outline-kuning transition-all" style={{ ...kotak, boxShadow: '0 0 0 100vmax rgb(12 21 17 / .55)' }} />}
      <div role="dialog" aria-label="Keliling aplikasi" className="fixed inset-x-4 bottom-4 z-[61] mx-auto max-w-sm rounded-lg border border-garis bg-kertas p-5">
        <p className="kode">{langkah + 1} / {tourSteps.length}</p>
        <h2 className="mt-1 text-lg font-semibold">{judul}</h2>
        <p className="mt-1 text-redup">{isi}</p>
        <div className="mt-4 flex justify-between gap-2">
          <button type="button" onClick={onTutup} className="tombol tombol-polos -ml-4">Tutup</button>
          <button type="button" autoFocus onClick={() => (terakhir ? onTutup() : setLangkah(langkah + 1))} className="tombol tombol-utama">{terakhir ? 'Selesai' : 'Berikutnya'}</button>
        </div>
      </div>
    </>
  )
}

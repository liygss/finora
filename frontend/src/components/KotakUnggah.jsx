import { useState } from 'react'
import { FileInput, LoaderCircle } from 'lucide-react'
import { extractError } from '../api/extractError'

const JENIS = ['.csv', '.xlsx', '.xls', '.pdf']
const MAKS_BYTE = 25 * 1024 * 1024

function periksa(file) {
  if (!JENIS.some((j) => file.name.toLowerCase().endsWith(j))) return `${file.name} tidak bisa dibaca. Pakai CSV, Excel, atau PDF.`
  if (file.size > MAKS_BYTE) return `${file.name} lebih dari 25 MB. Bagi menjadi beberapa berkas.`
  return null
}

export default function KotakUnggah({ onUnggah, onSelesai }) {
  const [diAtas, setDiAtas] = useState(false)
  const [mengunggah, setMengunggah] = useState(null)
  const [galat, setGalat] = useState(null)

  const terima = async (file) => {
    if (!file || mengunggah) return
    const masalah = periksa(file)
    setGalat(masalah)
    if (masalah) return
    setMengunggah(file.name)
    try {
      onSelesai(await onUnggah(file))
    } catch (err) {
      setGalat(extractError(err, `${file.name} belum bisa diunggah. Coba lagi.`))
    } finally {
      setMengunggah(null)
    }
  }

  return (
    <div>
      <label
        onDragOver={(e) => { e.preventDefault(); setDiAtas(true) }}
        onDragLeave={() => setDiAtas(false)}
        onDrop={(e) => { e.preventDefault(); setDiAtas(false); terima(e.dataTransfer.files[0]) }}
        className={`flex cursor-pointer flex-col items-start gap-5 rounded-lg border-2 border-dashed p-6 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-aksen sm:flex-row sm:items-center sm:p-8 ${diAtas ? 'border-aksen bg-aksen-lembut' : 'border-garis-kuat bg-kertas hover:border-aksen'}`}
      >
        {mengunggah ? <LoaderCircle size={32} className="shrink-0 animate-spin text-aksen" aria-hidden="true" /> : <FileInput size={32} strokeWidth={1.5} className="shrink-0 text-aksen" aria-hidden="true" />}
        <span className="flex-1" aria-live="polite">
          <span className="block text-lg font-semibold">{mengunggah ? `Mengunggah ${mengunggah}` : 'Tarik berkas ke sini'}</span>
          <span className="mt-0.5 block text-redup">CSV, Excel, atau PDF yang teksnya bisa disalin. Maksimal 25 MB.</span>
        </span>
        <span className="tombol tombol-utama">Pilih berkas</span>
        <input type="file" accept={JENIS.join(',')} disabled={Boolean(mengunggah)} className="sr-only" onChange={(e) => { terima(e.target.files[0]); e.target.value = '' }} />
      </label>
      {galat && <p role="alert" className="mt-3 border-l-4 border-bahaya bg-bahaya-lembut px-4 py-3 text-bahaya">{galat}</p>}
    </div>
  )
}

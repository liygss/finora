import { useEffect, useRef, useState } from 'react'
import client from '../api/client'
import AssistantChat from '../components/AssistantChat'
import Logo from '../components/Logo'
import LangkahUnggah from '../components/setup/LangkahUnggah'
import LangkahUsaha from '../components/setup/LangkahUsaha'
import ThemeToggle from '../components/ThemeToggle'
import { useAuth } from '../context/AuthContext'
import { useChatbotShared } from '../context/ChatbotContext'

const LANGKAH = [
  { nama: 'Usaha', judul: 'Kenalkan usaha Anda', keterangan: 'Nama usaha dan daftar akun dipakai di semua jurnal dan laporan.' },
  { nama: 'Transaksi pertama', judul: 'Coba catat satu transaksi', keterangan: 'Tulis seperti bercerita. Langkah ini boleh dilewati.' },
  { nama: 'Catatan lama', judul: 'Bawa catatan yang sudah ada', keterangan: 'Unggah mutasi atau rekap penjualan, periksa hasilnya, lalu simpan. Langkah ini boleh dilewati.' },
]

function LangkahChat({ onKembali, onLanjut }) {
  const { messages, reset } = useChatbotShared()
  return (
    <>
      <div className="panel h-[min(62dvh,640px)] overflow-hidden"><AssistantChat /></div>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <button type="button" onClick={onKembali} className="tombol tombol-biasa">Kembali</button>
        <div className="flex gap-2">
          {messages.length > 0 && <button type="button" onClick={reset} className="tombol tombol-polos">Mulai ulang</button>}
          <button type="button" onClick={onLanjut} className="tombol tombol-utama">Lanjut</button>
        </div>
      </div>
    </>
  )
}

export default function SetupPage() {
  const { logout, muatUlangUser } = useAuth()
  const [langkah, setLangkah] = useState(0)
  const judul = useRef(null)
  const sudahPindah = useRef(false)

  useEffect(() => {
    if (!sudahPindah.current) return
    window.scrollTo(0, 0)
    judul.current.focus({ preventScroll: true })
  }, [langkah])

  const pindah = (tujuan) => { sudahPindah.current = true; setLangkah(tujuan) }
  const selesai = async () => {
    await client.post('/setup/complete')
    await muatUlangUser()
  }

  return (
    <div className="min-h-dvh pb-16">
      <header className="di-tinta bg-tinta text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Logo diTinta ukuranMitra="h-[21px] sm:h-7" />
          <div className="flex items-center gap-1"><ThemeToggle className="tombol-ikon text-kelabu hover:bg-white/10 hover:text-white" /><button type="button" onClick={logout} className="tombol text-kelabu max-sm:px-2 hover:bg-white/10 hover:text-white">Keluar</button></div>
        </div>
        <ol className="mx-auto flex max-w-4xl gap-1 px-4 text-sm sm:px-6">
          {LANGKAH.map((l, i) => (
            <li key={l.nama} aria-current={i === langkah ? 'step' : undefined} className={`flex-1 border-t-4 pt-2.5 pb-3.5 ${i === langkah ? 'border-kuning font-semibold' : i < langkah ? 'border-[#2f9d78] text-kelabu' : 'border-white/20 text-kelabu'}`}>{l.nama}</li>
          ))}
        </ol>
      </header>
      <main className="mx-auto max-w-4xl px-4 pt-8 sm:px-6">
        <h1 ref={judul} tabIndex={-1} className="font-judul text-[28px] leading-tight font-medium outline-none sm:text-[38px]">{LANGKAH[langkah].judul}</h1>
        <p className="mt-2 mb-6 text-redup">{LANGKAH[langkah].keterangan}</p>
        {langkah === 0 && <LangkahUsaha onLanjut={() => pindah(1)} />}
        {langkah === 1 && <LangkahChat onKembali={() => pindah(0)} onLanjut={() => pindah(2)} />}
        {langkah === 2 && <LangkahUnggah onKembali={() => pindah(1)} onSelesai={selesai} />}
      </main>
    </div>
  )
}

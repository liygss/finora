import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { History, Maximize2, Minimize2, SquarePen, Trash2, X } from 'lucide-react'
import { useChatbotShared } from '../context/ChatbotContext'
import { waktuLalu } from '../utils/formatters'
import AssistantChat from './AssistantChat'
import { Kosong } from './ui'

const KUNCI_LEBAR = 'finora_asisten_lebar'
const LEBAR = { min: 340, awal: 400, maks: 640 }
const batasi = (nilai) => Math.min(Math.max(nilai, LEBAR.min), LEBAR.maks)

function Riwayat({ onPilih }) {
  const { conversations, loadConversation, deleteConversation } = useChatbotShared()
  if (conversations.length === 0) {
    return <Kosong judul="Belum ada riwayat">Percakapan tersimpan di peramban ini saat Anda memulai percakapan baru.</Kosong>
  }
  return (
    <ul className="h-full overflow-y-auto">
      {[...conversations].sort((a, b) => b.updatedAt - a.updatedAt).map((c) => (
        <li key={c.id} className="flex items-center border-b border-garis pr-2 hover:bg-cekung">
          <button type="button" onClick={() => { loadConversation(c.id); onPilih() }} className="flex-1 px-4 py-3 text-left">
            <span className="block truncate font-medium">{c.title}</span>
            <span className="text-sm text-redup">{waktuLalu(c.updatedAt)}</span>
          </button>
          <button type="button" className="tombol-ikon" onClick={() => deleteConversation(c.id)} aria-label={`Hapus percakapan ${c.title}`}><Trash2 size={16} /></button>
        </li>
      ))}
    </ul>
  )
}

export default function AskFinoraPanel({ terbuka, onTutup }) {
  const { messages, setMessages, setInput, send, reset, lastUploadId, setLastUploadId, startTaxConsultation } = useChatbotShared()
  const [searchParams, setSearchParams] = useSearchParams()
  const [lebar, setLebar] = useState(() => batasi(Number(localStorage.getItem(KUNCI_LEBAR)) || LEBAR.awal))
  const [penuh, setPenuh] = useState(false)
  const [riwayat, setRiwayat] = useState(false)
  const [sinyalFokus, setSinyalFokus] = useState(0)

  const uploadId = searchParams.get('upload_id')
  useEffect(() => {
    if (!uploadId) return
    if (uploadId !== lastUploadId) {
      setLastUploadId(uploadId)
      setMessages([...messages, { role: 'assistant', content: 'Berkas Anda siap ditanyakan. Coba tanya isi, total, atau akun terbesarnya. Data baru masuk jurnal setelah Anda menyimpannya.', time: '' }])
    }
    const sisa = new URLSearchParams(searchParams)
    sisa.delete('upload_id')
    setSearchParams(sisa, { replace: true })
    // Hanya dijalankan saat tautan membawa berkas baru.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadId])

  useEffect(() => {
    const buka = ({ detail }) => {
      setRiwayat(false)
      setSinyalFokus((n) => n + 1)
      if (detail?.taxConsult) startTaxConsultation()
      else if (detail?.prompt && detail.autoSend) send(detail.prompt)
      else if (detail?.prompt) setInput(detail.prompt)
    }
    window.addEventListener('open-chatbot', buka)
    return () => window.removeEventListener('open-chatbot', buka)
  }, [send, setInput, startTaxConsultation])

  useEffect(() => {
    if (!terbuka) return undefined
    const tombol = (e) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (penuh) setPenuh(false)
      else if (window.innerWidth < 1280) onTutup()
    }
    window.addEventListener('keydown', tombol)
    return () => window.removeEventListener('keydown', tombol)
  }, [terbuka, penuh, onTutup])

  const aturLebar = (nilai) => {
    const baru = batasi(nilai)
    setLebar(baru)
    localStorage.setItem(KUNCI_LEBAR, String(baru))
  }

  const tarik = (e) => {
    const awal = { x: e.clientX, lebar }
    const gerak = (ev) => aturLebar(awal.lebar + awal.x - ev.clientX)
    const lepas = () => window.removeEventListener('pointermove', gerak)
    e.preventDefault()
    window.addEventListener('pointermove', gerak)
    window.addEventListener('pointerup', lepas, { once: true })
  }

  const geserTombol = (e) => {
    if (e.key === 'ArrowLeft') aturLebar(lebar + 20)
    if (e.key === 'ArrowRight') aturLebar(lebar - 20)
  }

  if (!terbuka) return null

  return (
    <>
      {!penuh && <div className="fixed inset-0 z-40 hidden bg-malam/50 md:block xl:hidden" onClick={onTutup} />}
      <aside
        aria-label="Asisten"
        style={{ '--lebar': `${lebar}px` }}
        className={`flex flex-col border-garis bg-kertas ${
          penuh
            ? 'fixed inset-0 z-50'
            : 'fixed inset-y-0 right-0 z-50 w-full animate-masuk-kanan border-l md:w-(--lebar) xl:sticky xl:top-0 xl:z-20 xl:h-dvh xl:shrink-0 xl:animate-none'
        }`}
      >
        {!penuh && (
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Lebar panel asisten"
            aria-valuemin={LEBAR.min}
            aria-valuemax={LEBAR.maks}
            aria-valuenow={lebar}
            onPointerDown={tarik}
            onKeyDown={geserTombol}
            onDoubleClick={() => aturLebar(LEBAR.awal)}
            className="absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize touch-none hover:bg-aksen/30 md:block"
          />
        )}
        <header className="flex h-16 shrink-0 items-center gap-0.5 border-b border-garis pr-2 pl-4">
          <h2 className="mr-auto font-semibold">{riwayat ? 'Riwayat percakapan' : 'Asisten'}</h2>
          <button type="button" className="tombol-ikon" onClick={() => { reset(); setRiwayat(false); setSinyalFokus((n) => n + 1) }} title="Percakapan baru" aria-label="Percakapan baru"><SquarePen size={18} /></button>
          <button type="button" className="tombol-ikon aria-pressed:text-aksen" aria-pressed={riwayat} onClick={() => setRiwayat(!riwayat)} title="Riwayat" aria-label="Riwayat"><History size={18} /></button>
          <button type="button" className="tombol-ikon hidden md:inline-flex" onClick={() => setPenuh(!penuh)} title={penuh ? 'Kecilkan' : 'Layar penuh'} aria-label={penuh ? 'Kecilkan' : 'Layar penuh'}>{penuh ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>
          <button type="button" className="tombol-ikon" onClick={onTutup} title="Tutup" aria-label="Tutup asisten"><X size={20} /></button>
        </header>
        <div className="min-h-0 flex-1">
          {riwayat ? <Riwayat onPilih={() => setRiwayat(false)} /> : <AssistantChat sinyalFokus={sinyalFokus} />}
        </div>
      </aside>
    </>
  )
}

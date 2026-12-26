import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MessageCircle, Search } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { menuUntuk } from '../data/menu'
import { openChatbot } from '../utils/chatbotEvents'

export default function CommandPalette({ onTutup }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const dialog = useRef(null)
  const [kata, setKata] = useState('')
  const [pilihan, setPilihan] = useState(0)

  useLayoutEffect(() => {
    const elemen = dialog.current
    elemen.showModal()
    return () => elemen.close()
  }, [])

  const cari = kata.trim().toLowerCase()
  const hasil = menuUntuk(user)
    .flatMap((bagian) => bagian.items)
    .filter((item) => `${item.label} ${item.kata}`.toLowerCase().includes(cari))
  if (cari) hasil.push({ label: `Tanyakan "${kata.trim()}" ke asisten`, icon: MessageCircle, tanya: kata.trim() })

  const buka = (item) => {
    onTutup()
    if (item.tanya) openChatbot({ prompt: item.tanya, autoSend: true })
    else navigate(item.to)
  }

  const tombol = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setPilihan((i) => (i + 1) % hasil.length) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setPilihan((i) => (i - 1 + hasil.length) % hasil.length) }
    if (e.key === 'Enter' && hasil[pilihan]) { e.preventDefault(); buka(hasil[pilihan]) }
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Cari halaman"
      onCancel={(e) => { e.preventDefault(); onTutup() }}
      onMouseDown={(e) => { if (e.target === dialog.current) onTutup() }}
      className="mx-auto mt-[12vh] w-[calc(100%-32px)] max-w-lg rounded-lg bg-kertas p-0 text-teks backdrop:bg-malam/60"
    >
      <label className="flex items-center gap-3 border-b border-garis px-4">
        <Search size={19} className="shrink-0 text-redup" aria-hidden="true" />
        <input
          autoFocus
          value={kata}
          onChange={(e) => { setKata(e.target.value); setPilihan(0) }}
          onKeyDown={tombol}
          placeholder="Cari halaman atau tulis pertanyaan"
          aria-label="Cari halaman atau tulis pertanyaan"
          className="h-14 w-full bg-transparent text-base outline-none placeholder:text-redup"
        />
      </label>
      <ul className="max-h-80 overflow-y-auto py-1.5">
        {hasil.map((item, i) => (
          <li key={item.label}>
            <button
              type="button"
              onClick={() => buka(item)}
              onMouseMove={() => setPilihan(i)}
              className={`flex min-h-11 w-full items-center gap-3 px-4 text-left ${i === pilihan ? 'bg-aksen-lembut' : ''}`}
            >
              <item.icon size={18} className="shrink-0 text-redup" aria-hidden="true" /> {item.label}
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  )
}

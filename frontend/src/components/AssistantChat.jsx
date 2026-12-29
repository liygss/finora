import { useEffect, useRef } from 'react'
import { ArrowUp, FileText, LoaderCircle, Paperclip, X } from 'lucide-react'
import { useChatbotShared } from '../context/ChatbotContext'
import { renderMarkdown, RingkasanAngka, TombolSalin, UsulanBanyakJurnal, UsulanJurnal } from '../utils/chatRender'

const CONTOH = [
  'Jual beras 2 karung Rp 280.000 tunai',
  'Berapa laba saya bulan ini?',
  'Apa syarat omzet bebas pajak Rp500 juta?',
  'Bagaimana mencatat penyusutan etalase?',
]

function Lampiran({ nama, onHapus }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-sm border border-garis-kuat bg-kertas px-2.5 py-1.5 text-sm text-teks">
      <FileText size={15} className="shrink-0" aria-hidden="true" /> <span className="truncate">{nama}</span>
      {onHapus && <button type="button" onClick={onHapus} aria-label={`Lepas ${nama}`} className="-my-1 p-1"><X size={14} /></button>}
    </span>
  )
}

function Sumber({ daftar }) {
  const nama = [...new Set(daftar.map((s) => s.source_filename).filter(Boolean))]
  if (nama.length === 0) return null
  return <p className="text-[13px] text-redup">Sumber: {nama.map((n) => n.replace(/\.(md|pdf|csv|xlsx)$/, '').replace(/_/g, ' ')).join(', ')}</p>
}

function Pesan({ pesan, sibuk, onSimpan, onTolak, onSimpanBanyak, onLanjut }) {
  if (pesan.role === 'user') {
    return (
      <div className="ml-auto max-w-[88%] space-y-1.5 text-right">
        {pesan.files?.map((f) => <Lampiran key={f.filename} nama={f.filename} />)}
        {pesan.content && <p className="rounded-lg rounded-br-none bg-tinta px-3.5 py-2.5 text-left whitespace-pre-wrap text-white dark:bg-pandan">{pesan.content}</p>}
      </div>
    )
  }
  const { pph, ppn } = pesan.taxResult || {}
  const pphTerhitung = pph?.kelayakan === 'bisa'
  return (
    <div className="space-y-2.5">
      {pesan.content && renderMarkdown(pesan.content)}
      {pesan.transaction && <UsulanJurnal transaksi={pesan.transaction} sibuk={sibuk} onSimpan={onSimpan} onTolak={onTolak} />}
      {pesan.dataset && <UsulanBanyakJurnal dataset={pesan.dataset} sibuk={sibuk} onSimpan={onSimpanBanyak} />}
      {pesan.summary?.baris && <RingkasanAngka judul={pesan.summary.judul} baris={pesan.summary.baris} />}
      {(pphTerhitung || ppn) && (
        <RingkasanAngka
          judul="Hasil hitungan pajak"
          baris={[
            ...(pphTerhitung ? [{ label: 'Omzet kena pajak', nilai: pph.omzet_kena_pajak }, { label: 'PPh Final terutang', nilai: pph.pph_final_terutang }] : []),
            ...(ppn ? [{ label: 'PPN', nilai: ppn.ppn }] : []),
          ]}
        />
      )}
      {pesan.actions?.map((a) => (
        <button key={a.label} type="button" className="tombol tombol-biasa mr-2" onClick={() => onLanjut(a.prompt)}>{a.label}</button>
      ))}
      {pesan.sources?.length > 0 && <Sumber daftar={pesan.sources} />}
      <p className="flex items-center gap-1.5 text-[13px] text-redup">{pesan.time} {pesan.content && <TombolSalin teks={pesan.content} />}</p>
    </div>
  )
}

export default function AssistantChat({ sinyalFokus = 0 }) {
  const {
    messages, input, setInput, loading, send, sendFollowUp, followUpSuggestions,
    confirmTransaction, rejectTransaction, createDataset, commitUpload, lastUploadId,
    pendingFile, setPendingFile, removePendingFile, taxConsult, startTaxConsultation, cancelTaxConsultation,
  } = useChatbotShared()
  const gulungan = useRef(null)
  const kotak = useRef(null)
  const berkas = useRef(null)

  useEffect(() => {
    gulungan.current.scrollTop = gulungan.current.scrollHeight
  }, [messages, loading])

  useEffect(() => { kotak.current.focus({ preventScroll: true }) }, [sinyalFokus])

  const isi = (teks) => { setInput(teks); kotak.current.focus() }
  const lanjut = (teks) => (taxConsult?.active ? sendFollowUp(teks) : isi(teks))

  return (
    <div className="flex h-full flex-col bg-kertas">
      {taxConsult?.active && (
        <p className="flex items-center justify-between gap-3 border-b border-garis bg-aksen-lembut px-4 py-2 text-sm text-aksen">
          Konsultasi pajak <button type="button" onClick={cancelTaxConsultation} className="tautan">Selesai</button>
        </p>
      )}
      <div ref={gulungan} className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto max-w-2xl space-y-6 text-[15px] leading-relaxed" aria-live="polite">
          {messages.length === 0 && (
            <div>
              <p className="text-lg font-semibold">Tulis transaksi atau pertanyaan.</p>
              <p className="mt-1 text-redup">Transaksi yang Anda tulis akan disusun jadi jurnal untuk diperiksa dulu. Tidak ada yang tersimpan sebelum Anda setuju.</p>
              <ul className="mt-5 border-t border-garis">
                {CONTOH.map((c) => (
                  <li key={c}><button type="button" onClick={() => isi(c)} className="min-h-11 w-full border-b border-garis py-2 text-left hover:text-aksen">{c}</button></li>
                ))}
                <li><button type="button" onClick={startTaxConsultation} className="min-h-11 w-full border-b border-garis py-2 text-left hover:text-aksen">Mulai konsultasi pajak</button></li>
              </ul>
            </div>
          )}
          {messages.map((m, i) => (
            <Pesan
              key={i}
              pesan={m}
              sibuk={loading}
              onSimpan={confirmTransaction}
              onTolak={rejectTransaction}
              onSimpanBanyak={createDataset}
              onLanjut={lanjut}
            />
          ))}
          {loading && <p role="status" className="flex items-center gap-2 text-redup"><LoaderCircle size={16} className="animate-spin" /> Sedang menyusun jawaban</p>}
          {!loading && (followUpSuggestions.length > 0 || lastUploadId) && (
            <div className="flex flex-wrap gap-2">
              {lastUploadId && <button type="button" onClick={() => commitUpload(lastUploadId)} className="tombol tombol-utama">Simpan berkas ke jurnal</button>}
              {followUpSuggestions.map((s) => (
                <button key={s.text} type="button" onClick={() => sendFollowUp(s.text)} className="tombol tombol-biasa text-left whitespace-normal">{s.text}</button>
              ))}
            </div>
          )}
        </div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send() }} className="border-t border-garis p-3">
        <div className="mx-auto max-w-2xl">
          {pendingFile && <div className="mb-2"><Lampiran nama={pendingFile.name} onHapus={removePendingFile} /></div>}
          <div className="flex items-end gap-1 rounded-md border border-garis-kuat p-1 focus-within:border-aksen focus-within:outline-2 focus-within:outline-aksen">
            <input ref={berkas} type="file" hidden accept=".csv,.xlsx,.xls,.pdf" onChange={(e) => { if (e.target.files[0]) setPendingFile(e.target.files[0]); e.target.value = '' }} />
            <button type="button" className="tombol-ikon" disabled={loading} onClick={() => berkas.current.click()} title="Lampirkan CSV, Excel, atau PDF" aria-label="Lampirkan CSV, Excel, atau PDF"><Paperclip size={18} /></button>
            <textarea
              ref={kotak}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                e.preventDefault()
                send()
              }}
              placeholder={pendingFile ? 'Apa yang ingin ditanyakan?' : 'Tulis transaksi atau pertanyaan'}
              aria-label="Pesan untuk asisten"
              className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-redup"
            />
            <button type="submit" disabled={loading || (!input.trim() && !pendingFile)} aria-label="Kirim" className="tombol tombol-utama size-10 px-0"><ArrowUp size={18} /></button>
          </div>
          <p className="mt-2 text-[13px] text-redup">Jawaban bisa keliru. Periksa angka pajak sebelum dilaporkan.</p>
        </div>
      </form>
    </div>
  )
}

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Status, Uang } from '../components/ui'

function sebaris(teks) {
  return teks.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/).map((potongan, i) => {
    if (/^\*\*.+\*\*$/.test(potongan)) return <strong key={i} className="font-semibold">{potongan.slice(2, -2)}</strong>
    if (/^\*.+\*$/.test(potongan)) return <em key={i}>{potongan.slice(1, -1)}</em>
    if (/^`.+`$/.test(potongan)) return <code key={i} className="font-mono text-[.87em]">{potongan.slice(1, -1)}</code>
    return potongan
  })
}

const selBaris = (baris) => baris.trim().replace(/^\||\|$/g, '').split('|').map((s) => s.trim())
const berupaAngka = (sel) => /^-?(Rp\s?)?[\d.,()%-]+$/.test(sel)

function Tabel({ baris }) {
  const [kepala, ...isi] = baris.filter((b) => !/^[\s|:-]+$/.test(b)).map(selBaris)
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="tabel text-sm">
        <thead><tr>{kepala.map((h, i) => <th key={i}>{sebaris(h)}</th>)}</tr></thead>
        <tbody>
          {isi.map((sel, i) => (
            <tr key={i}>{sel.map((s, j) => <td key={j} className={berupaAngka(s) ? 'angka' : ''}>{sebaris(s)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const jenisBaris = (baris) => {
  if (baris.startsWith('```')) return 'kode'
  if (baris.trim().startsWith('|')) return 'tabel'
  if (/^\s*[-•*]\s+/.test(baris)) return 'butir'
  if (/^\s*\d+\.\s+/.test(baris)) return 'nomor'
  if (/^#{1,6}\s/.test(baris)) return 'judul'
  return baris.trim() ? 'paragraf' : 'kosong'
}

export function renderMarkdown(teks) {
  const baris = teks.split('\n')
  const hasil = []
  for (let i = 0; i < baris.length; i++) {
    const jenis = jenisBaris(baris[i])
    if (jenis === 'kosong') continue
    if (jenis === 'judul') {
      hasil.push(<p key={i} className="pt-1 font-semibold">{sebaris(baris[i].replace(/^#+\s/, ''))}</p>)
      continue
    }
    if (jenis === 'paragraf') {
      hasil.push(<p key={i}>{sebaris(baris[i].replace(/^>\s/, ''))}</p>)
      continue
    }
    const awal = i
    if (jenis === 'kode') {
      while (i + 1 < baris.length && !baris[i + 1].startsWith('```')) i++
      hasil.push(<pre key={awal} className="overflow-x-auto bg-cekung p-3 font-mono text-[13px]">{baris.slice(awal + 1, i + 1).join('\n')}</pre>)
      i++
      continue
    }
    while (i + 1 < baris.length && jenisBaris(baris[i + 1]) === jenis) i++
    const kelompok = baris.slice(awal, i + 1)
    if (jenis === 'tabel') {
      hasil.push(<Tabel key={awal} baris={kelompok} />)
      continue
    }
    const Daftar = jenis === 'nomor' ? 'ol' : 'ul'
    hasil.push(
      <Daftar key={awal} className={`space-y-1 pl-5 ${jenis === 'nomor' ? 'list-decimal' : 'list-disc'}`}>
        {kelompok.map((b, j) => <li key={j}>{sebaris(b.replace(/^\s*([-•*]|\d+\.)\s+/, ''))}</li>)}
      </Daftar>,
    )
  }
  return hasil
}

export function TombolSalin({ teks }) {
  const [tersalin, setTersalin] = useState(false)
  const salin = async () => {
    await navigator.clipboard.writeText(teks)
    setTersalin(true)
    setTimeout(() => setTersalin(false), 2000)
  }
  const label = tersalin ? 'Tersalin' : 'Salin jawaban'
  return (
    <button type="button" onClick={salin} title={label} aria-label={label} className="flex size-7 items-center justify-center rounded-sm hover:bg-teks/8 hover:text-teks">
      {tersalin ? <Check size={14} /> : <Copy size={14} />}
    </button>
  )
}

export function UsulanJurnal({ transaksi, onSimpan, onTolak, sibuk }) {
  const { deskripsi, tanggal, detail, status } = transaksi
  const jumlah = (sisi) => detail.reduce((total, d) => total + (d[sisi] || 0), 0)
  const seimbang = jumlah('debit') === jumlah('kredit')
  return (
    <div className="border border-garis bg-kertas">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-teks px-3 py-2.5">
        <p className="font-semibold">{deskripsi}</p>
        <span className="kode">{tanggal}</span>
      </div>
      <table className="w-full text-sm">
        <thead><tr className="text-[13px] text-redup"><th className="px-3 py-1.5 text-left font-normal">Akun</th><th className="text-right font-normal">Debit</th><th className="px-3 text-right font-normal">Kredit</th></tr></thead>
        <tbody>
          {detail.map((d, i) => (
            <tr key={i} className="border-t border-garis">
              <td className={`py-1.5 pr-2 ${d.kredit > 0 ? 'pl-7' : 'pl-3'}`}>{d.nama_akun}</td>
              <td className="text-right"><Uang nilai={d.debit} kosong /></td>
              <td className="px-3 text-right"><Uang nilai={d.kredit} kosong /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-2 border-t border-garis p-3">
        {status === 'saved' && <Status jenis="baik">Tersimpan di jurnal</Status>}
        {status === 'rejected' && <Status>Tidak disimpan</Status>}
        {status === 'ready' && (
          <>
            <button type="button" disabled={sibuk || !seimbang} onClick={() => onSimpan(transaksi)} className="tombol tombol-utama">Simpan jurnal</button>
            <button type="button" disabled={sibuk} onClick={() => onTolak(transaksi)} className="tombol tombol-polos">Batal</button>
            {!seimbang && <p className="text-sm text-bahaya">Debit dan kredit belum sama. Tulis koreksinya di kotak pesan.</p>}
          </>
        )}
      </div>
    </div>
  )
}

export function UsulanBanyakJurnal({ dataset, onSimpan, sibuk }) {
  return (
    <div className="border border-garis bg-kertas">
      <ul className="max-h-72 overflow-y-auto">
        {dataset.items.map((item, i) => (
          <li key={i} className="flex items-baseline justify-between gap-3 border-b border-garis px-3 py-2 text-sm">
            <span>{item.deskripsi}<span className="kode block">{item.tanggal}</span></span>
            <Uang nilai={item.detail.reduce((t, d) => t + (d.debit || 0), 0)} />
          </li>
        ))}
      </ul>
      <div className="p-3">
        {dataset.status === 'saved'
          ? <Status jenis="baik">{dataset.items.length} jurnal tersimpan</Status>
          : <button type="button" disabled={sibuk} onClick={() => onSimpan(dataset.items)} className="tombol tombol-utama">Simpan {dataset.items.length} jurnal</button>}
      </div>
    </div>
  )
}

export function RingkasanAngka({ judul, baris }) {
  return (
    <div className="border border-garis bg-kertas px-3 py-2.5 text-sm">
      <p className="mb-1 font-semibold">{judul}</p>
      <dl>
        {baris.map((b) => (
          <div key={b.label} className="flex items-baseline justify-between gap-3 border-t border-garis py-1.5">
            <dt className="text-redup">{b.label}</dt>
            <dd><Uang nilai={b.nilai} /></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

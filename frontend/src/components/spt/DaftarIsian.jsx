import { Plus, Trash2 } from 'lucide-react'
import { Field, FieldNominal } from '../ui'

function Isian({ kolom, nilai, onUbah }) {
  if (kolom.jenis === 'nominal') return <FieldNominal label={kolom.label} nilai={nilai} onUbah={(v) => onUbah(Number(v) || 0)} />
  return (
    <Field label={kolom.label} opsional={kolom.opsional}>
      {(a) => (kolom.pilihan
        ? <select {...a} value={nilai} onChange={(e) => onUbah(e.target.value)} className="isian">{kolom.pilihan.map((p) => <option key={p.nilai} value={p.nilai}>{p.label}</option>)}</select>
        : <input {...a} type={kolom.jenis ?? 'text'} placeholder={kolom.contoh} value={nilai || ''} onChange={(e) => onUbah(kolom.jenis === 'number' ? Number(e.target.value) || 0 : e.target.value)} className="isian" />)}
    </Field>
  )
}

export default function DaftarIsian({ judul, keterangan, tombol, items, kolom, awal, onUbah }) {
  const ubah = (i, kunci, nilai) => onUbah(items.map((it, j) => (j === i ? { ...it, [kunci]: nilai } : it)))
  return (
    <section className="border-t border-garis pt-6">
      <h3 className="font-semibold">{judul}</h3>
      {keterangan && <p className="mt-0.5 max-w-2xl text-redup">{keterangan}</p>}
      {items.map((it, i) => (
        <fieldset key={i} className="mt-4 border-l-2 border-garis-kuat pl-4 sm:pl-5">
          <legend className="sr-only">{judul} {i + 1}</legend>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {kolom.map((k) => <Isian key={k.kunci} kolom={k} nilai={it[k.kunci]} onUbah={(v) => ubah(i, k.kunci, v)} />)}
          </div>
          <button type="button" onClick={() => onUbah(items.filter((_, j) => j !== i))} className="tombol tombol-polos mt-2 -ml-4 text-bahaya"><Trash2 size={17} /> Hapus</button>
        </fieldset>
      ))}
      <button type="button" onClick={() => onUbah([...items, { ...awal }])} className="tombol tombol-biasa mt-4"><Plus size={18} /> {tombol}</button>
    </section>
  )
}

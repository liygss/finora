import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import client from '../../api/client'
import { extractError } from '../../api/extractError'
import { KATEGORI, labelKategori } from '../../hooks/useAkun'
import useData from '../../hooks/useData'
import { Field, Gagal, Modal, Panel, Rangka } from '../ui'

const BENTUK = [['UMKM', 'Usaha mikro, kecil, atau menengah'], ['PERORANGAN', 'Usaha perorangan'], ['CV', 'CV'], ['PT', 'PT']]
const AKUN_KOSONG = { kode_akun: '', nama_akun: '', kategori: 'ASET', saldo_normal: 'DEBIT', sub_kategori: '' }

function Opsi({ nilai, dipilih, onPilih, judul, children, aksi }) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5 border-b border-garis px-5 py-4 last:border-0 has-checked:bg-aksen-lembut">
      <label className="flex flex-1 basis-64 cursor-pointer items-start gap-3">
        <input type="radio" name="daftar-akun" value={nilai} checked={dipilih} onChange={() => onPilih(nilai)} className="mt-1 size-4.5 shrink-0 accent-pandan" />
        <span><span className="block font-semibold">{judul}</span><span className="block text-redup">{children}</span></span>
      </label>
      {aksi}
    </div>
  )
}

function DaftarAkunTemplate({ template, onTutup }) {
  return (
    <Modal judul={`Akun untuk ${template.name.toLowerCase()}`} keterangan={`${template.account_count} akun`} onTutup={onTutup} lebar="max-w-2xl">
      <table className="tabel">
        <thead><tr><th>Kode</th><th className="w-full">Nama akun</th><th className="hidden sm:table-cell">Kelompok</th></tr></thead>
        <tbody>{template.accounts.map((a) => <tr key={a.kode_akun}><td className="kode whitespace-nowrap">{a.kode_akun}</td><td>{a.nama_akun}</td><td className="hidden sm:table-cell">{labelKategori(a.kategori)}</td></tr>)}</tbody>
      </table>
    </Modal>
  )
}

function AkunSendiri({ akun, onUbah }) {
  const ubah = (urutan, perubahan) => onUbah(akun.map((a, i) => (i === urutan ? { ...a, ...perubahan } : a)))
  return (
    <div className="space-y-4 border-t border-garis p-5">
      {akun.map((a, i) => (
        <fieldset key={i} className="grid grid-cols-[6.5rem_1fr_auto] items-end gap-2 border-b border-garis pb-4 sm:grid-cols-[7rem_1fr_9rem_7rem_auto]">
          <legend className="sr-only">Akun ke-{i + 1}</legend>
          <Field label="Kode">{(p) => <input {...p} required value={a.kode_akun} onChange={(e) => ubah(i, { kode_akun: e.target.value })} placeholder="1-1100" className="isian font-mono text-sm!" />}</Field>
          <Field label="Nama akun">{(p) => <input {...p} required value={a.nama_akun} onChange={(e) => ubah(i, { nama_akun: e.target.value })} placeholder="Kas" className="isian" />}</Field>
          <button type="button" onClick={() => onUbah(akun.filter((_, j) => j !== i))} disabled={akun.length <= 2} className="tombol-ikon mb-0.5 sm:order-last" aria-label={`Hapus akun ke-${i + 1}`}><Trash2 size={18} /></button>
          <div className="col-span-3 grid grid-cols-2 gap-2 sm:contents">
            <Field label="Kelompok">{(p) => <select {...p} value={a.kategori} onChange={(e) => ubah(i, { kategori: e.target.value, saldo_normal: KATEGORI.find((k) => k.nilai === e.target.value).normal })} className="isian">{KATEGORI.map((k) => <option key={k.nilai} value={k.nilai}>{k.label}</option>)}</select>}</Field>
            <Field label="Bertambah di">{(p) => <select {...p} value={a.saldo_normal} onChange={(e) => ubah(i, { saldo_normal: e.target.value })} className="isian"><option value="DEBIT">Debit</option><option value="KREDIT">Kredit</option></select>}</Field>
          </div>
        </fieldset>
      ))}
      <button type="button" onClick={() => onUbah([...akun, AKUN_KOSONG])} className="tombol tombol-biasa"><Plus size={18} /> Tambah baris</button>
    </div>
  )
}

export default function LangkahUsaha({ onLanjut }) {
  const { data: template, galat: galatTemplate, muat } = useData('/setup/coa-templates')
  const [usaha, setUsaha] = useState({ company_name: '', business_type: 'UMKM', business_field: '', address: '' })
  const [pilihan, setPilihan] = useState('perdagangan')
  const [akunSendiri, setAkunSendiri] = useState([AKUN_KOSONG, AKUN_KOSONG])
  const [dilihat, setDilihat] = useState(null)
  const [galat, setGalat] = useState(null)
  const [menyimpan, setMenyimpan] = useState(false)
  const isi = (kunci) => ({ value: usaha[kunci], onChange: (e) => setUsaha({ ...usaha, [kunci]: e.target.value }), className: 'isian' })

  const simpan = async (e) => {
    e.preventDefault()
    setMenyimpan(true)
    setGalat(null)
    try {
      await client.post('/setup/company', { ...usaha, company_name: usaha.company_name.trim() })
      if (pilihan === 'sendiri') await client.post('/setup/coa/custom', { accounts: akunSendiri })
      else if (pilihan) await client.post('/setup/coa/apply-template', { template_id: pilihan })
      onLanjut()
    } catch (err) {
      setGalat(extractError(err, 'Data usaha belum bisa disimpan. Coba lagi.'))
      setMenyimpan(false)
    }
  }

  return (
    <form onSubmit={simpan} className="space-y-4">
      <Panel judul="Data usaha">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama usaha" className="sm:col-span-2">{(a) => <input {...a} {...isi('company_name')} required pattern=".*\S.*" autoComplete="organization" />}</Field>
          <Field label="Bentuk usaha">{(a) => <select {...a} {...isi('business_type')}>{BENTUK.map(([nilai, label]) => <option key={nilai} value={nilai}>{label}</option>)}</select>}</Field>
          <Field label="Bidang usaha" opsional>{(a) => <input {...a} {...isi('business_field')} placeholder="Toko kelontong" />}</Field>
          <Field label="Alamat" opsional className="sm:col-span-2">{(a) => <input {...a} {...isi('address')} autoComplete="street-address" />}</Field>
        </div>
      </Panel>

      <Panel judul="Daftar akun" keterangan="Akun adalah wadah untuk mengelompokkan uang. Bisa ditambah kapan saja." padat>
        {galatTemplate && <Gagal pesan={galatTemplate} onUlang={muat} />}
        {!template && !galatTemplate && <Rangka baris={4} />}
        {template && (
          <div role="radiogroup" aria-label="Daftar akun">
            {template.map((t) => (
              <Opsi key={t.id} nilai={t.id} judul={t.name} dipilih={pilihan === t.id} onPilih={setPilihan} aksi={<button type="button" onClick={() => setDilihat(t)} className="tautan max-sm:ml-7.5">Lihat {t.account_count} akun</button>}>{t.description}</Opsi>
            ))}
            <Opsi nilai="sendiri" judul="Susun sendiri" dipilih={pilihan === 'sendiri'} onPilih={setPilihan}>Kalau Anda sudah punya kode akun sendiri.</Opsi>
            <Opsi nilai="" judul="Pakai akun dasar saja" dipilih={pilihan === ''} onPilih={setPilihan}>Lewati dulu, lengkapi nanti di Daftar akun.</Opsi>
          </div>
        )}
        {pilihan === 'sendiri' && <AkunSendiri akun={akunSendiri} onUbah={setAkunSendiri} />}
      </Panel>

      {galat && <p role="alert" className="border-l-4 border-bahaya bg-bahaya-lembut px-4 py-3 text-bahaya">{galat}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={menyimpan || !template} className="tombol tombol-utama">{menyimpan ? 'Menyimpan' : 'Simpan dan lanjut'}</button>
      </div>
      {dilihat && <DaftarAkunTemplate template={dilihat} onTutup={() => setDilihat(null)} />}
    </form>
  )
}

import { KATEGORI } from '../hooks/useAkun'

export default function PilihAkun({ akun, nilai, onUbah, className = '', ...atribut }) {
  return (
    <select {...atribut} value={nilai} onChange={(e) => onUbah(e.target.value)} className={`isian ${className}`}>
      <option value="">Pilih akun</option>
      {KATEGORI.map((k) => {
        const isi = akun.filter((a) => a.kategori === k.nilai)
        return isi.length > 0 && (
          <optgroup key={k.nilai} label={k.label}>
            {isi.map((a) => <option key={a.kode_akun} value={a.kode_akun}>{a.kode_akun} {a.nama_akun}</option>)}
          </optgroup>
        )
      })}
    </select>
  )
}

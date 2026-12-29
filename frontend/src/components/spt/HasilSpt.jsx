import { barisHasil } from '../../data/spt'
import { formatNumber } from '../../utils/formatters'
import { Catatan, Field, Uang } from '../ui'

const RESTITUSI = [
  ['', 'Tidak ada'],
  ['KOMPENSASI', 'Dipakai untuk utang pajak'],
  ['SKPPKP_17C', 'Dikembalikan, Pasal 17C'],
  ['SKPPKP_17D', 'Dikembalikan, Pasal 17D'],
]

export default function HasilSpt({ spt, hasil, ubah }) {
  const lebih = hasil.angka_19b > 0
  const pasanganKosong = ['PH', 'MT'].includes(hasil.ptkp_detail.status) && !hasil.penghasilan_neto_pasangan
  let batasBawah = 0
  const lapisan = hasil.pph_pasal_17_detail.rincian.map((r) => {
    const awal = batasBawah
    batasBawah += r.dasar
    return { ...r, rentang: `Rp${formatNumber(awal)} sampai Rp${formatNumber(batasBawah)}` }
  })
  return (
    <div className="space-y-8">
      <div className="bg-pandan px-5 py-6 text-white sm:px-7">
        <p>{lebih ? 'Lebih bayar' : hasil.angka_19a > 0 ? 'Kurang bayar' : 'Tidak ada yang perlu dibayar'}</p>
        <p className="mt-1 font-mono text-[clamp(26px,5vw,42px)] leading-tight whitespace-nowrap"><span className="mr-2 text-[.5em]">Rp</span>{formatNumber(lebih ? hasil.angka_19b : hasil.angka_19a)}</p>
      </div>
      {hasil.catatan.length > 0 && <Catatan jenis={hasil.angka_19a > 0 || pasanganKosong ? 'perhatian' : 'netral'}>{hasil.catatan.map((c) => <p key={c}>{c}</p>)}</Catatan>}
      <table className="tabel -mx-2">
        <tbody>
          {barisHasil(spt.identitas.jenis_form, hasil).map(([label, kunci, jumlah]) => (
            <tr key={kunci} className={jumlah ? 'bg-cekung font-semibold' : ''}><td>{label}</td><td className="angka"><Uang nilai={hasil[kunci]} kosong={!jumlah} /></td></tr>
          ))}
        </tbody>
      </table>
      <div className="grid gap-8 border-t border-garis pt-6 md:grid-cols-2">
        <section>
          <h3 className="font-semibold">Cara PTKP dihitung</h3>
          <p className="mt-1 text-redup">{hasil.ptkp_detail.uraian}.</p>
        </section>
        <section>
          <h3 className="font-semibold">Cara PPh dihitung</h3>
          {hasil.pph_gabungan > 0 && <p className="mt-1 text-redup">Dari penghasilan suami dan istri, lalu dibagi menurut penghasilan bersih masing-masing.</p>}
          {lapisan.length === 0 && <p className="mt-1 text-redup">Tidak ada penghasilan kena pajak.</p>}
          <dl className="mt-1 space-y-1">
            {lapisan.map((r) => <div key={r.lapisan} className="flex justify-between gap-4"><dt className="text-redup">{Math.round(r.tarif * 100)}% dari {r.rentang}</dt><dd className="shrink-0"><Uang nilai={r.pph} /></dd></div>)}
          </dl>
        </section>
      </div>
      <div className="grid gap-5 border-t border-garis pt-6 sm:grid-cols-2">
        {lebih && (
          <Field label="Kelebihan bayar akan">
            {(a) => <select {...a} value={spt.permohonan.restitusi} onChange={(e) => ubah(['permohonan', 'restitusi'], e.target.value)} className="isian">{RESTITUSI.map(([nilai, label]) => <option key={nilai} value={nilai}>{label}</option>)}</select>}
          </Field>
        )}
        <Field label="Angsuran PPh Pasal 25 tahun depan" keterangan={spt.permohonan.angsuran_25 === '1_12' ? `Rp${formatNumber(hasil.angka_21)} per bulan.` : 'Lampirkan hitungan sendiri saat melapor.'}>
          {(a) => <select {...a} value={spt.permohonan.angsuran_25} onChange={(e) => ubah(['permohonan', 'angsuran_25'], e.target.value)} className="isian"><option value="1_12">Dibagi rata 12 bulan</option><option value="separate">Hitungan tersendiri</option></select>}
        </Field>
      </div>
    </div>
  )
}

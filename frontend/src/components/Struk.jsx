import { Uang } from './ui'

export default function Struk({ judul, nomor, baris, total, catatan, className = '' }) {
  return (
    <div className={`drop-shadow-[0_1px_0_var(--color-garis-kuat)] ${className}`}>
      <div className="struk animate-cetak border-x border-t border-garis pt-5">
        <div className="mx-5 flex items-baseline justify-between gap-3 border-b border-teks pb-3">
          <p className="text-lg font-semibold">{judul}</p>
          {nomor && <span className="kode">{nomor}</span>}
        </div>
        <dl className="px-5 py-3">
          {baris.map((b) => (
            <div key={b.label} className="flex items-baseline justify-between gap-4 py-1">
              <dt className="text-redup">{b.label}</dt>
              <dd>{b.teks ? <span className="angka">{b.teks}</span> : <Uang nilai={b.nilai} className="text-teks!" />}</dd>
            </div>
          ))}
        </dl>
        <div className="flex items-center justify-between gap-4 bg-pandan px-5 py-3.5 text-white">
          <span className="font-medium">{total.label}</span>
          <span className="angka text-xl"><span className="mr-2 text-sm">Rp</span><Uang nilai={total.nilai} className="text-white!" /></span>
        </div>
        {catatan && <p className="px-5 pt-4 text-sm text-redup">{catatan}</p>}
      </div>
    </div>
  )
}

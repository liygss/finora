import { Fragment } from 'react'
import { formatDate } from '../utils/formatters'
import { Uang } from './ui'

export default function TabelJurnal({ jurnal, sorot }) {
  return (
    <div className="@container">
      <table className="tabel hidden @2xl:table">
        <thead>
          <tr><th>Tanggal</th><th>Bukti</th><th className="w-full">Akun</th><th className="angka">Debit</th><th className="angka">Kredit</th></tr>
        </thead>
        <tbody>
          {jurnal.map((j) => (
            <Fragment key={j.id}>
              <tr className={`[&>td]:border-b-0 [&>td]:pb-0.5 ${sorot === j.id ? 'bg-aksen-lembut' : ''}`}>
                <td className="whitespace-nowrap">{formatDate(j.tanggal)}</td>
                <td><span className="kode block max-w-40 truncate" title={j.no_bukti}>{j.no_bukti}</span></td>
                <td colSpan={3} className="font-medium">{j.deskripsi}</td>
              </tr>
              {j.detail.map((d, i) => (
                <tr
                  key={i}
                  className={`[&>td]:py-0.5 ${i < j.detail.length - 1 ? '[&>td]:border-b-0' : '[&>td]:border-b! [&>td]:pb-2.5'} ${sorot === j.id ? 'bg-aksen-lembut' : ''}`}
                >
                  <td colSpan={2} />
                  <td className={d.kredit > 0 ? 'pl-9!' : ''}><span className="kode mr-2.5">{d.kode_akun}</span>{d.nama_akun}</td>
                  <td className="angka"><Uang nilai={d.debit} kosong /></td>
                  <td className="angka"><Uang nilai={d.kredit} kosong /></td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
      <ul className="@2xl:hidden">
        {jurnal.map((j) => (
          <li key={j.id} className="border-b border-garis px-4 py-3 last:border-0">
            <p className="font-medium">{j.deskripsi}</p>
            <p className="flex gap-3 text-sm text-redup">{formatDate(j.tanggal)} <span className="kode truncate">{j.no_bukti}</span></p>
            <div className="mt-2 grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-1 text-sm">
              <span className="text-redup">Akun</span><span className="text-right text-redup">Debit</span><span className="text-right text-redup">Kredit</span>
              {j.detail.map((d, i) => (
                <Fragment key={i}>
                  <span className={d.kredit > 0 ? 'pl-3' : ''}>{d.nama_akun}</span>
                  <Uang nilai={d.debit} kosong /><Uang nilai={d.kredit} kosong />
                </Fragment>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

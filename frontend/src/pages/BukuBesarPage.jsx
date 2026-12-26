import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { RentangTanggal } from '../components/PilihPeriode'
import PilihAkun from '../components/PilihAkun'
import { Gagal, Halaman, JudulHalaman, Kosong, Panel, Rangka, Uang } from '../components/ui'
import useAkun from '../hooks/useAkun'
import useData from '../hooks/useData'
import { formatDate } from '../utils/formatters'

const PER_HALAMAN = 50

function Mutasi({ kode, mulai, akhir }) {
  const [halaman, setHalaman] = useState(0)
  const { data, galat, memuat, muat } = useData(`/accounting/buku-besar/${encodeURIComponent(kode)}`, { tanggal_mulai: mulai || undefined, tanggal_akhir: akhir || undefined })
  if (galat) return <div className="panel"><Gagal pesan={galat} onUlang={muat} /></div>
  if (memuat && !data) return <div className="panel"><Rangka baris={8} /></div>
  const jumlah = (sisi) => data.baris.reduce((t, b) => t + b[sisi], 0)
  const tampil = data.baris.slice(halaman * PER_HALAMAN, (halaman + 1) * PER_HALAMAN)
  return (
    <Panel judul={`${data.kode_akun} ${data.nama_akun}`} aksi={<span className="text-redup">Saldo akhir <Uang nilai={data.saldo_akhir} className="ml-2 text-lg font-semibold text-teks" /></span>} padat>
      <table className="tabel">
        <thead>
          <tr><th className="hidden @lg:table-cell">Tanggal</th><th className="hidden @2xl:table-cell">Bukti</th><th className="w-full">Keterangan</th><th className="angka">Debit</th><th className="angka">Kredit<span className="block font-normal @xl:hidden">Saldo</span></th><th className="angka hidden @xl:table-cell">Saldo</th></tr>
        </thead>
        <tbody>
          <tr className="bg-cekung"><td className="hidden @lg:table-cell" /><td className="hidden @2xl:table-cell" /><td className="font-medium">Saldo awal <Uang nilai={data.saldo_awal} className="block text-left! @xl:hidden" /></td><td /><td /><td className="angka hidden @xl:table-cell"><Uang nilai={data.saldo_awal} /></td></tr>
          {tampil.map((b, i) => (
            <tr key={`${b.no_bukti}-${i}`}>
              <td className="hidden whitespace-nowrap @lg:table-cell">{formatDate(b.tanggal)}</td>
              <td className="hidden @2xl:table-cell"><span className="kode block max-w-40 truncate" title={b.no_bukti}>{b.no_bukti}</span></td>
              <td><span className="block text-sm text-redup @lg:hidden">{formatDate(b.tanggal)}</span>{b.deskripsi}{b.keterangan && b.keterangan !== b.deskripsi && <span className="block text-sm text-redup">{b.keterangan}</span>}</td>
              <td className="angka"><Uang nilai={b.debit} kosong /></td>
              <td className="angka"><Uang nilai={b.kredit} kosong /><Uang nilai={b.saldo_berjalan} className="mt-1 block text-redup @xl:hidden" /></td>
              <td className="angka hidden @xl:table-cell"><Uang nilai={b.saldo_berjalan} /></td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td className="hidden @lg:table-cell" /><td className="hidden @2xl:table-cell" /><td>Jumlah</td><td className="angka"><Uang nilai={jumlah('debit')} /></td><td className="angka"><Uang nilai={jumlah('kredit')} /></td><td className="angka hidden @xl:table-cell"><Uang nilai={data.saldo_akhir} /></td></tr></tfoot>
      </table>
      {data.baris.length === 0 && <p className="border-t border-garis px-5 py-4 text-redup">Tidak ada mutasi pada rentang tanggal ini.</p>}
      <Halaman total={data.baris.length} halaman={halaman} ukuran={PER_HALAMAN} onPindah={setHalaman} />
    </Panel>
  )
}

export default function BukuBesarPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [rentang, setRentang] = useState({ mulai: '', akhir: '' })
  const { akun, galat, muat } = useAkun()
  const kode = searchParams.get('akun') || akun?.[0]?.kode_akun
  return (
    <>
      <JudulHalaman judul="Buku besar" keterangan="Riwayat keluar masuk satu akun, lengkap dengan saldo berjalannya." />
      {galat && <div className="panel"><Gagal pesan={galat} onUlang={muat} /></div>}
      {!akun && !galat && <div className="panel"><Rangka baris={8} /></div>}
      {akun?.length === 0 && <div className="panel"><Kosong judul="Belum ada akun">Tambahkan akun lebih dulu di Daftar akun.</Kosong></div>}
      {akun?.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <PilihAkun aria-label="Akun" akun={akun} nilai={kode} onUbah={(k) => k && setSearchParams({ akun: k }, { replace: true })} className="min-h-10 flex-1 basis-64 py-1.5" />
            <RentangTanggal {...rentang} onUbah={(mulai, akhir) => setRentang({ mulai, akhir })} />
          </div>
          <Mutasi key={`${kode}-${rentang.mulai}-${rentang.akhir}`} kode={kode} {...rentang} />
        </>
      )}
    </>
  )
}

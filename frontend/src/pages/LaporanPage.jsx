import { useState } from 'react'
import toast from 'react-hot-toast'
import { useSearchParams } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { Calk, LabaRugi, NeracaSaldo, PosisiKeuangan, Seimbang } from '../components/laporan'
import { RentangTanggal } from '../components/PilihPeriode'
import { Catatan, Gagal, JudulHalaman, Kosong, Panel, Rangka, Segmen } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import useData from '../hooks/useData'
import { cetakLaporan } from '../utils/cetakLaporan'
import { localDateStr } from '../utils/formatters'

const LAPORAN = [
  { nilai: 'laba-rugi', label: 'Laba rugi', Isi: LabaRugi },
  { nilai: 'posisi-keuangan', label: 'Posisi keuangan', Isi: PosisiKeuangan },
  { nilai: 'neraca-saldo', label: 'Neraca saldo', Isi: NeracaSaldo },
  { nilai: 'calk', label: 'CALK', Isi: Calk },
]

const tanggalPanjang = (tanggal) => new Date(`${tanggal}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

const kosong = {
  'laba-rugi': (d) => d.pendapatan.length + d.hpp.length + d.beban_operasional.length === 0,
  'posisi-keuangan': (d) => d.aset.length + d.liabilitas.length + d.modal.length === 0,
  'neraca-saldo': (d) => d.baris.length === 0,
  calk: (d) => d.rincian_aset.length + d.rincian_liabilitas.length + d.rincian_pendapatan.length + d.rincian_beban.length === 0,
}

export default function LaporanPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [per, setPer] = useState(localDateStr(new Date()))
  const [rentang, setRentang] = useState({ mulai: '', akhir: '' })
  const [mencetak, setMencetak] = useState(false)
  const aktif = LAPORAN.find((l) => l.nilai === searchParams.get('jenis')) ?? LAPORAN[0]
  const berentang = Boolean(rentang.mulai && rentang.akhir)

  const parameter = (jenis) => ({
    tanggal_per: per,
    ...(jenis === 'laba-rugi' && berentang && { tanggal_mulai: rentang.mulai, tanggal_akhir: rentang.akhir }),
  })
  const periode = (jenis) => (jenis === 'laba-rugi' && berentang
    ? `${tanggalPanjang(rentang.mulai)} sampai ${tanggalPanjang(rentang.akhir)}`
    : jenis === 'laba-rugi' ? `Sampai ${tanggalPanjang(per)}` : `Per ${tanggalPanjang(per)}`)

  const { data, galat, memuat, muat } = useData(`/accounting/laporan/${aktif.nilai}`, parameter(aktif.nilai))

  const cetakSemua = async () => {
    setMencetak(true)
    try {
      const laporan = await Promise.all(LAPORAN.map(async ({ nilai, label }) => ({
        jenis: nilai,
        judul: nilai === 'calk' ? 'Catatan atas laporan keuangan' : label,
        periode: periode(nilai),
        data: (await client.get(`/accounting/laporan/${nilai}`, { params: parameter(nilai) })).data,
      })))
      cetakLaporan({ usaha: user.company_name || user.full_name, laporan })
    } catch (err) {
      toast.error(extractError(err, 'Laporan belum bisa dicetak. Coba lagi.'))
    }
    setMencetak(false)
  }
  const tautanUnduh = (format) => `${client.defaults.baseURL}/accounting/laporan/export-all?format=${format}&tanggal_per=${per}`

  return (
    <>
      <JudulHalaman judul="Laporan keuangan" keterangan="Disusun dari jurnal dengan susunan SAK EMKM.">
        <a href={tautanUnduh('xlsx')} download className="tombol tombol-biasa"><Download size={18} /> Excel</a>
        <a href={tautanUnduh('csv')} download className="tombol tombol-biasa"><Download size={18} /> CSV</a>
        <button type="button" onClick={cetakSemua} disabled={mencetak} className="tombol tombol-utama"><Printer size={18} /> {mencetak ? 'Menyiapkan' : 'Cetak atau PDF'}</button>
      </JudulHalaman>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmen label="Jenis laporan" pilihan={LAPORAN} nilai={aktif.nilai} onPilih={(jenis) => setSearchParams({ jenis }, { replace: true })} />
        <label className="flex items-center gap-2.5"><span className="text-redup">Per tanggal</span><input type="date" value={per} onChange={(e) => e.target.value && setPer(e.target.value)} className="isian min-h-10 w-40 py-1.5" /></label>
      </div>
      {aktif.nilai === 'laba-rugi' && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="text-redup">Hanya transaksi antara</span>
          <RentangTanggal {...rentang} onUbah={(mulai, akhir) => setRentang({ mulai, akhir })} />
          {(rentang.mulai || rentang.akhir) && <button type="button" className="tautan" onClick={() => setRentang({ mulai: '', akhir: '' })}>Hapus rentang</button>}
        </div>
      )}

      <Panel judul={aktif.nilai === 'calk' ? 'Catatan atas laporan keuangan' : aktif.label} keterangan={periode(aktif.nilai)} aksi={data && 'is_balance' in data && <Seimbang ya={data.is_balance} />} padat>
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {memuat && <Rangka baris={9} />}
        {!memuat && data && (kosong[aktif.nilai](data)
          ? <Kosong judul="Belum ada angka untuk tanggal ini">Pilih tanggal lain, atau catat transaksi lebih dulu.</Kosong>
          : <aktif.Isi data={data} />)}
      </Panel>
      {!memuat && data && data.is_balance === false && (
        <Catatan jenis="perhatian" judul="Kedua sisi belum sama" className="mt-4">Biasanya ada akun yang bersaldo di sisi sebaliknya, misalnya utang yang dibayar melebihi catatannya. Periksa akun itu di buku besar.</Catatan>
      )}
    </>
  )
}

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import RingkasanUsaha from '../components/dashboard/RingkasanUsaha'
import { LabaRugi, PosisiKeuangan, Seimbang } from '../components/laporan'
import Logo from '../components/Logo'
import Struk from '../components/Struk'
import TabelJurnal from '../components/TabelJurnal'
import ThemeToggle from '../components/ThemeToggle'
import TinjauanJurnal from '../components/TinjauanJurnal'
import { JudulHalaman, Panel, Segmen } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { JURNAL_CONTOH, LABA_RUGI_CONTOH, NAMA_CONTOH, POSISI_CONTOH, PPH_CONTOH, PROYEKSI_CONTOH, RINGKASAN_CONTOH, TINJAUAN_CONTOH } from '../data/contoh'
import { UsulanJurnal } from '../utils/chatRender'

const USULAN = {
  deskripsi: 'Bayar air Desember',
  tanggal: '2026-12-26',
  detail: [
    { kode_akun: '5-2200', nama_akun: 'Beban Listrik, Air, dan Telepon', debit: 95_000, kredit: 0 },
    { kode_akun: '1-1000', nama_akun: 'Kas', debit: 0, kredit: 95_000 },
  ],
}

function Asisten({ status, onStatus }) {
  return (
    <Panel judul="Asisten" className="max-w-2xl">
      <div className="space-y-4">
        <p className="ml-auto w-fit max-w-[85%] rounded-lg rounded-br-none bg-tinta px-4 py-3 text-white dark:bg-pandan">Tadi bayar air 95 ribu pakai uang kas</p>
        <p>Saya siapkan jurnalnya. Periksa akun dan jumlahnya sebelum disimpan.</p>
        <UsulanJurnal transaksi={{ ...USULAN, status }} onSimpan={() => onStatus('saved')} onTolak={() => onStatus('rejected')} />
        {status === 'saved' && <p>Tersimpan sebagai JU-0413. Buka tab Jurnal untuk melihatnya.</p>}
        {status !== 'ready' && <button type="button" className="tombol tombol-biasa" onClick={() => onStatus('ready')}>Ulangi contoh</button>}
      </div>
    </Panel>
  )
}

function Pajak() {
  return (
    <div className="grid max-w-4xl items-start gap-6 md:grid-cols-2">
      <Struk
        judul="PPh Final UMKM"
        nomor="Des 2026"
        baris={[
          { label: 'Omzet Desember', nilai: PPH_CONTOH.omzet_bulan_ini },
          { label: 'Omzet setahun', nilai: PPH_CONTOH.omzet_kumulatif_tahun_berjalan },
          { label: 'Omzet kena pajak', nilai: PPH_CONTOH.omzet_kena_pajak },
        ]}
        total={{ label: 'PPh terutang', nilai: PPH_CONTOH.pph_final_terutang }}
        catatan="Omzet setahun masih di bawah Rp500 juta. Batas ini berlaku untuk wajib pajak orang pribadi."
      />
      <Struk
        judul="PPN"
        nomor="Tarif efektif 11%"
        baris={[{ label: 'Harga barang', nilai: 1_000_000 }, { label: 'PPN', nilai: 110_000 }]}
        total={{ label: 'Harga dengan PPN', nilai: 1_110_000 }}
        catatan="Hanya dipungut kalau usahanya sudah dikukuhkan sebagai Pengusaha Kena Pajak."
      />
    </div>
  )
}

const TAB = [
  { nilai: 'ringkasan', label: 'Ringkasan' },
  { nilai: 'bukti', label: 'Masukkan bukti' },
  { nilai: 'asisten', label: 'Asisten' },
  { nilai: 'jurnal', label: 'Jurnal' },
  { nilai: 'laporan', label: 'Laporan' },
  { nilai: 'pajak', label: 'Pajak' },
]

export default function DemoPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [status, setStatus] = useState('ready')
  const tab = TAB.find((t) => t.nilai === searchParams.get('lihat'))?.nilai ?? 'ringkasan'
  const jurnal = status === 'saved'
    ? [{ ...USULAN, id: 'JU-0413', no_bukti: 'JU-0413' }, ...JURNAL_CONTOH]
    : JURNAL_CONTOH
  return (
    <div className="min-h-dvh">
      <header className="di-tinta flex items-center gap-2 bg-tinta px-4 py-3 text-white sm:px-6">
        <Link to="/" className="mr-auto" aria-label="FINORA dan Triple One Global, beranda"><Logo diTinta ukuranMitra="h-[21px] sm:h-7" /></Link>
        <ThemeToggle className="tombol-ikon max-sm:hidden text-kelabu hover:bg-white/10 hover:text-white" />
        <Link to={user ? '/dashboard' : '/register'} className="tombol bg-white text-[#14201b] hover:bg-[#eef1ef]">{user ? 'Pembukuan saya' : 'Buat akun'}</Link>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <JudulHalaman judul={NAMA_CONTOH} keterangan="Usaha contoh dengan data karangan. Tampilannya sama dengan aplikasi, dan tidak ada yang disimpan." />
        <Segmen label="Bagian contoh" pilihan={TAB} nilai={tab} onPilih={(lihat) => setSearchParams({ lihat }, { replace: true })} className="mb-6" />
        {tab === 'ringkasan' && <RingkasanUsaha data={RINGKASAN_CONTOH} proyeksi={PROYEKSI_CONTOH} />}
        {tab === 'bukti' && <Panel judul="penjualan-desember.csv" keterangan="Yang tampil sebelum berkas disimpan ke jurnal" padat><TinjauanJurnal tinjauan={TINJAUAN_CONTOH} /></Panel>}
        {tab === 'asisten' && <Asisten status={status} onStatus={setStatus} />}
        {tab === 'jurnal' && <Panel judul="Transaksi terbaru" padat><TabelJurnal jurnal={jurnal} sorot={status === 'saved' ? 'JU-0413' : undefined} /></Panel>}
        {tab === 'laporan' && (
          <div className="space-y-4">
            <Panel judul="Laba rugi" keterangan="1 sampai 26 Desember 2026" padat><LabaRugi data={LABA_RUGI_CONTOH} /></Panel>
            <Panel judul="Posisi keuangan" keterangan="Per 26 Desember 2026" aksi={<Seimbang ya={POSISI_CONTOH.is_balance} />} padat><PosisiKeuangan data={POSISI_CONTOH} /></Panel>
          </div>
        )}
        {tab === 'pajak' && <Pajak />}
      </main>
    </div>
  )
}

import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import AlurTransaksi from '../components/landing/AlurTransaksi'
import HeroToko from '../components/landing/HeroToko'
import Logo from '../components/Logo'
import Struk from '../components/Struk'
import TabelJurnal from '../components/TabelJurnal'
import TinjauanJurnal from '../components/TinjauanJurnal'
import { Panel } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { JURNAL_CONTOH, TINJAUAN_CONTOH } from '../data/contoh'

const TEPI = 'px-[clamp(16px,4vw,64px)]'
const JUDUL = 'font-judul text-[clamp(32px,4.4vw,64px)] leading-[1.03] font-medium text-balance'

function Produk() {
  return (
    <section className={`dark bg-tinta py-20 text-teks sm:py-28 ${TEPI}`}>
      <div className="mx-auto max-w-7xl">
        <h2 className={`max-w-3xl ${JUDUL}`}>Setiap angka punya nomor bukti</h2>
        <p className="mt-5 max-w-xl text-lg text-redup">Buka jurnal, buku besar, atau laporan. Semuanya membaca catatan yang sama, jadi angka yang janggal bisa ditelusuri sampai transaksinya.</p>
        <div className="panel mt-12 bg-malam"><TabelJurnal jurnal={JURNAL_CONTOH.slice(0, 4)} /></div>

        <div className="mt-20 grid gap-x-16 gap-y-16 lg:grid-cols-[5fr_6fr]">
          <div>
            <h3 className="text-2xl font-semibold">SPT Tahunan Orang Pribadi</h3>
            <p className="mt-3 max-w-md text-redup">Isi penghasilan, kredit pajak, harta, dan tanggungan. Hasilnya kertas kerja untuk menyalin angka ke Coretax, bukan formulir resmi.</p>
            <Struk
              className="mt-8 max-w-md"
              judul="Kertas kerja SPT"
              nomor="Karyawan, TK/0"
              baris={[
                { label: 'Penghasilan bruto', nilai: 84_000_000 },
                { label: 'Biaya jabatan', nilai: -4_200_000 },
                { label: 'PTKP', nilai: -54_000_000 },
                { label: 'Penghasilan kena pajak', nilai: 25_800_000 },
                { label: 'Sudah dipotong perusahaan', nilai: 1_290_000 },
              ]}
              total={{ label: 'Kurang bayar', nilai: 0 }}
            />
          </div>
          <div className="lg:pt-32">
            <h3 className="text-2xl font-semibold">Asisten di samping pembukuan</h3>
            <p className="mt-3 max-w-md text-redup">Tanyakan laba, aturan pajak, atau cara mencatat sesuatu. Panelnya bisa dibuka dari semua halaman tanpa meninggalkan pekerjaan.</p>
            <div className="mt-8 space-y-4 border-l border-garis-kuat pl-5 sm:pl-8">
              <p className="ml-auto w-fit max-w-[85%] rounded-lg rounded-br-none bg-pandan px-4 py-3 text-white">Omzet saya sudah Rp486 juta. Kapan mulai kena PPh Final?</p>
              <p className="max-w-lg">Setelah omzet setahun lewat Rp500 juta. Anda masih punya sisa Rp13.858.000. Yang dikenai 0,5% hanya bagian di atas batas itu, bukan seluruh omzet.</p>
              <p className="ml-auto w-fit max-w-[85%] rounded-lg rounded-br-none bg-pandan px-4 py-3 text-white">Catat bayar listrik 640 ribu dari bank</p>
              <p className="max-w-lg">Saya siapkan jurnalnya: debit Beban Listrik, Air, dan Telepon, kredit Bank. Periksa dulu, lalu tekan Simpan.</p>
            </div>
          </div>
        </div>
        <p className="mt-16 text-sm text-redup">Semua angka dan percakapan di bagian ini adalah contoh.</p>
      </div>
    </section>
  )
}

const FAKTA = [
  ['Pembukuan terpisah per akun', 'Akun, jurnal, dan berkas hanya bisa dibuka oleh pemiliknya.'],
  ['Kata sandi tidak disimpan apa adanya', 'Yang tersimpan hanya hasil acaknya (bcrypt).'],
  ['Sesi masuk tidak bisa dibaca skrip', 'Tanda masuk disimpan di cookie httpOnly.'],
  ['Bisa dihapus sendiri', 'Hapus satu berkas beserta jurnalnya, atau kosongkan semua data.'],
]

function Kendali() {
  return (
    <section className={`bg-kertas py-20 sm:py-28 ${TEPI}`}>
      <div className="mx-auto max-w-5xl">
        <h2 className={`${JUDUL} sm:text-center`}>Anda yang menekan Simpan</h2>
        <p className="mt-5 max-w-2xl text-lg text-redup sm:mx-auto sm:text-center">Berkas yang diunggah tidak langsung masuk buku. FINORA menampilkan jurnal yang akan dibuat, baris yang bermasalah, dan cara memperbaikinya.</p>
        <Panel className="mt-12" judul="penjualan-desember.csv" keterangan="Contoh tinjauan sebelum disimpan" padat><TinjauanJurnal tinjauan={TINJAUAN_CONTOH} /></Panel>
        <dl className="mt-14 grid gap-x-12 sm:grid-cols-2">
          {FAKTA.map(([judul, isi]) => (
            <div key={judul} className="border-t border-garis py-5"><dt className="font-semibold">{judul}</dt><dd className="mt-1 text-redup">{isi}</dd></div>
          ))}
        </dl>
      </div>
    </section>
  )
}

const TANYA = [
  ['Apakah saya harus mengerti akuntansi?', 'Tidak untuk mulai. Ceritakan transaksinya dengan bahasa sehari-hari, lalu periksa usulan jurnalnya. Kalau sudah terbiasa, Anda juga bisa menulis jurnal sendiri.'],
  ['Berkas apa yang bisa diunggah?', 'CSV, Excel (.xlsx dan .xls), dan PDF yang teksnya bisa disalin, sampai 25 MB. Foto nota dan PDF hasil pindaian belum bisa dibaca.'],
  ['Apakah FINORA melaporkan SPT saya?', 'Tidak. FINORA membuat kertas kerja. Pelaporan tetap Anda lakukan sendiri di Coretax milik DJP.'],
  ['Apakah SPT badan sudah ada?', 'Belum. Yang tersedia sekarang SPT Tahunan Orang Pribadi, untuk karyawan dan pemilik usaha.'],
  ['Apakah jawaban asisten selalu benar?', 'Tidak selalu. Laporan dan kalkulator pajak dihitung dengan rumus tetap, tetapi jawaban asisten dibuat AI dan perlu diperiksa. Untuk keputusan besar, tanyakan ke konsultan pajak.'],
]

function TanyaJawab() {
  return (
    <section className={`bg-dasar py-20 sm:py-28 ${TEPI}`}>
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[2fr_3fr]">
        <h2 className={JUDUL}>Sebelum mendaftar</h2>
        <div className="border-t border-teks">
          {TANYA.map(([tanya, jawab]) => (
            <details key={tanya} className="group border-b border-garis-kuat">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {tanya}<Plus size={20} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-45" />
              </summary>
              <p className="max-w-2xl pb-6 text-redup">{jawab}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

function Penutup({ masuk }) {
  return (
    <section className="di-tinta text-white">
      <div className="pita h-3" aria-hidden="true" />
      <div className={`rolling flex min-h-[70vh] flex-col justify-center py-24 ${TEPI}`}>
        <h2 className="max-w-4xl font-judul text-[clamp(40px,7vw,104px)] leading-[.98] font-medium tracking-[-.02em] text-balance">Mulai dari nota hari ini.</h2>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link to={masuk ? '/dashboard' : '/register'} className="tombol min-h-14 bg-white px-7 font-judul text-lg text-[#14201b] hover:bg-[#eef1ef]">{masuk ? 'Buka pembukuan' : 'Buat akun'}</Link>
          <Link to="/demo" className="tombol min-h-14 border-white/50 px-7 font-judul text-lg hover:bg-white/10">Lihat contoh dulu</Link>
        </div>
      </div>
      <footer className={`flex flex-wrap items-center justify-between gap-x-10 gap-y-5 bg-malam py-8 text-kelabu ${TEPI}`}>
        <span className="text-white"><Logo diTinta ukuranMitra="h-7" /></span>
        <nav aria-label="Kaki halaman" className="flex flex-wrap gap-x-7 gap-y-2">
          <a href="#alur" className="hover:text-white hover:underline">Cara kerja</a>
          <Link to="/demo" className="hover:text-white hover:underline">Contoh</Link>
          {!masuk && <Link to="/login" className="hover:text-white hover:underline">Masuk</Link>}
        </nav>
        <p className="w-full border-t border-white/15 pt-5 text-sm">Pembukuan dan pajak untuk usaha kecil di Indonesia, didirikan bersama Triple One Global. Bukan layanan resmi Direktorat Jenderal Pajak.</p>
      </footer>
    </section>
  )
}

export default function LandingPage() {
  const { user } = useAuth()
  return (
    <main>
      <HeroToko masuk={Boolean(user)} />
      <AlurTransaksi />
      <Produk />
      <Kendali />
      <TanyaJawab />
      <Penutup masuk={Boolean(user)} />
    </main>
  )
}

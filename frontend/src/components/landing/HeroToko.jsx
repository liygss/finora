import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../Logo'
import RakToko from './RakToko'
import './hero.css'

// Isi dengan foto atau video toko sendiri di folder public, misalnya '/toko.jpg' atau '/toko.mp4'.
const MEDIA = ''

const TAHAP = {
  nota: { tombol: 'Nota', judul: 'Nota penjualan', tetap: 'Total tunai' },
  jurnal: { tombol: 'Jurnal', judul: 'Jurnal umum', tetap: '1-1000 Kas' },
  laporan: { tombol: 'Laporan', judul: 'Laba rugi', tetap: 'Nota ini' },
}

function LatarToko() {
  if (MEDIA.endsWith('.mp4')) return <video src={MEDIA} className="hero-latar" autoPlay muted loop playsInline />
  if (MEDIA) return <img src={MEDIA} alt="" className="hero-latar" />
  return <RakToko className="hero-latar" />
}

function Berkas() {
  const [tahap, setTahap] = useState('nota')
  const jadwal = useRef([])
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    jadwal.current = [setTimeout(setTahap, 1800, 'jurnal'), setTimeout(setTahap, 4200, 'laporan')]
    return () => jadwal.current.forEach(clearTimeout)
  }, [])
  const pilih = (nama) => {
    jadwal.current.forEach(clearTimeout)
    setTahap(nama)
  }
  const isi = (nama) => ({ 'data-tampil': tahap === nama, 'aria-hidden': tahap !== nama })
  return (
    <div className="berkas" data-tahap={tahap}>
      <div className="flex bg-[#14201b]" role="group" aria-label="Bentuk transaksi">
        {Object.entries(TAHAP).map(([nama, t]) => (
          <button
            key={nama}
            type="button"
            aria-pressed={tahap === nama}
            onClick={() => pilih(nama)}
            className="min-h-11 flex-1 text-kelabu hover:text-white aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-[#14201b]"
          >
            {t.tombol}
          </button>
        ))}
      </div>
      <div className="berkas-kertas">
        <div className="flex items-baseline justify-between border-b border-[#14201b] pb-3">
          <b className="text-lg font-semibold">{TAHAP[tahap].judul}</b><span className="berkas-redup">JU-0412</span>
        </div>
        <div className="berkas-lapis h-[104px]">
          <div className="berkas-isi" {...isi('nota')}>
            <div className="berkas-baris">Beras 5 kg<span className="angka">74.500</span></div>
            <div className="berkas-baris">Minyak goreng 2 × 19.000<span className="angka">38.000</span></div>
            <div className="berkas-baris">Telur 1 kg<span className="angka">29.500</span></div>
          </div>
          <div className="berkas-isi" {...isi('jurnal')}>
            <div className="berkas-baris">Penjualan tunai<span className="berkas-redup">26 Des 2026</span></div>
            <div className="berkas-kolom mt-8 text-[#4d5c55]"><span>Akun</span><span>Debit</span><span>Kredit</span></div>
          </div>
          <div className="berkas-isi" {...isi('laporan')}>
            <div className="berkas-baris">Pendapatan hari ini<span className="berkas-redup">26 Des 2026</span></div>
            <div className="berkas-baris mt-8">Penjualan sebelumnya<span className="angka">1.318.000</span></div>
          </div>
        </div>
        <div className="berkas-tetap">
          {Object.entries(TAHAP).map(([nama, t]) => <span key={nama} {...isi(nama)}>{t.tetap}</span>)}
          <b>142.000</b>
        </div>
        <div className="berkas-lapis h-[84px]">
          <div className="berkas-isi berkas-redup" {...isi('nota')}>Toko Sari<br />26 Des 2026, 20.41</div>
          <div className="berkas-isi" {...isi('jurnal')}>
            <div className="berkas-kolom"><span>4-1000 Pendapatan Penjualan</span><span /><span className="angka">142.000</span></div>
          </div>
          <div className="berkas-isi" {...isi('laporan')}>
            <div className="berkas-baris text-lg font-semibold">Pendapatan<span className="angka">1.460.000</span></div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function HeroToko({ masuk }) {
  return (
    <section className="hero di-tinta" aria-label="Pembuka">
      <header className="z-10 col-span-full flex items-center gap-1 bg-[#14201b] px-[clamp(16px,4vw,64px)] py-3 sm:gap-2 sm:py-4">
        <Link to="/" className="mr-auto" aria-label="FINORA dan Triple One Global, beranda"><Logo diTinta ukuranMitra="h-[21px] sm:h-7" /></Link>
        {masuk ? (
          <Link to="/dashboard" className="tombol bg-white font-judul text-[#14201b] hover:bg-[#eef1ef]">Buka pembukuan</Link>
        ) : (
          <>
            <Link to="/demo" className="tombol hidden hover:underline sm:inline-flex">Lihat contoh</Link>
            <Link to="/login" className="tombol px-3 hover:underline sm:px-4">Masuk</Link>
            <Link to="/register" className="tombol min-h-11 bg-white font-judul text-[#14201b] hover:bg-[#eef1ef] max-sm:hidden">Daftar</Link>
          </>
        )}
      </header>

      <div className="hero-pintu rolling">
        <h1 className="font-judul text-[clamp(46px,6.7vw,112px)] leading-[.98] font-medium tracking-[-.02em] text-balance">Tutup kas, buku beres.</h1>
        <p className="mt-7 mb-8 max-w-[31em] text-[clamp(17px,1.3vw,20px)] text-[#dbe4df]">
          Tulis transaksi hari ini atau unggah berkasnya. FINORA menyusun jurnal, Anda memeriksanya, laporan ikut terisi.
        </p>
        <div>
          <Link to={masuk ? '/jurnal?baru=1' : '/register'} className="tombol min-h-14 bg-white px-7 font-judul text-lg text-[#14201b] hover:bg-[#eef1ef]">Mulai catat</Link>
        </div>
        <i aria-hidden="true" className="absolute bottom-0 left-1/2 h-[13px] w-[120px] -translate-x-1/2 rounded-t-md bg-[#41564c]" />
      </div>

      <div className="hero-kios">
        <LatarToko />
        <svg className="hero-kanopi" aria-hidden="true">
          <defs>
            <pattern id="garis-kanopi" width="88" height="74" patternUnits="userSpaceOnUse">
              <path fill="#0b6b4f" d="M0 0h44v52a22 22 0 0 1-44 0z" />
              <path fill="#fff" d="M44 0h44v52a22 22 0 0 1-44 0z" />
              <path fill="#14201b" opacity=".16" d="M0 0h88v12H0z" />
            </pattern>
          </defs>
          <rect width="100%" height="74" fill="url(#garis-kanopi)" />
        </svg>
        <Berkas />
      </div>

      <div className="hero-trotoar">
        <svg preserveAspectRatio="none" viewBox="0 0 100 10" aria-hidden="true" className="absolute inset-0 size-full"><path fill="#dfe8e3" opacity=".3" d="M55 0h45v10H47z" /></svg>
        <p className="absolute right-[clamp(16px,4vw,64px)] bottom-3 text-sm text-kelabu sm:bottom-5">Data contoh</p>
      </div>
    </section>
  )
}

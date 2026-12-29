import { useEffect, useRef, useState } from 'react'
import { JURNAL_CONTOH, LABA_RUGI_CONTOH, PPH_CONTOH } from '../../data/contoh'
import { UsulanJurnal } from '../../utils/chatRender'
import Struk from '../Struk'
import TabelJurnal from '../TabelJurnal'
import { Panel, Uang } from '../ui'

const PENJUALAN = JURNAL_CONTOH[0]

function Bukti() {
  return (
    <>
      <p className="mb-4 ml-auto w-fit max-w-[85%] rounded-lg rounded-br-none bg-[#14201b] px-4 py-3 text-white">Jual beras 5 kg, minyak 2, telur 1 kg. Total 142 ribu, tunai.</p>
      <Struk
        judul="Nota penjualan"
        nomor="26 Des, 20.41"
        baris={[{ label: 'Beras 5 kg', nilai: 74_500 }, { label: 'Minyak goreng, 2 botol', nilai: 38_000 }, { label: 'Telur 1 kg', nilai: 29_500 }]}
        total={{ label: 'Total tunai', nilai: 142_000 }}
      />
    </>
  )
}

function Laporan() {
  const { total_pendapatan: pendapatan, total_hpp: hpp, total_beban_operasional: beban, laba_bersih: laba } = LABA_RUGI_CONTOH
  return (
    <Panel judul="Laba rugi" keterangan="1 sampai 26 Desember 2026" padat>
      <table className="tabel">
        <tbody>
          <tr><td className="border-b-0! pb-0!">Penjualan sebelumnya</td><td className="angka border-b-0! pb-0!"><Uang nilai={pendapatan - 142_000} /></td></tr>
          <tr className="bg-aksen-lembut font-medium"><td>JU-0412, penjualan tunai</td><td className="angka"><Uang nilai={142_000} /></td></tr>
          <tr><td>Pendapatan</td><td className="angka"><Uang nilai={pendapatan} /></td></tr>
          <tr><td>Harga pokok penjualan</td><td className="angka"><Uang nilai={-hpp} className="text-teks!" /></td></tr>
          <tr><td>Beban operasional</td><td className="angka"><Uang nilai={-beban} className="text-teks!" /></td></tr>
        </tbody>
        <tfoot><tr><td>Laba bersih</td><td className="angka"><Uang nilai={laba} /></td></tr></tfoot>
      </table>
    </Panel>
  )
}

function Pajak() {
  return (
    <Struk
      judul="PPh Final UMKM"
      nomor="Des 2026"
      baris={[
        { label: 'Omzet Desember', nilai: PPH_CONTOH.omzet_bulan_ini },
        { label: 'Omzet setahun', nilai: PPH_CONTOH.omzet_kumulatif_tahun_berjalan },
        { label: 'Batas bebas pajak', nilai: 500_000_000 },
        { label: 'Omzet kena pajak', nilai: PPH_CONTOH.omzet_kena_pajak },
      ]}
      total={{ label: 'PPh terutang', nilai: PPH_CONTOH.pph_final_terutang }}
      catatan="Untuk wajib pajak orang pribadi yang memenuhi syarat."
    />
  )
}

const LANGKAH = [
  { judul: 'Masukkan bukti', isi: 'Ketik seperti mengirim pesan, atau unggah CSV, Excel, dan PDF yang teksnya bisa disalin.', artefak: <Bukti /> },
  {
    judul: 'Periksa',
    isi: 'Asisten mengusulkan akun debit dan kredit. Salah? Tulis koreksinya. Belum ada yang masuk buku sebelum Anda menekan Simpan.',
    artefak: <div inert><UsulanJurnal transaksi={{ ...PENJUALAN, tanggal: '26 Des 2026', status: 'ready' }} /></div>,
  },
  {
    judul: 'Catat',
    isi: 'Transaksi masuk jurnal umum dengan nomor bukti sendiri. Debit dan kredit selalu diperiksa sama besar.',
    artefak: <div className="panel"><TabelJurnal jurnal={JURNAL_CONTOH.slice(0, 2)} sorot={PENJUALAN.id} /></div>,
  },
  { judul: 'Laporkan', isi: 'Nota tadi langsung terhitung di laba rugi, neraca saldo, dan posisi keuangan. Tidak ada rekap ulang di akhir bulan.', artefak: <Laporan /> },
  { judul: 'Hitung pajak', isi: 'Omzet yang sama dipakai untuk menghitung PPh Final. Contoh ini masih di bawah batas Rp500 juta, jadi pajaknya nol.', artefak: <Pajak /> },
]

export default function AlurTransaksi() {
  const [aktif, setAktif] = useState(0)
  const daftar = useRef(null)
  useEffect(() => {
    const pengamat = new IntersectionObserver(
      (entri) => entri.forEach((e) => { if (e.isIntersecting) setAktif(Number(e.target.dataset.urutan)) }),
      { rootMargin: '-50% 0px -50% 0px' },
    )
    daftar.current.querySelectorAll('[data-urutan]').forEach((li) => pengamat.observe(li))
    return () => pengamat.disconnect()
  }, [])
  return (
    <section id="alur" className="bg-dasar lg:grid lg:grid-cols-[1.1fr_1fr]">
      <div className="hidden lg:block">
        <div className="sticky top-0 flex h-dvh items-center justify-center bg-[#0b6b4f] p-10 xl:p-16">
          <div key={aktif} className="w-full max-w-lg animate-cetak">{LANGKAH[aktif].artefak}</div>
          <p className="absolute bottom-6 left-10 text-sm text-white">Data contoh</p>
        </div>
      </div>
      <div className="px-[clamp(16px,4vw,64px)] pt-20 lg:pt-[22vh]">
        <h2 className="max-w-lg font-judul text-[clamp(32px,3.6vw,54px)] leading-[1.05] font-medium text-balance">Satu nota, dari meja kasir sampai pajak</h2>
        <ol ref={daftar}>
          {LANGKAH.map((l, i) => (
            <li key={l.judul} data-urutan={i} className="border-b border-garis py-14 last:border-0 lg:flex lg:min-h-[72vh] lg:flex-col lg:justify-center lg:border-0 lg:py-0">
              <h3 className={`text-[28px] leading-tight font-semibold transition-colors ${aktif === i ? '' : 'lg:text-redup'}`}>{l.judul}</h3>
              <p className="mt-3 max-w-md text-lg text-redup">{l.isi}</p>
              <div className="mt-7 max-w-md lg:hidden">{l.artefak}</div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

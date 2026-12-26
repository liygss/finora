import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import Struk from '../components/Struk'
import { Catatan, Field, FieldNominal, JudulHalaman, Segmen } from '../components/ui'
import { openTaxConsultation } from '../utils/chatbotEvents'
import { localDateStr, namaBulan } from '../utils/formatters'

const BATAS_SKEMA_FINAL = 4_800_000_000

const hariTerakhir = (tahun, bulan) => localDateStr(new Date(tahun, bulan, 0))
const totalPendapatan = async (mulai, akhir) => {
  const { data } = await client.get('/accounting/laporan/laba-rugi', { params: { tanggal_mulai: mulai, tanggal_akhir: akhir } })
  return data.total_pendapatan
}

function Hitungan({ judulKosong, formulir, hasil, galat }) {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_minmax(0,26rem)]">
      <div className="panel p-5 sm:p-7">{formulir}</div>
      <div aria-live="polite">
        {galat && <Catatan jenis="bahaya" judul="Belum bisa dihitung">{galat}</Catatan>}
        {!galat && (hasil || <p className="rounded-lg border border-dashed border-garis-kuat px-6 py-14 text-center text-redup">{judulKosong}</p>)}
      </div>
    </div>
  )
}

function useHitungan(url) {
  const [hasil, setHasil] = useState(null)
  const [galat, setGalat] = useState(null)
  const [sibuk, setSibuk] = useState(false)
  const kosongkan = () => { setHasil(null); setGalat(null) }
  const hitung = async (isi) => {
    setSibuk(true)
    kosongkan()
    try {
      setHasil((await client.post(url, isi)).data)
    } catch (err) {
      setGalat(extractError(err, 'Coba lagi sebentar lagi.'))
    }
    setSibuk(false)
  }
  return { hasil, galat, setGalat, sibuk, hitung, kosongkan }
}

function HasilPph({ hasil, bulan, orangPribadi }) {
  if (hasil.omzet_kumulatif_tahun_berjalan > BATAS_SKEMA_FINAL) {
    return <Catatan jenis="perhatian" judul="Tidak bisa dihitung dengan tarif 0,5%">{hasil.catatan}</Catatan>
  }
  return (
    <>
      <Struk
        key={JSON.stringify(hasil)}
        judul="PPh Final UMKM"
        nomor={namaBulan(bulan)}
        baris={[
          { label: 'Omzet bulan ini', nilai: hasil.omzet_bulan_ini },
          { label: 'Omzet sejak Januari', nilai: hasil.omzet_kumulatif_tahun_berjalan },
          { label: 'Omzet kena pajak', nilai: hasil.omzet_kena_pajak },
          { label: 'Tarif', teks: '0,5%' },
        ]}
        total={{ label: 'PPh terutang', nilai: hasil.pph_final_terutang }}
        catatan={hasil.catatan}
      />
      {!orangPribadi && (
        <Catatan jenis="perhatian" judul="Pastikan usahanya masih boleh memakai tarif ini" className="mt-4">
          Aturan untuk CV, firma, dan PT berubah lewat PP 20/2026 dan bergantung pada tahun terdaftarnya. Kalkulator ini belum memeriksa syarat itu.
        </Catatan>
      )}
    </>
  )
}

function PphFinal() {
  const [data, setData] = useState({ bulan: localDateStr(new Date()).slice(0, 7), orangPribadi: true, omzet: '', sebelumnya: '' })
  const [mengambil, setMengambil] = useState(false)
  const { hasil, galat, setGalat, sibuk, hitung, kosongkan } = useHitungan('/accounting/pajak/pph-final-umkm')
  const ubah = (isi) => { setData({ ...data, ...isi }); kosongkan() }
  const [tahun, bulan] = data.bulan.split('-').map(Number)

  const ambilOmzet = async () => {
    setMengambil(true)
    try {
      const [omzet, sebelumnya] = await Promise.all([
        totalPendapatan(`${data.bulan}-01`, hariTerakhir(tahun, bulan)),
        bulan > 1 ? totalPendapatan(`${tahun}-01-01`, hariTerakhir(tahun, bulan - 1)) : 0,
      ])
      ubah({ omzet: String(omzet), sebelumnya: String(sebelumnya) })
    } catch (err) {
      setGalat(extractError(err, 'Omzet dari pembukuan belum bisa diambil.'))
    }
    setMengambil(false)
  }
  const kirim = (e) => {
    e.preventDefault()
    hitung({ omzet_bulan_ini: Number(data.omzet) || 0, omzet_kumulatif_sebelum_bulan_ini: Number(data.sebelumnya) || 0, wp_orang_pribadi: data.orangPribadi })
  }

  return (
    <Hitungan
      judulKosong="Hasil hitungan muncul di sini."
      galat={galat}
      hasil={hasil && <HasilPph hasil={hasil} bulan={data.bulan} orangPribadi={data.orangPribadi} />}
      formulir={(
        <form onSubmit={kirim} className="space-y-6">
          <div>
            <p className="label">Pemilik usaha</p>
            <Segmen label="Pemilik usaha" nilai={data.orangPribadi} onPilih={(orangPribadi) => ubah({ orangPribadi })} pilihan={[{ nilai: true, label: 'Orang pribadi' }, { nilai: false, label: 'Badan (CV, PT)' }]} />
            <p className="mt-2 text-sm text-redup">{data.orangPribadi ? 'Omzet setahun sampai Rp500 juta tidak kena PPh. Di atasnya kena 0,5%.' : 'Tidak ada bagian omzet yang bebas. Tarif 0,5% dihitung dari rupiah pertama.'}</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Bulan">{(a) => <input {...a} type="month" required value={data.bulan} onChange={(e) => e.target.value && ubah({ bulan: e.target.value })} className="isian w-48" />}</Field>
            <button type="button" onClick={ambilOmzet} disabled={mengambil} className="tombol tombol-biasa min-h-11">{mengambil ? 'Mengambil' : 'Ambil omzet dari pembukuan'}</button>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldNominal label={`Omzet ${namaBulan(data.bulan)}`} required nilai={data.omzet} onUbah={(omzet) => ubah({ omzet })} keterangan="Penjualan kotor, sebelum dikurangi biaya." />
            <FieldNominal label="Omzet bulan-bulan sebelumnya" opsional nilai={data.sebelumnya} onUbah={(sebelumnya) => ubah({ sebelumnya })} keterangan={bulan > 1 ? `Januari sampai ${namaBulan(`${tahun}-${bulan - 1}`)}.` : 'Kosongkan untuk Januari.'} />
          </div>
          <button type="submit" disabled={sibuk || !data.omzet} className="tombol tombol-utama">{sibuk ? 'Menghitung' : 'Hitung PPh'}</button>
        </form>
      )}
    />
  )
}

function Ppn() {
  const [data, setData] = useState({ nilai: '', termasuk: false, mewah: false })
  const { hasil, galat, sibuk, hitung, kosongkan } = useHitungan('/accounting/pajak/ppn')
  const ubah = (isi) => { setData({ ...data, ...isi }); kosongkan() }
  const kirim = (e) => {
    e.preventDefault()
    hitung({ nilai: Number(data.nilai) || 0, sudah_termasuk_ppn: data.termasuk, barang_mewah: data.mewah })
  }
  return (
    <Hitungan
      judulKosong="Hasil hitungan muncul di sini."
      galat={galat}
      hasil={hasil && (
        <Struk
          key={JSON.stringify(hasil)}
          judul="PPN"
          nomor={`${(hasil.tarif_digunakan * 100).toLocaleString('id-ID')}%`}
          baris={[{ label: 'Harga sebelum PPN', nilai: hasil.dasar_pengenaan_pajak }, { label: 'PPN', nilai: hasil.ppn }]}
          total={{ label: 'Harga dengan PPN', nilai: hasil.harga_termasuk_ppn }}
          catatan={hasil.catatan}
        />
      )}
      formulir={(
        <form onSubmit={kirim} className="space-y-6">
          <FieldNominal label="Harga barang atau jasa" required nilai={data.nilai} onUbah={(nilai) => ubah({ nilai })} />
          <div>
            <p className="label">Harga di atas</p>
            <Segmen label="Harga di atas" nilai={data.termasuk} onPilih={(termasuk) => ubah({ termasuk })} pilihan={[{ nilai: false, label: 'Belum termasuk PPN' }, { nilai: true, label: 'Sudah termasuk PPN' }]} />
          </div>
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={data.mewah} onChange={(e) => ubah({ mewah: e.target.checked })} className="mt-1 size-4.5 accent-pandan" />
            <span>Barang mewah<span className="block text-sm text-redup">Barang yang kena PPnBM, misalnya mobil dan hunian mewah. Tarifnya 12%.</span></span>
          </label>
          <button type="submit" disabled={sibuk || !data.nilai} className="tombol tombol-utama">{sibuk ? 'Menghitung' : 'Hitung PPN'}</button>
          <p className="text-sm text-redup">PPN hanya boleh dipungut oleh usaha yang sudah dikukuhkan sebagai Pengusaha Kena Pajak.</p>
        </form>
      )}
    />
  )
}

export default function PajakPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const jenis = searchParams.get('jenis') === 'ppn' ? 'ppn' : 'pph'
  return (
    <>
      <JudulHalaman judul="Hitung pajak" keterangan="Alat bantu hitung. Cocokkan dengan pajak.go.id atau konsultan sebelum membayar.">
        <button type="button" onClick={openTaxConsultation} className="tombol tombol-biasa"><MessageCircle size={18} /> Tanya soal pajak</button>
      </JudulHalaman>
      <Segmen label="Jenis pajak" className="mb-5" nilai={jenis} onPilih={(j) => setSearchParams({ jenis: j }, { replace: true })} pilihan={[{ nilai: 'pph', label: 'PPh Final UMKM' }, { nilai: 'ppn', label: 'PPN' }]} />
      {jenis === 'pph' ? <PphFinal /> : <Ppn />}
    </>
  )
}

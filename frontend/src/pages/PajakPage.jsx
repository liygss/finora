import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import Struk from '../components/Struk'
import { Catatan, Field, FieldNominal, JudulHalaman, Segmen } from '../components/ui'
import { openTaxConsultation } from '../utils/chatbotEvents'
import { localDateStr, namaBulan } from '../utils/formatters'

const WAJIB_PAJAK = [
  { nilai: 'orang_pribadi', label: 'Orang pribadi' },
  { nilai: 'pt_perorangan', label: 'PT perorangan' },
  { nilai: 'koperasi', label: 'Koperasi' },
  { nilai: 'cv', label: 'CV' },
  { nilai: 'firma', label: 'Firma' },
  { nilai: 'pt', label: 'PT' },
  { nilai: 'bumdes', label: 'BUMDes' },
]
const PENGHASILAN = [
  { nilai: 'usaha', label: 'Usaha', isi: 'Dagang, produksi, atau jasa umum seperti laundry dan bengkel.' },
  { nilai: 'jasa_keahlian', label: 'Jasa keahlian', isi: 'Pekerjaan bebas seperti dokter, konsultan, agen asuransi, dan kreator konten.' },
  { nilai: 'final_lain', label: 'Sewa bangunan atau konstruksi', isi: 'Penghasilan yang punya tarif PPh final sendiri.' },
]
const PERLU_TANGGAL_TERDAFTAR = ['koperasi', 'cv', 'firma', 'pt', 'bumdes']
const OMZET_DIGABUNG = ['orang_pribadi', 'pt_perorangan', 'koperasi']

const hariTerakhir = (tahun, bulan) => localDateStr(new Date(tahun, bulan, 0))
const totalPendapatan = async (mulai, akhir) => {
  const { data } = await client.get('/accounting/laporan/laba-rugi', { params: { tanggal_mulai: mulai, tanggal_akhir: akhir } })
  return data.total_pendapatan
}

function Hitungan({ judulKosong, formulir, hasil, galat }) {
  return (
    <div className="@container">
      <div className="grid items-start gap-8 @4xl:grid-cols-[1fr_minmax(0,26rem)]">
        <div className="panel p-5 sm:p-7">{formulir}</div>
        <div aria-live="polite">
          {galat && <Catatan jenis="bahaya" judul="Belum bisa dihitung">{galat}</Catatan>}
          {!galat && (hasil || <p className="rounded-lg border border-dashed border-garis-kuat px-6 py-14 text-center text-redup">{judulKosong}</p>)}
        </div>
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

function HasilPph({ hasil, data }) {
  if (hasil.kelayakan !== 'bisa') {
    return (
      <Catatan jenis="perhatian" judul={hasil.kelayakan === 'tidak_bisa' ? 'Tarif 0,5% tidak bisa dipakai' : 'Belum bisa dipastikan'}>
        <p>{hasil.catatan}</p>
        {hasil.dasar_hukum && <p className="mt-2 text-sm">Dasar: {hasil.dasar_hukum}.</p>}
        {hasil.kelayakan === 'tidak_bisa' && data.jenis === 'orang_pribadi' && data.penghasilan !== 'final_lain' && (
          <p className="mt-2"><Link to="/spt" className="tautan">Hitung dengan tarif umum di SPT Tahunan</Link></p>
        )}
      </Catatan>
    )
  }
  return (
    <>
      <Struk
        key={JSON.stringify(hasil)}
        judul="PPh Final UMKM"
        nomor={namaBulan(data.bulan)}
        baris={[
          { label: 'Omzet bulan ini', nilai: hasil.omzet_bulan_ini },
          { label: 'Omzet sejak Januari', nilai: hasil.omzet_kumulatif_tahun_berjalan },
          { label: 'Omzet kena pajak', nilai: hasil.omzet_kena_pajak },
          { label: 'Tarif', teks: '0,5%' },
        ]}
        total={{ label: 'PPh terutang', nilai: hasil.pph_final_terutang }}
        catatan={hasil.catatan}
      />
      <p className="mt-4 text-sm text-redup">Dasar: {hasil.dasar_hukum}.</p>
    </>
  )
}

function Pilihan({ label, nilai, onPilih, pilihan, keterangan }) {
  return (
    <Field label={label} keterangan={keterangan}>
      {(a) => <select {...a} value={nilai} onChange={(e) => onPilih(e.target.value)} className="isian">{pilihan.map((p) => <option key={p.nilai} value={p.nilai}>{p.label}</option>)}</select>}
    </Field>
  )
}

function PphFinal() {
  const [data, setData] = useState({
    bulan: localDateStr(new Date()).slice(0, 7), jenis: 'orang_pribadi', penghasilan: 'usaha', terdaftar: '',
    tahunLalu: '', lainTahunLalu: '', pernahKeluar: false, omzet: '', sebelumnya: '',
  })
  const [mengambil, setMengambil] = useState(false)
  const { hasil, galat, setGalat, sibuk, hitung, kosongkan } = useHitungan('/accounting/pajak/pph-final-umkm')
  const ubah = (isi) => { setData({ ...data, ...isi }); kosongkan() }
  const [tahun, bulan] = data.bulan.split('-').map(Number)
  const perluTanggal = PERLU_TANGGAL_TERDAFTAR.includes(data.jenis)
  const omzetDigabung = OMZET_DIGABUNG.includes(data.jenis)

  const ambilOmzet = async () => {
    setMengambil(true)
    try {
      const [omzet, sebelumnya, tahunLalu] = await Promise.all([
        totalPendapatan(`${data.bulan}-01`, hariTerakhir(tahun, bulan)),
        bulan > 1 ? totalPendapatan(`${tahun}-01-01`, hariTerakhir(tahun, bulan - 1)) : 0,
        totalPendapatan(`${tahun - 1}-01-01`, `${tahun - 1}-12-31`),
      ])
      ubah({ omzet: String(omzet), sebelumnya: String(sebelumnya), ...(tahunLalu && { tahunLalu: String(tahunLalu) }) })
    } catch (err) {
      setGalat(extractError(err, 'Omzet dari pembukuan belum bisa diambil.'))
    }
    setMengambil(false)
  }
  const kirim = (e) => {
    e.preventDefault()
    hitung({
      tahun_pajak: tahun,
      jenis_wajib_pajak: data.jenis,
      jenis_penghasilan: data.penghasilan,
      tanggal_terdaftar: (perluTanggal && data.terdaftar) || null,
      omzet_tahun_lalu: Number(data.tahunLalu),
      omzet_lain_tahun_lalu: omzetDigabung ? Number(data.lainTahunLalu) : 0,
      pernah_keluar_skema: data.pernahKeluar,
      omzet_bulan_ini: Number(data.omzet),
      omzet_kumulatif_sebelum_bulan_ini: Number(data.sebelumnya),
    })
  }

  return (
    <Hitungan
      judulKosong="Hasil hitungan muncul di sini."
      galat={galat}
      hasil={hasil && <HasilPph hasil={hasil} data={data} />}
      formulir={(
        <form onSubmit={kirim} className="space-y-8">
          <fieldset className="space-y-5">
            <legend className="mb-4 font-semibold">Usahanya</legend>
            <div className="grid gap-5 sm:grid-cols-2">
              <Pilihan label="Jenis wajib pajak" nilai={data.jenis} onPilih={(jenis) => ubah({ jenis })} pilihan={WAJIB_PAJAK} />
              <Pilihan label="Jenis penghasilan" nilai={data.penghasilan} onPilih={(penghasilan) => ubah({ penghasilan })} pilihan={PENGHASILAN} keterangan={PENGHASILAN.find((p) => p.nilai === data.penghasilan).isi} />
              {perluTanggal && (
                <Field label="Tanggal terdaftar" keterangan="Tanggal NPWP usaha terbit. Menentukan sampai kapan tarif 0,5% boleh dipakai.">
                  {(a) => <input {...a} type="date" required value={data.terdaftar} onChange={(e) => ubah({ terdaftar: e.target.value })} className="isian" />}
                </Field>
              )}
            </div>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" checked={data.pernahKeluar} onChange={(e) => ubah({ pernahKeluar: e.target.checked })} className="mt-1 size-4.5 shrink-0 accent-pandan" />
              <span>Pernah pindah ke tarif umum<span className="block text-sm text-redup">Karena memilih sendiri lewat pemberitahuan ke kantor pajak{tahun > 2027 && ', atau karena omzet gabungannya pernah lewat Rp4,8 miliar'}.</span></span>
            </label>
          </fieldset>
          <fieldset className="space-y-5 border-t border-garis pt-6">
            <legend className="sr-only">Omzet</legend>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Bulan yang dihitung">{(a) => <input {...a} type="month" required value={data.bulan} onChange={(e) => e.target.value && ubah({ bulan: e.target.value })} className="isian w-48" />}</Field>
              <button type="button" onClick={ambilOmzet} disabled={mengambil} className="tombol tombol-biasa min-h-11">{mengambil ? 'Mengambil' : 'Ambil omzet dari pembukuan'}</button>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <FieldNominal label={`Omzet ${namaBulan(data.bulan)}`} required nilai={data.omzet} onUbah={(omzet) => ubah({ omzet })} keterangan="Penjualan kotor, sebelum dikurangi biaya." />
              <FieldNominal label="Omzet bulan-bulan sebelumnya" opsional nilai={data.sebelumnya} onUbah={(sebelumnya) => ubah({ sebelumnya })} keterangan={bulan > 1 ? `Januari sampai ${namaBulan(`${tahun}-${bulan - 1}`)}.` : 'Kosongkan untuk Januari.'} />
              <FieldNominal label={`Omzet usaha setahun ${tahun - 1}`} required nilai={data.tahunLalu} onUbah={(tahunLalu) => ubah({ tahunLalu })} keterangan="Isi 0 kalau waktu itu belum ada usaha." />
              {omzetDigabung && (
                <FieldNominal
                  label={`Omzet lain ${tahun - 1}`} opsional nilai={data.lainTahunLalu} onUbah={(lainTahunLalu) => ubah({ lainTahunLalu })}
                  keterangan={data.jenis === 'koperasi' ? 'Dari luar negeri atau yang kena PPh final lain.' : 'Dari pekerjaan bebas, pasangan, PT perorangan milik sendiri, luar negeri, atau yang kena PPh final lain.'}
                />
              )}
            </div>
          </fieldset>
          <button type="submit" disabled={sibuk || !data.omzet || !data.tahunLalu} className="tombol tombol-utama">{sibuk ? 'Menghitung' : 'Hitung PPh'}</button>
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
            <input type="checkbox" checked={data.mewah} onChange={(e) => ubah({ mewah: e.target.checked })} className="mt-1 size-4.5 shrink-0 accent-pandan" />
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

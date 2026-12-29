import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { ArrowLeft, ArrowRight, Printer, Trash2 } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { HartaUtang, Identitas, KreditPajak, Penghasilan, Tanggungan } from '../components/spt/BagianIsian'
import HasilSpt from '../components/spt/HasilSpt'
import { Catatan, Gagal, JudulHalaman, Konfirmasi, Kosong, Panel, Rangka } from '../components/ui'
import { BAGIAN_SPT, dariServer, labelJenis, sptContoh, sptKosong, untukServer } from '../data/spt'
import useData from '../hooks/useData'
import { cetakSpt } from '../utils/cetakSpt'
import { waktuLalu } from '../utils/formatters'

const ISI = { identitas: Identitas, penghasilan: Penghasilan, kredit: KreditPajak, harta: HartaUtang, tanggungan: Tanggungan }

const ubahDi = (data, [kunci, ...sisa], nilai) => ({ ...data, [kunci]: sisa.length ? ubahDi(data[kunci], sisa, nilai) : nilai })

function DaftarDraf({ onBuka, onBaru, onContoh }) {
  const { data, galat, muat } = useData('/spt')
  const [akanDihapus, setAkanDihapus] = useState(null)
  const [sibuk, setSibuk] = useState(false)
  const hapus = async () => {
    setSibuk(true)
    try {
      await client.delete(`/spt/${akanDihapus.id}`)
      toast.success('Kertas kerja dihapus')
      muat()
    } catch (err) {
      toast.error(extractError(err, 'Belum bisa dihapus. Coba lagi.'))
    }
    setSibuk(false)
    setAkanDihapus(null)
  }
  return (
    <>
      <JudulHalaman judul="SPT Tahunan Orang Pribadi" keterangan="Hitung dulu di sini, lalu salin angkanya ke Coretax. Hasilnya kertas kerja, bukan formulir resmi.">
        <button type="button" onClick={onBaru} className="tombol tombol-utama">Mulai kertas kerja</button>
      </JudulHalaman>
      <Panel judul="Kertas kerja tersimpan" padat>
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {!data && !galat && <Rangka baris={3} />}
        {data?.items.length === 0 && <Kosong judul="Belum ada kertas kerja" aksi={['1770', '1770S'].map((j) => <button key={j} type="button" className="tombol tombol-biasa" onClick={() => onContoh(j)}>Contoh {labelJenis(j).toLowerCase()}</button>)}>Lihat dulu contoh yang sudah terisi kalau baru pertama kali.</Kosong>}
        {data?.items.length > 0 && (
          <ul>
            {data.items.map((d) => (
              <li key={d.id} className="flex items-center gap-3 border-b border-garis px-5 py-3 last:border-0">
                <button type="button" onClick={() => onBuka(d)} className="flex flex-1 flex-wrap items-baseline gap-x-6 gap-y-0.5 py-1 text-left hover:underline">
                  <span className="font-mono text-lg">{d.tahun_pajak}</span>
                  <span className="flex-1 basis-40 font-medium">{d.data.identitas.nama || 'Tanpa nama'}</span>
                  <span className="text-sm text-redup">{labelJenis(d.form_type)}, diubah {waktuLalu(d.updated_at)}</span>
                </button>
                <button type="button" onClick={() => setAkanDihapus(d)} className="tombol-ikon" aria-label={`Hapus kertas kerja ${d.tahun_pajak}`}><Trash2 size={18} /></button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {akanDihapus && <Konfirmasi judul={`Hapus kertas kerja ${akanDihapus.tahun_pajak}?`} labelYa="Hapus" sibuk={sibuk} onYa={hapus} onTutup={() => setAkanDihapus(null)}>Isiannya tidak bisa dikembalikan.</Konfirmasi>}
    </>
  )
}

function KertasKerja({ awal, onTutup }) {
  const [spt, setSpt] = useState(awal.spt)
  const [id, setId] = useState(awal.id)
  const [bagian, setBagian] = useState(awal.id || awal.contoh ? 'hasil' : 'identitas')
  const [hasil, setHasil] = useState(null)
  const [galat, setGalat] = useState(null)
  const [menyimpan, setMenyimpan] = useState(false)
  const [berubah, setBerubah] = useState(false)
  const permintaan = useRef(0)

  const jenis = spt.identitas.jenis_form
  const ubah = (jalur, nilai) => { setSpt((lama) => ubahDi(lama, jalur, nilai)); setBerubah(true) }

  useEffect(() => {
    if (bagian !== 'hasil') return
    const nomor = ++permintaan.current
    client.post('/spt/hitung', { form_type: jenis, data: untukServer(spt) })
      .then(({ data }) => { if (nomor === permintaan.current) { setHasil(data); setGalat(null) } })
      .catch((err) => { if (nomor === permintaan.current) setGalat(extractError(err, 'Pajak belum bisa dihitung. Periksa isiannya.')) })
  }, [bagian, jenis, spt])

  const simpan = async () => {
    setMenyimpan(true)
    const kirim = { form_type: jenis, tahun_pajak: spt.identitas.tahun_pajak, status: 'DRAFT', data: untukServer(spt) }
    try {
      const { data } = id ? await client.put(`/spt/${id}`, kirim) : await client.post('/spt', kirim)
      setId(data.id)
      setBerubah(false)
      toast.success('Kertas kerja tersimpan')
    } catch (err) {
      toast.error(extractError(err, 'Belum bisa disimpan. Coba lagi.'))
    }
    setMenyimpan(false)
  }

  const urutan = BAGIAN_SPT.findIndex((b) => b.nilai === bagian)
  const pindah = (nilai) => { setBagian(nilai); window.scrollTo({ top: 0 }) }
  const Isian = ISI[bagian]
  return (
    <>
      <button type="button" onClick={() => onTutup(berubah)} className="tombol tombol-polos -mt-2 mb-2 -ml-4"><ArrowLeft size={18} /> Semua kertas kerja</button>
      <JudulHalaman judul={`SPT ${spt.identitas.tahun_pajak || ''}`} keterangan={`${labelJenis(jenis)}. ${berubah ? 'Ada perubahan yang belum disimpan.' : id ? 'Tersimpan.' : 'Belum disimpan.'}`}>
        {hasil && bagian === 'hasil' && <button type="button" onClick={() => cetakSpt(spt, hasil)} className="tombol tombol-biasa"><Printer size={18} /> Cetak atau PDF</button>}
        <button type="button" onClick={simpan} disabled={menyimpan} className="tombol tombol-utama">{menyimpan ? 'Menyimpan' : 'Simpan'}</button>
      </JudulHalaman>
      <div className="grid items-start gap-5 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Bagian kertas kerja" className="flex overflow-x-auto max-lg:-mx-4 max-lg:border-b max-lg:border-garis max-lg:px-4 sm:max-lg:-mx-6 sm:max-lg:px-6 lg:sticky lg:top-24 lg:flex-col">
          {BAGIAN_SPT.map((b) => (
            <button key={b.nilai} type="button" aria-current={bagian === b.nilai ? 'step' : undefined} onClick={() => pindah(b.nilai)} className="min-h-11 shrink-0 border-garis-kuat px-3 text-left whitespace-nowrap text-redup hover:text-teks aria-[current=step]:border-aksen aria-[current=step]:font-semibold aria-[current=step]:text-teks max-lg:border-b-3 max-lg:border-transparent lg:border-l-3 lg:px-4 lg:whitespace-normal">{b.label}</button>
          ))}
        </nav>
        <div>
          <div className="panel p-5 sm:p-7">
            {bagian !== 'hasil' && <Isian spt={spt} ubah={ubah} onJenis={(j) => ubah(['identitas', 'jenis_form'], j)} />}
            {bagian === 'hasil' && galat && <Catatan jenis="bahaya" judul="Belum bisa dihitung">{galat}</Catatan>}
            {bagian === 'hasil' && !galat && (hasil ? <HasilSpt spt={spt} hasil={hasil} ubah={ubah} /> : <Rangka baris={8} />)}
          </div>
          <div className="mt-4 flex justify-between gap-3">
            {urutan > 0 ? <button type="button" onClick={() => pindah(BAGIAN_SPT[urutan - 1].nilai)} className="tombol tombol-polos"><ArrowLeft size={18} /> {BAGIAN_SPT[urutan - 1].label}</button> : <span />}
            {bagian !== 'hasil' && <button type="button" onClick={() => pindah(BAGIAN_SPT[urutan + 1].nilai)} className="tombol tombol-biasa">{BAGIAN_SPT[urutan + 1].label} <ArrowRight size={18} /></button>}
          </div>
        </div>
      </div>
    </>
  )
}

export default function SptPage() {
  const [dibuka, setDibuka] = useState(null)
  const [tinggalkan, setTinggalkan] = useState(false)
  if (!dibuka) {
    return (
      <DaftarDraf
        onBuka={(d) => setDibuka({ id: d.id, spt: dariServer(d.data) })}
        onBaru={() => setDibuka({ id: null, spt: sptKosong() })}
        onContoh={(j) => setDibuka({ id: null, contoh: true, spt: sptContoh(j) })}
      />
    )
  }
  return (
    <>
      <KertasKerja awal={dibuka} onTutup={(berubah) => (berubah ? setTinggalkan(true) : setDibuka(null))} />
      {tinggalkan && <Konfirmasi judul="Tinggalkan tanpa menyimpan?" labelYa="Tinggalkan" onYa={() => { setTinggalkan(false); setDibuka(null) }} onTutup={() => setTinggalkan(false)}>Perubahan terakhir di kertas kerja ini akan hilang.</Konfirmasi>}
    </>
  )
}

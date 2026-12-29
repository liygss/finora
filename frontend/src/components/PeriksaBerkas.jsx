import { useState } from 'react'
import { Check } from 'lucide-react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import useData from '../hooks/useData'
import { notifyDataChanged } from '../utils/dashboardStore'
import { formatNumber } from '../utils/formatters'
import TinjauanJurnal from './TinjauanJurnal'
import { Gagal, Kosong, Panel, Rangka } from './ui'

const TAHAP = ['Diunggah', 'Dibaca', 'Diperiksa', 'Disimpan']

function Tahapan({ aktif }) {
  return (
    <ol className="grid grid-cols-4 border-b border-garis text-sm">
      {TAHAP.map((nama, i) => (
        <li
          key={nama}
          aria-current={i === aktif ? 'step' : undefined}
          className={`flex items-center gap-1.5 border-t-4 px-2.5 py-2.5 sm:px-5 ${i < aktif ? 'border-pandan text-redup' : i === aktif ? 'border-kuning font-semibold' : 'border-garis text-redup'}`}
        >
          {i < aktif && <Check size={15} className="shrink-0 text-aksen max-sm:hidden" aria-label="selesai" />} {nama}
        </li>
      ))}
    </ol>
  )
}

export default function PeriksaBerkas({ berkas, onTersimpan, onHapus, onTanya, onTutup }) {
  const { data: tinjauan, galat, memuat, muat } = useData(`/upload/${berkas.id}/tinjauan`)
  const [menyimpan, setMenyimpan] = useState(false)
  const [galatSimpan, setGalatSimpan] = useState(null)

  const simpan = async () => {
    setMenyimpan(true)
    setGalatSimpan(null)
    try {
      const { data } = await client.post(`/upload/${berkas.id}/commit`)
      notifyDataChanged()
      onTersimpan(data.journal_count)
    } catch (err) {
      setGalatSimpan(extractError(err, 'Berkas belum bisa disimpan. Coba lagi.'))
      setMenyimpan(false)
    }
  }

  const jumlah = tinjauan?.jurnal.length ?? 0
  const bisaDisimpan = tinjauan && (!tinjauan.berisi_transaksi || jumlah > 0)
  return (
    <Panel
      judul={berkas.original_filename}
      keterangan="Belum ada yang masuk jurnal sampai Anda menyimpannya."
      aksi={onTutup && <button type="button" onClick={onTutup} className="tombol tombol-polos -mx-4 -my-1">Nanti saja</button>}
      padat
      kaki={(
        <>
          {galatSimpan && <p role="alert" className="mb-3 text-bahaya">{galatSimpan}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {bisaDisimpan && (
              <button type="button" onClick={simpan} disabled={menyimpan} className="tombol tombol-utama">
                {menyimpan ? 'Menyimpan' : tinjauan.berisi_transaksi ? `Simpan ${formatNumber(jumlah)} jurnal` : 'Simpan berkas'}
              </button>
            )}
            {onTanya && tinjauan && <button type="button" onClick={onTanya} disabled={menyimpan} className="tombol tombol-biasa">Tanya asisten</button>}
            <button type="button" onClick={onHapus} disabled={menyimpan} className="tombol tombol-polos text-bahaya">Hapus berkas</button>
          </div>
        </>
      )}
    >
      <Tahapan aktif={menyimpan ? 3 : memuat ? 1 : 2} />
      {memuat && <Rangka baris={5} />}
      {galat && <Gagal pesan={galat} onUlang={muat} />}
      {tinjauan && !tinjauan.berisi_transaksi && (
        <Kosong judul="Tidak ada daftar transaksi di berkas ini">Kalau disimpan, isinya bisa ditanyakan ke asisten tetapi tidak menambah jurnal.</Kosong>
      )}
      {tinjauan?.berisi_transaksi && <TinjauanJurnal tinjauan={tinjauan} />}
      {tinjauan?.berisi_transaksi && jumlah === 0 && (
        <p className="px-5 py-4">Belum ada baris yang bisa dicatat. Perbaiki berkas asalnya, lalu unggah lagi.</p>
      )}
    </Panel>
  )
}

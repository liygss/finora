import { useState } from 'react'
import toast from 'react-hot-toast'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { Catatan, Gagal, JudulHalaman, Kosong, Modal, Panel, Rangka, Status, Uang } from '../components/ui'
import useData from '../hooks/useData'
import { notifyDataChanged } from '../utils/dashboardStore'
import { formatDate } from '../utils/formatters'

function Tinjauan({ tahun, onSelesai, onTutup }) {
  const { data, galat, muat } = useData(`/accounting/tutup-buku/${tahun}/review`)
  const [setuju, setSetuju] = useState(false)
  const [menutup, setMenutup] = useState(false)
  const [galatTutup, setGalatTutup] = useState(null)

  const tutup = async () => {
    setMenutup(true)
    setGalatTutup(null)
    try {
      const { data: hasil } = await client.post('/accounting/tutup-buku', { tahun })
      onSelesai(hasil)
    } catch (err) {
      setGalatTutup(extractError(err, 'Buku belum bisa ditutup. Coba lagi.'))
      setMenutup(false)
    }
  }

  return (
    <Modal judul={`Tutup buku ${tahun}`} keterangan="Periksa hasil akhirnya sebelum dikunci." onTutup={onTutup}>
      {galat && <Gagal pesan={galat} onUlang={muat} />}
      {!data && !galat && <Rangka baris={5} />}
      {data && (
        <>
          <table className="tabel -mx-2">
            <tbody>
              <tr><td>Pendapatan, {data.pendapatan.length} akun</td><td className="angka"><Uang nilai={data.total_pendapatan} /></td></tr>
              <tr><td>Beban, {data.beban.length} akun</td><td className="angka"><Uang nilai={data.total_beban} /></td></tr>
              {data.prive > 0 && <tr><td>Prive</td><td className="angka"><Uang nilai={data.prive} /></td></tr>}
            </tbody>
            <tfoot><tr><td>{data.laba_bersih < 0 ? 'Rugi, mengurangi modal' : 'Laba, dipindahkan ke modal'}</td><td className="angka"><Uang nilai={data.laba_bersih} /></td></tr></tfoot>
          </table>
          <Catatan jenis="perhatian" className="mt-5">Satu jurnal penutup dibuat, saldo pendapatan dan beban kembali nol, dan transaksi tahun {tahun} tidak bisa ditambah lagi. Tindakan ini tidak bisa dibatalkan dari aplikasi.</Catatan>
          <label className="mt-5 flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} className="mt-1 size-4.5 accent-pandan" />
            Semua transaksi {tahun} sudah dicatat, termasuk penyesuaian.
          </label>
          {galatTutup && <p role="alert" className="mt-4 text-bahaya">{galatTutup}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={onTutup} className="tombol tombol-biasa">Batal</button>
            <button type="button" onClick={tutup} disabled={!setuju || menutup} className="tombol tombol-utama">{menutup ? 'Menutup' : `Tutup buku ${tahun}`}</button>
          </div>
        </>
      )}
    </Modal>
  )
}

export default function TutupBukuPage() {
  const { data, galat, memuat, muat } = useData('/accounting/tutup-buku/status')
  const [dipilih, setDipilih] = useState(null)
  const selesai = (hasil) => {
    setDipilih(null)
    toast.success(`Buku ${hasil.tahun} ditutup. Jurnal penutup ${hasil.jurnal_penutup_no_bukti}.`)
    notifyDataChanged()
    muat()
  }
  return (
    <>
      <JudulHalaman judul="Tutup buku" keterangan="Dilakukan sekali setahun, setelah semua transaksi dan penyesuaian dicatat." />
      <Panel padat>
        {galat && <Gagal pesan={galat} onUlang={muat} />}
        {memuat && !data && <Rangka baris={4} />}
        {data?.length === 0 && <Kosong judul="Belum ada tahun yang bisa ditutup">Tahun buku muncul di sini setelah ada transaksi.</Kosong>}
        {data?.length > 0 && (
          <ul>
            {[...data].sort((a, b) => b.tahun - a.tahun).map((t) => (
              <li key={t.tahun} className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-garis px-5 py-5 last:border-0">
                <span className="font-mono text-2xl">{t.tahun}</span>
                <div className="flex-1 basis-48">
                  {t.is_closed ? <Status jenis="baik">Sudah ditutup</Status> : <Status>Masih terbuka</Status>}
                  {t.is_closed && <p className="mt-1 text-sm text-redup">Pada {formatDate(t.tanggal_tutup)}, {t.laba_bersih < 0 ? 'rugi' : 'laba'} <Uang nilai={Math.abs(t.laba_bersih)} /></p>}
                </div>
                {!t.is_closed && <button type="button" onClick={() => setDipilih(t.tahun)} className="tombol tombol-biasa">Periksa dan tutup</button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {dipilih && <Tinjauan tahun={dipilih} onSelesai={selesai} onTutup={() => setDipilih(null)} />}
    </>
  )
}

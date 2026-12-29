import { useState } from 'react'
import client from '../../api/client'
import { extractError } from '../../api/extractError'
import { localDateStr } from '../../utils/formatters'
import { Field, FieldNominal, Modal, Segmen, Uang } from '../ui'

const JENIS = [{ nilai: 'perlengkapan', label: 'Perlengkapan terpakai' }, { nilai: 'penyusutan', label: 'Penyusutan aset' }]

export default function FormPenyesuaian({ nomorBerikutnya, onTersimpan, onTutup }) {
  const [jenis, setJenis] = useState('perlengkapan')
  const [data, setData] = useState({
    no_bukti: nomorBerikutnya, tanggal: localDateStr(new Date()), nilai_terpakai: '', harga_perolehan: '', nilai_residu: '', umur_ekonomis_tahun: '4', bulan_penyusutan: '1',
  })
  const [galat, setGalat] = useState(null)
  const [menyimpan, setMenyimpan] = useState(false)
  const isi = (kunci) => (nilai) => setData({ ...data, [kunci]: nilai })
  const angka = (kunci) => Number(data[kunci]) || 0

  const susut = angka('umur_ekonomis_tahun') > 0
    ? ((angka('harga_perolehan') - angka('nilai_residu')) / (angka('umur_ekonomis_tahun') * 12)) * angka('bulan_penyusutan')
    : 0
  const nilai = jenis === 'perlengkapan' ? angka('nilai_terpakai') : susut

  const simpan = async (e) => {
    e.preventDefault()
    setMenyimpan(true)
    setGalat(null)
    const { no_bukti, tanggal } = data
    const kirim = jenis === 'perlengkapan'
      ? { no_bukti, tanggal, nilai_terpakai: angka('nilai_terpakai') }
      : { no_bukti, tanggal, harga_perolehan: angka('harga_perolehan'), nilai_residu: angka('nilai_residu'), umur_ekonomis_tahun: angka('umur_ekonomis_tahun'), bulan_penyusutan: angka('bulan_penyusutan') }
    try {
      onTersimpan((await client.post(`/accounting/jurnal-penyesuaian/${jenis}`, kirim)).data)
    } catch (err) {
      setGalat(extractError(err, 'Penyesuaian belum bisa disimpan. Coba lagi.'))
      setMenyimpan(false)
    }
  }

  return (
    <Modal judul="Jurnal penyesuaian" keterangan="Dicatat di akhir bulan atau akhir tahun, sebelum laporan dibuat." onTutup={onTutup}>
      <form onSubmit={simpan} className="space-y-5">
        <Segmen label="Jenis penyesuaian" pilihan={JENIS} nilai={jenis} onPilih={setJenis} className="w-full" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal">{(a) => <input {...a} type="date" required value={data.tanggal} onChange={(e) => isi('tanggal')(e.target.value)} className="isian" />}</Field>
          <Field label="Nomor bukti">{(a) => <input {...a} required value={data.no_bukti} onChange={(e) => isi('no_bukti')(e.target.value)} className="isian font-mono text-sm!" />}</Field>
        </div>
        {jenis === 'perlengkapan' ? (
          <FieldNominal label="Nilai yang sudah terpakai" required keterangan="Selisih antara catatan perlengkapan dan sisa di rak." nilai={data.nilai_terpakai} onUbah={isi('nilai_terpakai')} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldNominal label="Harga beli" required nilai={data.harga_perolehan} onUbah={isi('harga_perolehan')} />
            <FieldNominal label="Perkiraan nilai sisa" opsional nilai={data.nilai_residu} onUbah={isi('nilai_residu')} />
            <Field label="Umur pakai (tahun)">{(a) => <input {...a} type="number" min="1" max="50" required value={data.umur_ekonomis_tahun} onChange={(e) => isi('umur_ekonomis_tahun')(e.target.value)} className="isian" />}</Field>
            <Field label="Disusutkan untuk (bulan)">{(a) => <input {...a} type="number" min="1" max="12" required value={data.bulan_penyusutan} onChange={(e) => isi('bulan_penyusutan')(e.target.value)} className="isian" />}</Field>
          </div>
        )}
        <p className="flex flex-wrap items-baseline justify-between gap-2 border-y border-teks py-3">
          <span>{jenis === 'perlengkapan' ? 'Beban Perlengkapan bertambah, Perlengkapan berkurang' : 'Beban penyusutan yang dicatat'}</span>
          <Uang nilai={Math.round(nilai)} className="font-semibold" />
        </p>
        {galat && <p role="alert" className="text-bahaya">{galat}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onTutup} className="tombol tombol-biasa">Batal</button>
          <button type="submit" disabled={menyimpan || nilai <= 0} className="tombol tombol-utama">{menyimpan ? 'Menyimpan' : 'Simpan penyesuaian'}</button>
        </div>
      </form>
    </Modal>
  )
}

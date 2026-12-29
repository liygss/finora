import { Status, Uang } from './ui'

const KATEGORI = { ASET: 'Aset', LIABILITAS: 'Liabilitas', MODAL: 'Modal', PENDAPATAN: 'Pendapatan', BEBAN: 'Beban' }

export function Seimbang({ ya }) {
  return ya ? <Status jenis="baik">Seimbang</Status> : <Status jenis="perhatian">Belum seimbang</Status>
}

export function NeracaSaldo({ data }) {
  return (
    <table className="tabel">
      <thead><tr><th className="hidden @lg:table-cell">Kode</th><th className="w-full">Akun</th><th className="hidden @lg:table-cell">Kelompok</th><th className="angka">Debit</th><th className="angka">Kredit</th></tr></thead>
      <tbody>
        {data.baris.map((b) => (
          <tr key={b.kode_akun}>
            <td className="kode hidden @lg:table-cell">{b.kode_akun}</td><td><span className="kode block @lg:hidden">{b.kode_akun}</span>{b.nama_akun}</td>
            <td className="hidden text-redup @lg:table-cell">{KATEGORI[b.kategori] ?? b.kategori}</td>
            <td className="angka"><Uang nilai={b.debit} kosong /></td><td className="angka"><Uang nilai={b.kredit} kosong /></td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td className="hidden @lg:table-cell" /><td>Total</td><td className="hidden @lg:table-cell" />
          <td className="angka"><Uang nilai={data.total_debit} /></td><td className="angka"><Uang nilai={data.total_kredit} /></td>
        </tr>
      </tfoot>
    </table>
  )
}

function Kelompok({ judul, items, total, catatan = false }) {
  if (items.length === 0 && total === undefined) return null
  return (
    <>
      <tr><td colSpan={3} className="border-b-0! pt-6! pb-1! font-semibold">{judul}</td></tr>
      {items.map((b) => (
        <tr key={b.kode_akun}>
          <td className="kode">{b.kode_akun}</td>
          <td className="w-full">{b.nama_akun}{catatan && b.catatan && <span className="block text-sm text-redup">{b.catatan}</span>}</td>
          <td className="angka"><Uang nilai={b.nilai} /></td>
        </tr>
      ))}
      {total !== undefined && (
        <tr><td colSpan={2} className="border-b-garis-kuat! font-medium">Jumlah {judul.toLowerCase()}</td><td className="angka border-b-garis-kuat!"><Uang nilai={total} /></td></tr>
      )}
    </>
  )
}

function BarisHasil({ label, nilai, utama = false }) {
  return (
    <tr className={utama ? 'bg-pandan text-white' : 'bg-cekung'}>
      <td colSpan={2} className="font-semibold">{label}</td>
      <td className="angka"><Uang nilai={nilai} className={utama ? 'text-white!' : ''} /></td>
    </tr>
  )
}

export function LabaRugi({ data }) {
  return (
    <table className="tabel">
      <tbody>
        <Kelompok judul="Pendapatan" items={data.pendapatan} total={data.total_pendapatan} />
        <Kelompok judul="Harga pokok penjualan" items={data.hpp} total={data.total_hpp} />
        <BarisHasil label="Laba kotor" nilai={data.laba_kotor} />
        <Kelompok judul="Beban operasional" items={data.beban_operasional} total={data.total_beban_operasional} />
        <BarisHasil utama label={data.laba_bersih < 0 ? 'Rugi bersih' : 'Laba bersih'} nilai={data.laba_bersih} />
      </tbody>
    </table>
  )
}

export function PosisiKeuangan({ data }) {
  return (
    <div className="grid @3xl:grid-cols-2 @3xl:divide-x @3xl:divide-garis">
      <table className="tabel self-start">
        <tbody>
          <Kelompok judul="Aset" items={data.aset} />
          <BarisHasil utama label="Total aset" nilai={data.total_aset} />
        </tbody>
      </table>
      <table className="tabel self-start">
        <tbody>
          <Kelompok judul="Liabilitas" items={data.liabilitas} total={data.total_liabilitas} />
          <Kelompok judul="Modal" items={[...data.modal, { kode_akun: '', nama_akun: 'Laba berjalan', nilai: data.laba_rugi_berjalan }]} total={data.total_modal} />
          <BarisHasil utama label="Total liabilitas dan modal" nilai={data.total_liabilitas_dan_modal} />
        </tbody>
      </table>
    </div>
  )
}

export function Calk({ data }) {
  const daftar = (judul, isi) => isi.length > 0 && (
    <section className="px-5 pt-6">
      <h3 className="font-semibold">{judul}</h3>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-redup">{isi.map((b) => <li key={b}>{b}</li>)}</ol>
    </section>
  )
  return (
    <div className="pb-5">
      {daftar('Kebijakan akuntansi', data.kebijakan_akuntansi)}
      <table className="tabel">
        <tbody>
          <Kelompok judul="Rincian aset" items={data.rincian_aset} catatan />
          <Kelompok judul="Rincian liabilitas" items={data.rincian_liabilitas} catatan />
          <Kelompok judul="Rincian pendapatan" items={data.rincian_pendapatan} catatan />
          <Kelompok judul="Rincian beban" items={data.rincian_beban} catatan />
        </tbody>
      </table>
      {daftar('Catatan tambahan', data.catatan_tambahan)}
    </div>
  )
}

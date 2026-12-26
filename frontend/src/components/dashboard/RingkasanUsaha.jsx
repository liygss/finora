import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatNumber, formatRupiahCompact, namaBulan } from '../../utils/formatters'
import { Panel, Segmen, Uang } from '../ui'

const bulanPendek = (ym) => namaBulan(ym).slice(0, 3)

function PosisiUang({ summary }) {
  const { saldo_kas: kas, saldo_bank: bank, total_kas_dan_bank: total, tanggal_per: per } = summary
  const lebarKas = kas > 0 && bank > 0 ? (kas / (kas + bank)) * 100 : kas > 0 ? 100 : 0
  const tanggal = new Date(`${per}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div className="flex flex-col justify-between gap-8 p-5 sm:p-7">
      <div>
        <h2 className="text-kelabu">Kas dan bank per {tanggal}</h2>
        <p className="mt-2 font-mono text-[clamp(30px,5.2vw,52px)] leading-none tracking-tight whitespace-nowrap">
          <span className="mr-2 text-[.5em]">Rp</span>{total < 0 && '-'}{formatNumber(Math.abs(total))}
        </p>
        {total < 0 && <p className="mt-2 max-w-md text-kuning">Saldo minus. Biasanya ada setoran atau penjualan yang belum dicatat.</p>}
      </div>
      <div>
        <div className="flex h-2 gap-0.5 bg-white/12" aria-hidden="true">
          <span className="bg-[#63c5a1]" style={{ width: `${lebarKas}%` }} />
          {bank > 0 && <span className="flex-1 bg-white" />}
        </div>
        <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-2">
          {[['Kas', kas, 'bg-[#63c5a1]'], ['Bank', bank, 'bg-white']].map(([nama, nilai, warna]) => (
            <div key={nama} className="flex items-baseline gap-3">
              <dt className="flex items-center gap-2 text-kelabu"><span className={`size-2.5 ${warna}`} aria-hidden="true" />{nama}</dt>
              <dd><Uang nilai={nilai} className="text-white!" /></dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

function Perubahan({ kini, lalu, naikItuBaik = true }) {
  if (!lalu) return <span className="text-kelabu">-</span>
  const persen = Math.round(((kini - lalu) / Math.abs(lalu)) * 100)
  if (persen === 0) return <span className="text-kelabu">tetap</span>
  const baik = persen > 0 === naikItuBaik
  return <span className={baik ? 'text-[#8fd9bd]' : 'text-kuning'}>{persen > 0 ? 'naik' : 'turun'} {Math.abs(persen)}%</span>
}

function BulanIni({ summary, monthly }) {
  const lalu = monthly.at(-2)
  const baris = [
    ['Pendapatan', summary.pendapatan_bulan_ini, lalu?.pendapatan, true],
    ['Beban', summary.beban_bulan_ini, lalu?.beban, false],
    [summary.laba_rugi_bulan_ini < 0 ? 'Rugi' : 'Laba', summary.laba_rugi_bulan_ini, lalu?.laba_rugi, true],
  ]
  return (
    <div className="border-t border-white/15 p-5 sm:p-7 @2xl:border-t-0 @2xl:border-l">
      <h2 className="text-kelabu">{namaBulan(summary.tanggal_per.slice(0, 7))}{lalu && `, dibanding ${namaBulan(lalu.bulan).split(' ')[0]}`}</h2>
      <table className="mt-2 w-full">
        <tbody>
          {baris.map(([nama, nilai, nilaiLalu, naikItuBaik], i) => (
            <tr key={nama} className={i === 2 ? 'border-t border-white' : 'border-t border-white/15 first:border-t-0'}>
              <th scope="row" className={`py-3 pr-3 text-left ${i === 2 ? 'font-semibold' : 'font-normal'}`}>{nama}</th>
              <td className="angka py-3 text-[15px] @sm:text-[17px]">{nilai < 0 && '-'}{formatNumber(Math.abs(nilai))}</td>
              <td className="w-20 py-3 pl-3 text-right text-sm whitespace-nowrap"><Perubahan kini={nilai} lalu={nilaiLalu} naikItuBaik={naikItuBaik} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-kelabu">Dari {formatNumber(summary.jumlah_transaksi_bulan_ini)} transaksi.</p>
    </div>
  )
}

function TindakLanjut({ alerts }) {
  if (alerts.length === 0) {
    return <Panel judul="Perlu ditindaklanjuti"><p className="text-redup">Tidak ada yang mendesak untuk periode ini.</p></Panel>
  }
  return (
    <Panel judul="Perlu ditindaklanjuti" aksi={<span className="kode">{alerts.length}</span>} padat>
      <ul>
        {alerts.map((a) => (
          <li key={a.judul} className="flex gap-3.5 border-b border-garis px-5 py-4 last:border-0">
            <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 ${{ danger: 'bg-bahaya', warning: 'bg-kuning' }[a.level] ?? 'bg-garis-kuat'}`} />
            <div>
              <p className="font-semibold">{a.level === 'danger' && <span className="text-bahaya">Mendesak: </span>}{a.judul}</p>
              <p className="mt-0.5 text-[15px] text-redup">{a.deskripsi}</p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function PiutangUtang({ data }) {
  const baris = [
    ['Piutang usaha', data.piutang_usaha],
    ['Utang usaha', data.utang_usaha],
    ['Utang pajak', data.utang_pajak],
    ['Utang bank', data.utang_bank],
  ]
  return (
    <Panel judul="Piutang dan utang" padat>
      <table className="tabel">
        <tbody>{baris.map(([nama, nilai]) => <tr key={nama}><td>{nama}</td><td className="angka"><Uang nilai={nilai} /></td></tr>)}</tbody>
        <tfoot><tr><td>{data.selisih < 0 ? 'Utang lebih besar' : 'Piutang lebih besar'}</td><td className="angka"><Uang nilai={Math.abs(data.selisih)} /></td></tr></tfoot>
      </table>
    </Panel>
  )
}

function KeteranganBatang({ active, payload }) {
  if (!active || !payload?.length) return null
  const { bulan, pendapatan, beban, laba_rugi: laba } = payload[0].payload
  return (
    <div className="panel px-3.5 py-2.5 text-sm shadow-lg shadow-malam/15">
      <p className="font-semibold">{namaBulan(bulan)}</p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5">
        <dt className="text-redup">Pendapatan</dt><dd className="text-right"><Uang nilai={pendapatan} /></dd>
        <dt className="text-redup">Beban</dt><dd className="text-right"><Uang nilai={beban} /></dd>
        <dt className="font-medium">{laba < 0 ? 'Rugi' : 'Laba'}</dt><dd className="text-right"><Uang nilai={Math.abs(laba)} /></dd>
      </dl>
    </div>
  )
}

const sumbu = { fontSize: 13, fill: 'var(--color-redup)', fontFamily: 'var(--font-sans)' }

function TrenBulanan({ monthly }) {
  const [tampilan, setTampilan] = useState('grafik')
  const data = monthly.map((m) => ({ ...m, label: bulanPendek(m.bulan), bawah: -m.beban }))
  const adaIsi = monthly.some((m) => m.pendapatan || m.beban)
  return (
    <Panel
      judul="Enam bulan terakhir"
      padat
      aksi={<Segmen label="Tampilan tren" nilai={tampilan} onPilih={setTampilan} pilihan={[{ nilai: 'grafik', label: 'Grafik' }, { nilai: 'tabel', label: 'Tabel' }]} />}
    >
      {!adaIsi && <p className="p-5 text-redup">Belum ada pendapatan atau beban dalam enam bulan ini.</p>}
      {adaIsi && tampilan === 'grafik' && (
        <figure className="p-5 pb-3">
          <figcaption className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-redup">
            <span className="flex items-center gap-2"><span className="size-2.5 bg-batang" />Pendapatan, ke atas</span>
            <span className="flex items-center gap-2"><span className="size-2.5 bg-batang-dua" />Beban, ke bawah</span>
          </figcaption>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data} stackOffset="sign" margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-garis)" />
              <XAxis dataKey="label" tick={sumbu} axisLine={false} tickLine={false} />
              <YAxis tick={sumbu} axisLine={false} tickLine={false} width={72} tickCount={5} tickFormatter={(v) => (v === 0 ? '0' : formatRupiahCompact(Math.abs(v)).replace('Rp ', '').replace('juta', 'jt').replace('ribu', 'rb').replace('miliar', 'M'))} />
              <Tooltip content={<KeteranganBatang />} cursor={{ fill: 'var(--color-cekung)' }} />
              <Bar dataKey="pendapatan" stackId="bulan" maxBarSize={44} radius={[3, 3, 0, 0]} fill="var(--color-batang)" isAnimationActive={false} />
              <Bar dataKey="bawah" stackId="bulan" maxBarSize={44} radius={[3, 3, 0, 0]} fill="var(--color-batang-dua)" isAnimationActive={false} />
              <ReferenceLine y={0} stroke="var(--color-teks)" />
            </BarChart>
          </ResponsiveContainer>
        </figure>
      )}
      {adaIsi && tampilan === 'tabel' && (
        <table className="tabel">
          <thead><tr><th>Bulan</th><th className="angka">Pendapatan</th><th className="angka">Beban</th><th className="angka">Laba</th></tr></thead>
          <tbody>
            {monthly.map((m) => (
              <tr key={m.bulan}><td className="whitespace-nowrap">{namaBulan(m.bulan)}</td><td className="angka"><Uang nilai={m.pendapatan} /></td><td className="angka"><Uang nilai={m.beban} /></td><td className="angka"><Uang nilai={m.laba_rugi} /></td></tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}

function Proyeksi({ proyeksi }) {
  return (
    <Panel judul="Perkiraan tiga bulan" padat>
      <table className="tabel">
        <thead><tr><th>Bulan</th><th className="angka">Laba</th><th className="angka">Kas akhir</th></tr></thead>
        <tbody>
          {proyeksi.map((p) => (
            <tr key={p.bulan}><td className="whitespace-nowrap">{bulanPendek(p.bulan)} {p.bulan.slice(0, 4)}</td><td className="angka"><Uang nilai={p.proyeksi_laba} /></td><td className="angka"><Uang nilai={p.kas_akhir} /></td></tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-garis px-5 py-3 text-sm text-redup">Dihitung dari rata-rata laba bulan sebelumnya. Bukan jaminan.</p>
    </Panel>
  )
}

function DaftarBatang({ items }) {
  const terbesar = Math.max(...items.map((i) => i.ukuran))
  return (
    <ul className="space-y-3.5">
      {items.map((i) => (
        <li key={i.nama}>
          <div className="flex items-baseline justify-between gap-4 text-[15px]"><span className="truncate">{i.nama}</span>{i.nilai}</div>
          <div className="mt-1.5 h-1.5 bg-teks/8"><div className="h-full bg-batang" style={{ width: `${(i.ukuran / terbesar) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  )
}

function KategoriBeban({ kategori }) {
  const total = kategori.reduce((t, k) => t + k.nilai, 0)
  const sisa = kategori.slice(5).reduce((t, k) => t + k.nilai, 0)
  const items = [...kategori.slice(0, 5), ...(sisa > 0 ? [{ nama_akun: 'Lainnya', nilai: sisa }] : [])]
  return (
    <Panel judul="Beban terbesar">
      {items.length === 0
        ? <p className="text-redup">Belum ada beban pada periode ini.</p>
        : <DaftarBatang items={items.map((k) => ({ nama: k.nama_akun, ukuran: k.nilai, nilai: <span className="flex shrink-0 items-baseline gap-3"><Uang nilai={k.nilai} /><span className="w-9 text-right text-sm text-redup">{Math.round((k.nilai / total) * 100)}%</span></span> }))} />}
    </Panel>
  )
}

function TransaksiMenonjol({ produk }) {
  const [urut, setUrut] = useState('nilai')
  const items = [...produk].sort((a, b) => b[urut] - a[urut]).slice(0, 5)
  return (
    <Panel
      judul="Barang dan transaksi menonjol"
      aksi={<Segmen label="Urutkan" nilai={urut} onPilih={setUrut} pilihan={[{ nilai: 'nilai', label: 'Nilai' }, { nilai: 'jumlah', label: 'Paling sering' }]} />}
    >
      {items.length === 0
        ? <p className="text-redup">Belum ada data barang.</p>
        : <DaftarBatang items={items.map((p) => ({ nama: p.produk, ukuran: p[urut], nilai: urut === 'nilai' ? <Uang nilai={p.nilai} /> : <span className="angka">{p.jumlah} kali</span> }))} />}
    </Panel>
  )
}

export default function RingkasanUsaha({ data, proyeksi, children }) {
  return (
    <div className="@container space-y-4">
      <section className="di-tinta grid rounded-lg bg-tinta text-white @2xl:grid-cols-[1.25fr_1fr] dark:border dark:border-garis" aria-label="Posisi uang">
        <PosisiUang summary={data.summary} />
        <BulanIni summary={data.summary} monthly={data.monthly} />
      </section>
      <div className="grid items-start gap-4 @3xl:grid-cols-[1.6fr_1fr]">
        <TindakLanjut alerts={data.alerts} />
        <PiutangUtang data={data.piutang_utang} />
      </div>
      <div className="grid items-start gap-4 @3xl:grid-cols-[1.6fr_1fr]">
        <TrenBulanan monthly={data.monthly} />
        {proyeksi?.length > 0 && <Proyeksi proyeksi={proyeksi} />}
      </div>
      <div className="grid items-start gap-4 @3xl:grid-cols-2">
        <KategoriBeban kategori={data.kategori} />
        <TransaksiMenonjol produk={data.produk} />
      </div>
      {children}
    </div>
  )
}

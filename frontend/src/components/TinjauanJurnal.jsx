import { useState } from 'react'
import { formatDate, formatNumber } from '../utils/formatters'
import { Halaman, Uang } from './ui'

const PER_HALAMAN = 25

const PENJELASAN = [
  [/^Gagal parse tanggal: (?:nan|nat|none|)$/i, () => 'Tanggal kosong'],
  [/^Gagal parse tanggal: (.*)$/i, (isi) => `Tanggal "${isi}" tidak terbaca`],
  [/^Gagal parse angka: (?:nan|none|)$/i, () => 'Jumlah kosong'],
  [/^Gagal parse angka: (.*)$/i, (isi) => `Jumlah "${isi}" bukan angka`],
  [/^Kode akun (\w+) '(.*)' tidak ada di DB$/, (sisi, kode) => `Akun ${sisi} ${kode} belum ada`],
  [/^Akun (\w+) '(.*)' tidak ditemukan di chart of accounts$/, (sisi, nama) => `Akun ${sisi} "${nama}" belum ada`],
]
const jelaskan = (masalah) => {
  const [pola, tulis] = PENJELASAN.find(([p]) => p.test(masalah)) ?? []
  return pola ? tulis(...masalah.match(pola).slice(1)) : masalah
}

const SARAN = [
  [/no\. bukti/i, 'Nomor ini sudah ada di jurnal. Kalau transaksinya memang baru, ganti nomornya.'],
  [/^tanggal|kolom tanggal|tahun/i, 'Tulis tanggal lengkap, misalnya 2026-12-31.'],
  [/jumlah|nominal/i, 'Isi kolom jumlah dengan angka.'],
  [/akun/i, 'Tambahkan akunnya di Daftar akun, atau samakan tulisannya dengan nama akun yang ada.'],
]

function BarisBermasalah({ teks }) {
  const [, nomor, asli] = teks.match(/^Baris (\d+): (.*)$/) ?? [null, null, teks]
  const masalah = jelaskan(asli)
  const saran = SARAN.find(([pola]) => pola.test(masalah))?.[1]
  return (
    <li className="grid gap-x-4 border-b border-kuning/50 px-5 py-3 last:border-0 sm:grid-cols-[5.5rem_1fr]">
      <span className="font-medium">{nomor && `Baris ${nomor}`}</span>
      <span>{masalah}{saran && <span className="block text-redup">{saran}</span>}</span>
    </li>
  )
}

export default function TinjauanJurnal({ tinjauan }) {
  const [halaman, setHalaman] = useState(0)
  const { jurnal, baris_dilewati: dilewati } = tinjauan
  const tampil = jurnal.slice(halaman * PER_HALAMAN, (halaman + 1) * PER_HALAMAN)
  const total = jurnal.reduce((t, j) => t + Number(j.jumlah), 0)
  return (
    <div className="@container">
      {dilewati.length > 0 && (
        <div className="border-b border-garis bg-perhatian-lembut">
          <p className="border-b border-kuning/50 px-5 py-3 font-semibold">{formatNumber(dilewati.length)} catatan perlu diperbaiki dan tidak akan disimpan</p>
          <ul className="max-h-72 overflow-y-auto">{dilewati.map((d) => <BarisBermasalah key={d} teks={d} />)}</ul>
        </div>
      )}
      {jurnal.length > 0 && (
        <>
          <table className="tabel hidden @2xl:table">
            <thead><tr><th>Tanggal</th><th className="w-full">Transaksi</th><th>Debit</th><th>Kredit</th><th className="angka">Jumlah</th></tr></thead>
            <tbody>
              {tampil.map((j) => (
                <tr key={j.no_bukti}>
                  <td className="whitespace-nowrap">{formatDate(j.tanggal)}</td>
                  <td>{j.deskripsi}</td>
                  <td className="min-w-40">{j.akun_debit}</td>
                  <td className="min-w-40">{j.akun_kredit}</td>
                  <td className="angka"><Uang nilai={j.jumlah} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4}>Total {formatNumber(jurnal.length)} jurnal</td><td className="angka"><Uang nilai={total} /></td></tr></tfoot>
          </table>
          <ul className="@2xl:hidden">
            {tampil.map((j) => (
              <li key={j.no_bukti} className="border-b border-garis px-5 py-3 last:border-0">
                <div className="flex items-baseline justify-between gap-3"><span className="font-medium">{j.deskripsi}</span><Uang nilai={j.jumlah} /></div>
                <p className="mt-1 text-sm text-redup">{formatDate(j.tanggal)}</p>
                <p className="text-sm text-redup">Debit {j.akun_debit}<br />Kredit {j.akun_kredit}</p>
              </li>
            ))}
          </ul>
          <Halaman total={jurnal.length} halaman={halaman} ukuran={PER_HALAMAN} onPindah={setHalaman} />
        </>
      )}
    </div>
  )
}

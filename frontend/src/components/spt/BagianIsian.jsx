import { useState } from 'react'
import toast from 'react-hot-toast'
import client from '../../api/client'
import { extractError } from '../../api/extractError'
import { JENIS_SPT, STATUS_KAWIN } from '../../data/spt'
import { Catatan, Field, FieldNominal, Segmen, Uang } from '../ui'
import DaftarIsian from './DaftarIsian'

function Teks({ label, nilai, onUbah, className, keterangan, opsional, ...input }) {
  return (
    <Field label={label} className={className} keterangan={keterangan} opsional={opsional}>
      {(a) => <input {...a} {...input} value={nilai} onChange={(e) => onUbah(e.target.value)} className="isian" />}
    </Field>
  )
}

export function Identitas({ spt, ubah, onJenis }) {
  const id = spt.identitas
  const isi = (kunci) => ({ nilai: id[kunci], onUbah: (v) => ubah(['identitas', kunci], v) })
  return (
    <div className="space-y-7">
      <fieldset>
        <legend className="label">Sumber penghasilan utama</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {JENIS_SPT.map((j) => (
            <label key={j.nilai} className="flex cursor-pointer gap-3 rounded-md border border-garis-kuat p-4 has-checked:border-aksen has-checked:bg-aksen-lembut">
              <input type="radio" name="jenis" checked={id.jenis_form === j.nilai} onChange={() => onJenis(j.nilai)} className="mt-1 size-4.5 accent-pandan" />
              <span><span className="font-semibold">{j.label}</span><span className="block text-redup">{j.isi}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <Teks label="Nama lengkap" {...isi('nama')} autoComplete="name" />
        <Teks label="NPWP atau NIK" {...isi('npwp')} opsional />
        <Field label="Tahun pajak" keterangan="Tahun saat penghasilan diterima, bukan tahun lapor.">
          {(a) => <input {...a} type="number" min="2000" max={new Date().getFullYear() + 1} value={id.tahun_pajak || ''} onChange={(e) => ubah(['identitas', 'tahun_pajak'], Number(e.target.value))} className="isian" />}
        </Field>
        <Field label="Status perkawinan" keterangan="Menurut keadaan di awal tahun pajak.">
          {(a) => <select {...a} value={id.status_kawin} onChange={(e) => ubah(['identitas', 'status_kawin'], e.target.value)} className="isian">{STATUS_KAWIN.map((s) => <option key={s.nilai} value={s.nilai}>{s.label}</option>)}</select>}
        </Field>
      </div>
      {id.status_kawin === 'KK' && (
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={id.istri_digabung} onChange={(e) => ubah(['identitas', 'istri_digabung'], e.target.checked)} className="mt-1 size-4.5 shrink-0 accent-pandan" />
          <span>Penghasilan istri digabung di SPT ini<span className="block text-sm text-redup">Centang kalau istri punya usaha atau lebih dari satu pemberi kerja, lalu masukkan penghasilannya di bagian Penghasilan. Gaji istri dari satu pemberi kerja yang sudah dipotong PPh 21 tidak digabung.</span></span>
        </label>
      )}
      {['PH', 'MT'].includes(id.status_kawin) && (
        <FieldNominal
          label="Penghasilan bersih pasangan setahun" nilai={id.neto_pasangan} onUbah={(v) => ubah(['identitas', 'neto_pasangan'], Number(v) || 0)} className="max-w-md"
          keterangan="PPh dihitung dari penghasilan berdua, lalu dibagi sebanding. Isi daftar tanggungan yang sama di SPT pasangan."
        />
      )}
      <details className="border-t border-garis pt-5">
        <summary className="cursor-pointer font-medium">Data pelengkap (opsional)</summary>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Teks label="Pekerjaan utama" {...isi('pekerjaan_utama')} />
          <Teks label="Jenis usaha" {...isi('jenis_usaha')} />
          <Teks label="Kode lapangan usaha (KLU)" {...isi('klu')} />
          <Teks label="NPWP atau NIK pasangan" {...isi('npwp_pasangan')} />
          <Teks label="Telepon" {...isi('no_telepon')} type="tel" />
          <Teks label="Faksimile" {...isi('no_faks')} type="tel" />
          <Teks label="Alamat" {...isi('alamat')} />
          <Teks label="Kelurahan dan kecamatan" {...isi('kelurahan_kecamatan')} />
          <Field label="Pembetulan ke" keterangan="Isi 0 kalau baru pertama lapor.">{(a) => <input {...a} type="number" min="0" value={id.pembetulan_ke} onChange={(e) => ubah(['identitas', 'pembetulan_ke'], Number(e.target.value))} className="isian" />}</Field>
        </div>
      </details>
    </div>
  )
}

function Usaha({ spt, ubah }) {
  const { metode, usaha, usaha_pencatatan: norma } = spt.penghasilan
  const [mengambil, setMengambil] = useState(false)
  const nominal = (dasar, kunci) => ({ nilai: dasar === 'usaha' ? usaha[kunci] : norma[kunci], onUbah: (v) => ubah(['penghasilan', dasar, kunci], Number(v) || 0) })
  const penyesuaian = [{ kunci: 'uraian', label: 'Uraian' }, { kunci: 'jumlah', label: 'Jumlah', jenis: 'nominal' }]

  const ambil = async () => {
    const tahun = spt.identitas.tahun_pajak
    setMengambil(true)
    try {
      const { data } = await client.get('/accounting/laporan/laba-rugi', { params: { tanggal_mulai: `${tahun}-01-01`, tanggal_akhir: `${tahun}-12-31` } })
      ubah(['penghasilan', 'usaha'], { ...usaha, peredaran_usaha: data.total_pendapatan, hpp: data.total_hpp, biaya_usaha: data.total_beban_operasional })
      toast.success(data.total_pendapatan ? `Angka ${tahun} diambil dari laba rugi` : `Belum ada pendapatan di pembukuan ${tahun}`)
    } catch (err) {
      toast.error(extractError(err, 'Laba rugi belum bisa diambil.'))
    }
    setMengambil(false)
  }

  return (
    <section className="space-y-5">
      <h3 className="font-semibold">Dari usaha</h3>
      <Catatan>Kalau usaha Anda membayar PPh Final 0,5%, isi omzetnya di bagian Penghasilan final di bawah, bukan di sini.</Catatan>
      <Segmen label="Cara menghitung" nilai={metode} onPilih={(v) => ubah(['penghasilan', 'metode'], v)} pilihan={[{ nilai: 'pembukuan', label: 'Dari pembukuan' }, { nilai: 'pencatatan', label: 'Pakai persentase norma' }]} />
      {metode === 'pembukuan' ? (
        <>
          <button type="button" onClick={ambil} disabled={mengambil} className="tombol tombol-biasa">{mengambil ? 'Mengambil' : `Ambil dari laba rugi ${spt.identitas.tahun_pajak}`}</button>
          <div className="grid gap-5 sm:grid-cols-3">
            <FieldNominal label="Omzet setahun" {...nominal('usaha', 'peredaran_usaha')} />
            <FieldNominal label="Harga pokok penjualan" {...nominal('usaha', 'hpp')} />
            <FieldNominal label="Biaya usaha" {...nominal('usaha', 'biaya_usaha')} />
          </div>
          <p className="flex justify-between gap-4 border-y border-teks py-3 font-semibold"><span>Laba sebelum penyesuaian</span><Uang nilai={usaha.peredaran_usaha - usaha.hpp - usaha.biaya_usaha} /></p>
          <DaftarIsian judul="Penyesuaian yang menambah laba" keterangan="Biaya yang ada di pembukuan tetapi tidak boleh dikurangkan menurut pajak, misalnya keperluan pribadi." tombol="Tambah penyesuaian" items={usaha.penyesuaian_positif} kolom={penyesuaian} awal={{ uraian: '', jumlah: 0 }} onUbah={(v) => ubah(['penghasilan', 'usaha', 'penyesuaian_positif'], v)} />
          <DaftarIsian judul="Penyesuaian yang mengurangi laba" tombol="Tambah penyesuaian" items={usaha.penyesuaian_negatif} kolom={penyesuaian} awal={{ uraian: '', jumlah: 0 }} onUbah={(v) => ubah(['penghasilan', 'usaha', 'penyesuaian_negatif'], v)} />
        </>
      ) : (
        <div className="grid gap-5 sm:grid-cols-3">
          <Teks label="Jenis usaha" nilai={norma.jenis_usaha} onUbah={(v) => ubah(['penghasilan', 'usaha_pencatatan', 'jenis_usaha'], v)} />
          <FieldNominal label="Omzet setahun" {...nominal('usaha_pencatatan', 'peredaran_usaha')} />
          <Field label="Norma (%)" keterangan="Persentase dari daftar norma DJP.">{(a) => <input {...a} type="number" min="0" max="100" step="any" value={norma.norma_persen || ''} onChange={(e) => ubah(['penghasilan', 'usaha_pencatatan', 'norma_persen'], Number(e.target.value))} className="isian" />}</Field>
        </div>
      )}
    </section>
  )
}

export function Penghasilan({ spt, ubah }) {
  const ph = spt.penghasilan
  const nominal = (kunci) => ({ nilai: ph[kunci], onUbah: (v) => ubah(['penghasilan', kunci], Number(v) || 0) })
  const daftar = (kunci) => ({ items: ph[kunci], onUbah: (v) => ubah(['penghasilan', kunci], v) })
  const punyaUsaha = spt.identitas.jenis_form === '1770'
  return (
    <div className="space-y-8">
      {punyaUsaha && <Usaha spt={spt} ubah={ubah} />}
      <DaftarIsian
        judul="Dari pekerjaan" keterangan="Lihat angka penghasilan neto di bukti potong dari pemberi kerja (1721-A1 atau A2)." tombol="Tambah pemberi kerja" {...daftar('pekerjaan')}
        awal={{ nama_pemberi_kerja: '', npwp_pemberi_kerja: '', penghasilan_neto: 0 }}
        kolom={[{ kunci: 'nama_pemberi_kerja', label: 'Pemberi kerja' }, { kunci: 'npwp_pemberi_kerja', label: 'NPWP pemberi kerja', opsional: true }, { kunci: 'penghasilan_neto', label: 'Penghasilan neto setahun', jenis: 'nominal' }]}
      />
      <DaftarIsian
        judul="Penghasilan lain" keterangan="Misalnya royalti atau hadiah, yang belum dikenai pajak final." tombol="Tambah penghasilan" {...daftar('dalam_negeri_lainnya')}
        awal={{ jenis: '', penghasilan_bruto: 0, penghasilan_neto: 0 }}
        kolom={[{ kunci: 'jenis', label: 'Jenis' }, { kunci: 'penghasilan_bruto', label: 'Bruto', jenis: 'nominal' }, { kunci: 'penghasilan_neto', label: 'Neto', jenis: 'nominal' }]}
      />
      <DaftarIsian
        judul="Penghasilan final" keterangan="Bunga deposito, sewa tanah atau bangunan, dan omzet yang kena PPh Final 0,5%. Hanya dicatat, tidak ikut dihitung lagi." tombol="Tambah penghasilan final" {...daftar('final')}
        awal={{ jenis: '', dasar_pengenaan: 0, pph_terutang: 0 }}
        kolom={[{ kunci: 'jenis', label: 'Jenis' }, { kunci: 'dasar_pengenaan', label: 'Nilai penghasilan', jenis: 'nominal' }, { kunci: 'pph_terutang', label: 'PPh final', jenis: 'nominal' }]}
      />
      <DaftarIsian
        judul="Bukan objek pajak" keterangan="Misalnya warisan atau hibah yang tidak kena PPh." tombol="Tambah penerimaan" {...daftar('bukan_objek')}
        awal={{ jenis: '', jumlah: 0 }} kolom={[{ kunci: 'jenis', label: 'Jenis' }, { kunci: 'jumlah', label: 'Jumlah', jenis: 'nominal' }]}
      />
      <section className="border-t border-garis pt-6">
        <h3 className="mb-4 font-semibold">Lainnya</h3>
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldNominal label="Penghasilan bersih dari luar negeri" {...nominal('luar_negeri')} />
          <FieldNominal label="Zakat atau sumbangan keagamaan" {...nominal('zakat')} keterangan="Yang dibayar lewat lembaga resmi dan ada buktinya." />
          {punyaUsaha && <FieldNominal label="Kompensasi kerugian" {...nominal('kompensasi_kerugian')} keterangan="Sisa rugi tahun-tahun sebelumnya yang masih boleh dipakai." />}
          <FieldNominal label="Pengembalian PPh Pasal 24" {...nominal('pengembalian_pph_24')} />
        </div>
      </section>
    </div>
  )
}

export function KreditPajak({ spt, ubah }) {
  const kredit = spt.kredit_pajak
  const nominal = (kunci) => ({ nilai: kredit[kunci], onUbah: (v) => ubah(['kredit_pajak', kunci], Number(v) || 0) })
  return (
    <div className="space-y-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <FieldNominal label="Angsuran PPh Pasal 25" {...nominal('pph_dibayar_sendiri_25')} keterangan="Yang sudah Anda setor sendiri tiap bulan." />
        <FieldNominal label="Pokok STP PPh Pasal 25" {...nominal('stp_pph_25')} keterangan="Tanpa bunga dan denda." />
        <FieldNominal label="PPh Pasal 24" {...nominal('dalam_negeri')} keterangan="Pajak yang sudah dibayar di luar negeri." />
      </div>
      <DaftarIsian
        judul="Bukti potong" keterangan="Pajak yang sudah dipotong pemberi kerja atau pelanggan." tombol="Tambah bukti potong" items={kredit.pemotongan} onUbah={(v) => ubah(['kredit_pajak', 'pemotongan'], v)}
        awal={{ nama: '', npwp: '', no_bukti: '', tanggal: '', jenis: '21', jumlah: 0 }}
        kolom={[
          { kunci: 'nama', label: 'Pemotong' }, { kunci: 'npwp', label: 'NPWP pemotong', opsional: true }, { kunci: 'no_bukti', label: 'Nomor bukti potong' }, { kunci: 'tanggal', label: 'Tanggal', jenis: 'date' },
          { kunci: 'jenis', label: 'Jenis pajak', pilihan: ['21', '22', '23', '24', '26', 'DTP'].map((j) => ({ nilai: j, label: j === 'DTP' ? 'Ditanggung pemerintah' : `PPh Pasal ${j}` })) },
          { kunci: 'jumlah', label: 'Jumlah dipotong', jenis: 'nominal' },
        ]}
      />
    </div>
  )
}

export function HartaUtang({ spt, ubah }) {
  const tahun = spt.identitas.tahun_pajak
  return (
    <div className="space-y-8 [&>section:first-child]:border-0 [&>section:first-child]:pt-0">
      <DaftarIsian
        judul="Harta di akhir tahun" keterangan="Pakai harga saat membeli, bukan harga sekarang." tombol="Tambah harta" items={spt.harta} onUbah={(v) => ubah(['harta'], v)}
        awal={{ kode: '', nama: '', tahun_perolehan: tahun, harga_perolehan: 0, keterangan: '' }}
        kolom={[{ kunci: 'nama', label: 'Nama harta', contoh: 'Sepeda motor' }, { kunci: 'tahun_perolehan', label: 'Tahun diperoleh', jenis: 'number' }, { kunci: 'harga_perolehan', label: 'Harga perolehan', jenis: 'nominal' }, { kunci: 'kode', label: 'Kode harta', opsional: true }, { kunci: 'keterangan', label: 'Keterangan', opsional: true }]}
      />
      <DaftarIsian
        judul="Utang di akhir tahun" tombol="Tambah utang" items={spt.utang} onUbah={(v) => ubah(['utang'], v)}
        awal={{ kode: '', nama_pemberi: '', alamat_pemberi: '', tahun_peminjaman: tahun, jumlah: 0 }}
        kolom={[{ kunci: 'nama_pemberi', label: 'Pemberi pinjaman' }, { kunci: 'tahun_peminjaman', label: 'Tahun meminjam', jenis: 'number' }, { kunci: 'jumlah', label: 'Sisa utang', jenis: 'nominal' }, { kunci: 'kode', label: 'Kode utang', opsional: true }, { kunci: 'alamat_pemberi', label: 'Alamat pemberi pinjaman', opsional: true }]}
      />
    </div>
  )
}

export function Tanggungan({ spt, ubah }) {
  return (
    <div className="[&>section]:border-0 [&>section]:pt-0">
      <DaftarIsian
        judul="Anggota keluarga yang ditanggung" keterangan="Menambah penghasilan tidak kena pajak, paling banyak tiga orang. Suami atau istri tidak dihitung di sini." tombol="Tambah tanggungan" items={spt.tanggungan} onUbah={(v) => ubah(['tanggungan'], v)}
        awal={{ nama: '', nik: '', hubungan: 'Anak', pekerjaan: '' }}
        kolom={[{ kunci: 'nama', label: 'Nama' }, { kunci: 'hubungan', label: 'Hubungan' }, { kunci: 'nik', label: 'NIK', opsional: true }, { kunci: 'pekerjaan', label: 'Pekerjaan', opsional: true }]}
      />
    </div>
  )
}

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, EyeOff, LoaderCircle, X } from 'lucide-react'
import { formatNumber } from '../utils/formatters'

export function JudulHalaman({ judul, keterangan, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-2xl">
        <h1 className="font-judul text-[28px] leading-tight font-medium sm:text-[34px]">{judul}</h1>
        {keterangan && <p className="mt-1.5 text-redup">{keterangan}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{children}</div>}
    </div>
  )
}

export function Panel({ judul, keterangan, aksi, kaki, padat = false, className = '', children }) {
  return (
    <section className={`panel ${className}`}>
      {judul && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-garis px-5 py-3.5">
          <div>
            <h2 className="font-semibold">{judul}</h2>
            {keterangan && <p className="text-sm text-redup">{keterangan}</p>}
          </div>
          {aksi}
        </header>
      )}
      <div className={padat ? '@container overflow-x-auto' : 'p-5'}>{children}</div>
      {kaki && <footer className="sticky bottom-0 rounded-b-lg border-t border-garis bg-kertas p-4 sm:px-5">{kaki}</footer>}
    </section>
  )
}

export function Uang({ nilai, kosong = false, className = '' }) {
  const angka = Number(nilai) || 0
  if (kosong && angka === 0) return <span className={`angka text-redup ${className}`}>-</span>
  return (
    <span className={`angka ${angka < 0 ? 'text-bahaya' : ''} ${className}`}>
      {angka < 0 ? `(${formatNumber(-angka)})` : formatNumber(angka)}
    </span>
  )
}

export function Field({ label, keterangan, galat, opsional = false, className = '', children }) {
  const id = useId()
  const bantuan = galat || keterangan
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label} {opsional && <span className="font-normal text-redup">(opsional)</span>}
      </label>
      {children({ id, 'aria-invalid': galat ? 'true' : undefined, 'aria-describedby': bantuan ? `${id}-bantuan` : undefined })}
      {bantuan && (
        <p id={`${id}-bantuan`} className={`mt-1.5 text-sm ${galat ? 'text-bahaya' : 'text-redup'}`}>{bantuan}</p>
      )}
    </div>
  )
}

export function FieldSandi({ label = 'Kata sandi', ...props }) {
  const [terlihat, setTerlihat] = useState(false)
  const { keterangan, galat, ...input } = props
  return (
    <Field label={label} keterangan={keterangan} galat={galat}>
      {(atribut) => (
        <div className="relative">
          <input {...atribut} {...input} type={terlihat ? 'text' : 'password'} className="isian pr-12" />
          <button
            type="button"
            onClick={() => setTerlihat(!terlihat)}
            className="tombol-ikon absolute top-0.5 right-0.5"
            aria-label={terlihat ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          >
            {terlihat ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      )}
    </Field>
  )
}

export function FieldNominal({ label, nilai, onUbah, keterangan, className, opsional, ...input }) {
  return (
    <Field label={label} keterangan={keterangan} className={className} opsional={opsional}>
      {(atribut) => <InputNominal {...atribut} {...input} nilai={nilai} onUbah={onUbah} />}
    </Field>
  )
}

export function InputNominal({ nilai, onUbah, className = '', awalan = 'Rp', ...input }) {
  const tampil = nilai === '' || nilai === 0 || nilai == null ? '' : String(nilai).replace('.', ',')
  const [bulat, pecahan] = tampil.split(',')
  const teks = bulat ? formatNumber(bulat) + (pecahan === undefined ? '' : `,${pecahan}`) : ''
  const ubah = (e) => {
    const [depan, belakang] = e.target.value.replace(/[^\d,]/g, '').split(',')
    onUbah(depan ? depan + (belakang === undefined ? '' : `.${belakang.slice(0, 2)}`) : '')
  }
  return (
    <div className="relative">
      {awalan && <span className="kode pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">{awalan}</span>}
      <input
        placeholder="0"
        {...input}
        inputMode="decimal"
        value={teks}
        onChange={ubah}
        className={`isian angka ${awalan ? 'pl-10' : ''} ${className}`}
      />
    </div>
  )
}

export function Segmen({ label, pilihan, nilai, onPilih, className = '' }) {
  const wadah = useRef(null)
  useEffect(() => {
    const terpilih = wadah.current.querySelector('[aria-pressed="true"]')
    if (terpilih) wadah.current.scrollLeft = terpilih.offsetLeft - wadah.current.offsetLeft - 48
  }, [nilai])
  return (
    <div ref={wadah} role="group" aria-label={label} className={`inline-flex max-w-full overflow-x-auto rounded-md border border-garis-kuat bg-kertas ${className}`}>
      {pilihan.map((p) => (
        <button
          key={String(p.nilai)}
          type="button"
          aria-pressed={nilai === p.nilai}
          onClick={() => onPilih(p.nilai)}
          className="min-h-10 shrink-0 grow border-r border-garis px-4 text-[15px] whitespace-nowrap transition-colors last:border-r-0 hover:bg-cekung aria-pressed:bg-tinta aria-pressed:text-white dark:aria-pressed:bg-pandan"
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}

const WARNA_STATUS = {
  baik: 'bg-aksen-lembut text-aksen',
  perhatian: 'bg-perhatian-lembut text-perhatian',
  bahaya: 'bg-bahaya-lembut text-bahaya',
  netral: 'bg-teks/8 text-redup',
}

export function Status({ jenis = 'netral', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-[13px] font-medium whitespace-nowrap ${WARNA_STATUS[jenis]}`}>
      {children}
    </span>
  )
}

export function Catatan({ jenis = 'netral', judul, children, className = '' }) {
  const garis = { netral: 'border-garis-kuat', perhatian: 'border-kuning', bahaya: 'border-bahaya', baik: 'border-pandan' }[jenis]
  return (
    <div className={`border-l-4 bg-kertas px-4 py-3 text-[15px] ${garis} ${className}`}>
      {judul && <p className="font-semibold">{judul}</p>}
      <div className="text-redup">{children}</div>
    </div>
  )
}

export function Memuat({ label = 'Memuat', className = 'py-16' }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-2.5 text-redup ${className}`}>
      <LoaderCircle size={20} className="animate-spin" aria-hidden="true" /> {label}
    </div>
  )
}

export function Rangka({ baris = 5 }) {
  return (
    <div role="status" aria-label="Memuat" className="space-y-3 p-5">
      {Array.from({ length: baris }, (_, i) => (
        <div key={i} className="h-5 animate-berdenyut rounded-sm bg-teks/8" style={{ width: `${96 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  )
}

export function Kosong({ judul, children, aksi }) {
  return (
    <div className="mx-auto max-w-md px-6 py-14 text-center">
      <p className="text-lg font-semibold">{judul}</p>
      {children && <p className="mt-1.5 text-redup">{children}</p>}
      {aksi && <div className="mt-5 flex flex-wrap justify-center gap-2">{aksi}</div>}
    </div>
  )
}

export function Gagal({ pesan, onUlang }) {
  return (
    <div role="alert" className="mx-auto max-w-md px-6 py-14 text-center">
      <AlertTriangle size={24} className="mx-auto text-bahaya" aria-hidden="true" />
      <p className="mt-3 text-lg font-semibold">Data tidak bisa dimuat</p>
      <p className="mt-1.5 text-redup">{pesan}</p>
      {onUlang && <button type="button" onClick={onUlang} className="tombol tombol-biasa mt-5">Coba lagi</button>}
    </div>
  )
}

export function Modal({ judul, keterangan, onTutup, lebar = 'max-w-lg', children }) {
  const dialog = useRef(null)
  const idJudul = useId()
  // Dialog harus ditutup sebelum elemennya dilepas supaya fokus kembali ke tombol pembukanya.
  useLayoutEffect(() => {
    const elemen = dialog.current
    elemen.showModal()
    return () => elemen.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby={idJudul}
      onCancel={(e) => { e.preventDefault(); onTutup() }}
      onMouseDown={(e) => { if (e.target === dialog.current) onTutup() }}
      className={`m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] rounded-lg bg-kertas p-0 text-teks backdrop:bg-malam/60 ${lebar}`}
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-garis bg-kertas px-5 py-4">
        <div>
          <h2 id={idJudul} className="text-lg font-semibold">{judul}</h2>
          {keterangan && <p className="text-sm text-redup">{keterangan}</p>}
        </div>
        <button type="button" onClick={onTutup} className="tombol-ikon -my-1.5 -mr-2" aria-label="Tutup"><X size={20} /></button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  )
}

export function Konfirmasi({ judul, children, labelYa, onYa, onTutup, sibuk = false }) {
  return (
    <Modal judul={judul} onTutup={onTutup} lebar="max-w-md">
      <div className="text-redup">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onTutup} className="tombol tombol-biasa">Batal</button>
        <button type="button" onClick={onYa} disabled={sibuk} className="tombol tombol-bahaya">{sibuk ? 'Memproses' : labelYa}</button>
      </div>
    </Modal>
  )
}

export function Halaman({ total, halaman, ukuran, onPindah }) {
  const jumlah = Math.ceil(total / ukuran)
  if (jumlah <= 1) return null
  return (
    <nav aria-label="Halaman" className="flex items-center justify-between gap-4 border-t border-garis px-5 py-2.5 text-sm text-redup">
      <span>{halaman * ukuran + 1} sampai {Math.min((halaman + 1) * ukuran, total)} dari {formatNumber(total)}</span>
      <span className="flex items-center gap-1">
        <button type="button" className="tombol-ikon" aria-label="Halaman sebelumnya" disabled={halaman === 0} onClick={() => onPindah(halaman - 1)}><ChevronLeft size={18} /></button>
        {halaman + 1} / {jumlah}
        <button type="button" className="tombol-ikon" aria-label="Halaman berikutnya" disabled={halaman + 1 >= jumlah} onClick={() => onPindah(halaman + 1)}><ChevronRight size={18} /></button>
      </span>
    </nav>
  )
}

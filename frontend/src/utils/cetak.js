import { formatDateTime, formatNumber } from './formatters'

const LOGO = '<svg viewBox="0 0 16 16"><path fill-rule="evenodd" d="M2 1h12v14l-2-1.8-2 1.8-2-1.8-2 1.8-2-1.8L2 15zM5 3.5V11h2V8.5h3v-2H7v-1h4v-2z"/></svg>'

const GAYA = `
@page { size: A4; margin: 16mm 15mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #14201b; font: 10pt/1.45 'DM Sans Variable', 'Segoe UI', Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
section + section { break-before: page; }
.kop { display: flex; justify-content: space-between; align-items: flex-end; gap: 10mm; padding-bottom: 4mm; margin-bottom: 5mm; border-bottom: 1.5pt solid #14201b; }
.kop h1 { margin: 0; font-size: 17pt; font-weight: 600; line-height: 1.15; }
.kop p { margin: 0; }
.kop .usaha { font-weight: 600; font-size: 11pt; }
.kanan { text-align: right; color: #4d5c55; }
.merek { display: inline-flex; align-items: center; gap: 5pt; font-weight: 600; color: #0b6b4f; }
.merek svg { width: 12pt; height: 12pt; fill: #0b6b4f; }
table { width: 100%; border-collapse: collapse; }
th { padding: 5pt 4pt; border-bottom: 1pt solid #14201b; text-align: left; font-weight: 600; }
td { padding: 4pt; border-bottom: .5pt solid #d3dbd6; vertical-align: top; }
tr { break-inside: avoid; }
.angka { font-family: 'Space Mono', Consolas, monospace; font-size: 9pt; text-align: right; white-space: nowrap; }
th.angka { font: inherit; font-weight: 600; text-align: right; }
.kode { font-family: 'Space Mono', Consolas, monospace; font-size: 8.5pt; color: #4d5c55; white-space: nowrap; width: 18mm; }
.kelompok td { padding-top: 11pt; border-bottom-color: #a9b7b0; font-weight: 600; }
.jumlah td { border-bottom: 1pt solid #a9b7b0; font-weight: 600; }
.hasil td { background: #0b6b4f; color: #fff; font-weight: 600; border: 0; }
.redup { color: #4d5c55; }
h2 { margin: 7mm 0 2mm; font-size: 12pt; font-weight: 600; }
ol { margin: 0; padding-left: 5mm; }
li { margin-bottom: 2pt; }
.kaki { margin-top: 7mm; padding-top: 3mm; border-top: .5pt solid #a9b7b0; font-size: 8.5pt; color: #4d5c55; }
.catatan { margin: 0 0 5mm; padding: 3mm 4mm; border-left: 3pt solid #f2b134; background: #fcf0d4; }
`

export const aman = (teks) => String(teks ?? '').replace(/[&<>"']/g, (k) => `&#${k.charCodeAt(0)};`)
export const rupiah = (nilai) => (nilai < 0 ? `(${formatNumber(-nilai)})` : formatNumber(nilai))

export function halamanCetak({ judul, keterangan, usaha, isi, kaki = '' }) {
  return `<section>
    <header class="kop">
      <div><p class="usaha">${aman(usaha)}</p><h1>${aman(judul)}</h1><p>${aman(keterangan)}</p></div>
      <div class="kanan"><span class="merek">${LOGO} FINORA</span><p>Dicetak ${formatDateTime(new Date())}</p></div>
    </header>
    ${isi}
    <p class="kaki">${kaki || 'Dalam rupiah penuh. Angka dalam kurung berarti minus.'}</p>
  </section>`
}

// Iframe dipakai supaya halaman cetak tidak ditahan pemblokir pop-up.
export function cetak(judul, halaman) {
  const bingkai = document.createElement('iframe')
  bingkai.style.cssText = 'position:fixed;width:0;height:0;border:0'
  bingkai.srcdoc = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${aman(judul)}</title><style>${GAYA}</style></head><body>${halaman.join('')}</body></html>`
  bingkai.onload = () => {
    bingkai.contentWindow.onafterprint = () => bingkai.remove()
    bingkai.contentWindow.focus()
    bingkai.contentWindow.print()
  }
  document.body.append(bingkai)
}

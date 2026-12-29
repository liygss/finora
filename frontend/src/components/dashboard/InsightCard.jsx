import { useEffect, useRef, useState } from 'react'
import client from '../../api/client'
import { getInsight, setInsight } from '../../utils/dashboardStore'
import { Panel, Rangka } from '../ui'

function pisahkan(teks) {
  const baris = teks.split('\n').map((b) => b.trim()).filter(Boolean)
  const saran = baris.find((b) => /^saran\s*:/i.test(b))
  const butir = baris.filter((b) => /^[-•*]\s+/.test(b)).map((b) => b.replace(/^[-•*]\s+/, ''))
  return { butir: butir.length ? butir : baris.filter((b) => b !== saran), saran: saran?.replace(/^saran\s*:\s*/i, '') }
}

export default function InsightCard({ tanggalPer, uploadId }) {
  const kunci = `${uploadId || 'semua'}:${tanggalPer || 'otomatis'}`
  const [insight, setIsi] = useState(() => getInsight(kunci))
  const [keadaan, setKeadaan] = useState(insight ? 'siap' : 'menunggu')
  const [permintaan, setPermintaan] = useState(0)
  const kartu = useRef(null)

  // Insight memanggil model AI, jadi baru diminta saat kartunya hampir terlihat.
  useEffect(() => {
    if (keadaan !== 'menunggu') return undefined
    const pengamat = new IntersectionObserver(([e]) => { if (e.isIntersecting) setKeadaan('memuat') }, { rootMargin: '200px' })
    pengamat.observe(kartu.current)
    return () => pengamat.disconnect()
  }, [keadaan])

  useEffect(() => {
    if (keadaan !== 'memuat') return undefined
    let batal = false
    client.get('/dashboard/insight', { params: { tanggal_per: tanggalPer || undefined, upload_id: uploadId || undefined } })
      .then(({ data }) => {
        if (batal) return
        setInsight(kunci, data)
        setIsi(data)
        setKeadaan('siap')
      })
      .catch(() => { if (!batal) setKeadaan('gagal') })
    return () => { batal = true }
    // `permintaan` memicu ulang saat pengguna menekan Perbarui.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keadaan === 'memuat', permintaan])

  const ulang = () => { setKeadaan('memuat'); setPermintaan((n) => n + 1) }
  const { butir, saran } = pisahkan(insight?.insight || '')

  return (
    <div ref={kartu}>
      <Panel
        judul="Catatan asisten"
        keterangan="Dibuat AI dari angka di atas. Periksa sebelum dipakai."
        aksi={<button type="button" onClick={ulang} disabled={keadaan === 'memuat'} className="tombol tombol-biasa">Perbarui</button>}
        padat
      >
        {(keadaan === 'menunggu' || keadaan === 'memuat') && <Rangka baris={3} />}
        {keadaan === 'gagal' && <p className="p-5 text-redup">Asisten belum bisa dihubungi. Angka lain di halaman ini tetap benar karena tidak bergantung pada AI.</p>}
        {keadaan === 'siap' && (
          <div className="max-w-3xl p-5">
            <ul className={butir.length > 1 ? 'list-disc space-y-1.5 pl-5' : ''}>{butir.map((b) => <li key={b}>{b.replaceAll('**', '')}</li>)}</ul>
            {saran && <p className="mt-4 border-t border-garis pt-4"><strong className="font-semibold">Saran.</strong> {saran.replaceAll('**', '')}</p>}
          </div>
        )}
      </Panel>
    </div>
  )
}

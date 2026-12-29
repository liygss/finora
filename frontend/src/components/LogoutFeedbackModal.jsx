import { useState } from 'react'
import client from '../api/client'
import { Field, Modal, Segmen } from './ui'

const NILAI = [1, 2, 3, 4, 5].map((n) => ({ nilai: n, label: String(n) }))

export default function LogoutFeedbackModal({ onTutup, onKeluar }) {
  const [rating, setRating] = useState(0)
  const [komentar, setKomentar] = useState('')
  const [sibuk, setSibuk] = useState(false)

  const keluar = async () => {
    setSibuk(true)
    if (rating) {
      // Penilaian bersifat sukarela, jadi kegagalannya tidak boleh menahan orang untuk keluar.
      await client.post('/feedback/exit', { rating, comment: komentar.trim() || null }).catch(() => {})
    }
    onKeluar()
  }

  return (
    <Modal judul="Keluar dari FINORA?" keterangan="Semua catatan sudah tersimpan." onTutup={onTutup} lebar="max-w-md">
      <p className="label">Seberapa membantu FINORA hari ini? <span className="font-normal text-redup">(opsional)</span></p>
      <Segmen label="Penilaian 1 sampai 5" pilihan={NILAI} nilai={rating} onPilih={setRating} className="flex w-full" />
      <p className="mt-1.5 flex justify-between text-sm text-redup"><span>Belum membantu</span><span>Sangat membantu</span></p>
      {rating > 0 && (
        <Field label="Apa alasannya?" opsional className="mt-4">
          {(atribut) => <textarea {...atribut} rows={3} maxLength={500} value={komentar} onChange={(e) => setKomentar(e.target.value)} className="isian" />}
        </Field>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={onTutup} className="tombol tombol-biasa">Tetap di sini</button>
        <button type="button" onClick={keluar} disabled={sibuk} className="tombol tombol-utama">{rating ? 'Kirim dan keluar' : 'Keluar'}</button>
      </div>
    </Modal>
  )
}

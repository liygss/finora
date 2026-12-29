import { useCallback, useEffect, useState } from 'react'
import client from '../api/client'
import { extractError } from '../api/extractError'
import { notifyDataChanged } from '../utils/dashboardStore'

const SEDANG_DIPROSES = ['UPLOADED', 'PROCESSING', 'NORMALIZED']
const JEDA_PERIKSA_MS = 2000

export default function useBerkas() {
  const [berkas, setBerkas] = useState(null)
  const [galat, setGalat] = useState(null)

  const muat = useCallback(async () => {
    setGalat(null)
    try {
      setBerkas((await client.get('/upload/')).data)
    } catch (err) {
      setGalat(extractError(err, 'Daftar berkas belum bisa dimuat.'))
    }
  }, [])

  useEffect(() => { muat() }, [muat])

  const adaProses = berkas?.some((b) => SEDANG_DIPROSES.includes(b.status))
  useEffect(() => {
    if (!adaProses) return undefined
    const jadwal = setInterval(async () => {
      const { data } = await client.get('/upload/').catch(() => ({ data: null }))
      if (!data) return
      setBerkas(data)
      if (!data.some((b) => SEDANG_DIPROSES.includes(b.status))) notifyDataChanged()
    }, JEDA_PERIKSA_MS)
    return () => clearInterval(jadwal)
  }, [adaProses])

  const unggah = async (file) => {
    const isi = new FormData()
    isi.append('file', file)
    isi.append('context', 'chat')
    const { data } = await client.post('/upload/file', isi)
    setBerkas((lama) => [data, ...(lama ?? [])])
    return data
  }

  const hapus = async (id) => {
    await client.delete(`/upload/${id}`)
    setBerkas((lama) => lama.filter((b) => b.id !== id))
    notifyDataChanged()
  }

  return { berkas, galat, muat, unggah, hapus }
}

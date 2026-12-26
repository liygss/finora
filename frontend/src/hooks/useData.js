import { useCallback, useEffect, useState } from 'react'
import client from '../api/client'
import { extractError } from '../api/extractError'

export default function useData(url, params) {
  const kunci = JSON.stringify(params ?? {})
  const [hasil, setHasil] = useState({ data: null, galat: null, memuat: true })
  const [putaran, setPutaran] = useState(0)

  useEffect(() => {
    const pembatal = new AbortController()
    setHasil((lama) => ({ ...lama, galat: null, memuat: true }))
    client.get(url, { params: JSON.parse(kunci), signal: pembatal.signal })
      .then(({ data }) => setHasil({ data, galat: null, memuat: false }))
      .catch((err) => {
        if (pembatal.signal.aborted) return
        setHasil({ data: null, galat: extractError(err, 'Data belum bisa dimuat.'), memuat: false })
      })
    return () => pembatal.abort()
  }, [url, kunci, putaran])

  const muat = useCallback(() => setPutaran((n) => n + 1), [])
  return { ...hasil, muat }
}

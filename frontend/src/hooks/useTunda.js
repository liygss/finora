import { useEffect, useState } from 'react'

export default function useTunda(nilai, jedaMs = 300) {
  const [tertunda, setTertunda] = useState(nilai)
  useEffect(() => {
    const jadwal = setTimeout(setTertunda, jedaMs, nilai)
    return () => clearTimeout(jadwal)
  }, [nilai, jedaMs])
  return tertunda
}

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'

export default function ThemeToggle({ className = 'tombol-ikon' }) {
  const { mode, toggle } = useTheme()
  const label = mode === 'light' ? 'Pakai mode gelap' : 'Pakai mode terang'
  return (
    <button type="button" data-tour="theme-toggle" onClick={toggle} title={label} aria-label={label} className={className}>
      {mode === 'light' ? <Moon size={19} /> : <Sun size={19} />}
    </button>
  )
}

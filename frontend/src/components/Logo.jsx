import tripleOne from '../assets/triple-one.png'
import tripleOneGelap from '../assets/triple-one-gelap.png'

export function Simbol({ className = 'size-6' }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M2 1h12v14l-2-1.8-2 1.8-2-1.8-2 1.8-2-1.8L2 15zM5 3.5V11h2V8.5h3v-2H7v-1h4v-2z"
      />
    </svg>
  )
}

export function TripleOne({ diTinta = false, className = 'h-[21px]' }) {
  const atribut = { alt: 'Triple One Global', width: 418, height: 108 }
  if (diTinta) return <img {...atribut} src={tripleOneGelap} className={`w-auto max-w-none ${className}`} />
  return (
    <>
      <img {...atribut} src={tripleOne} className={`w-auto max-w-none dark:hidden ${className}`} />
      <img {...atribut} src={tripleOneGelap} className={`hidden w-auto max-w-none dark:block ${className}`} />
    </>
  )
}

export default function Logo({ diTinta = false, ukuranMitra }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5 font-judul text-xl leading-none font-medium">
      <Simbol />
      FINORA
      <span aria-hidden="true" className="h-5 w-px bg-current opacity-35" />
      <TripleOne diTinta={diTinta} className={ukuranMitra} />
    </span>
  )
}

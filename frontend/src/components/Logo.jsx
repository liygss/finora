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

export default function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-judul text-xl leading-none font-medium ${className}`}>
      <Simbol />
      FINORA
    </span>
  )
}

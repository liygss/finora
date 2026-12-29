import { Simbol } from './Logo'

export default function LoadingScreen({ label = 'Membuka FINORA' }) {
  return (
    <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-dasar text-redup">
      <Simbol className="size-10 animate-berdenyut text-aksen" />
      {label}
    </div>
  )
}

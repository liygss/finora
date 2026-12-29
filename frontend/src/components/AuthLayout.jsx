import { Link } from 'react-router-dom'
import Logo from './Logo'
import ThemeToggle from './ThemeToggle'

export default function AuthLayout({ judul, keterangan, children }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="di-tinta relative hidden flex-col justify-between overflow-hidden text-white lg:flex">
        <div className="pita h-14 shrink-0" aria-hidden="true" />
        <div className="rolling flex flex-1 flex-col justify-end p-12 pb-16">
          <p className="max-w-md font-judul text-[clamp(38px,4vw,60px)] leading-none font-medium text-balance">Tutup kas, buku beres.</p>
        </div>
        <i aria-hidden="true" className="absolute bottom-0 left-1/2 h-[13px] w-[120px] -translate-x-1/2 rounded-t-md bg-[#41564c]" />
      </div>
      <div className="flex flex-col bg-kertas">
        <header className="flex items-center justify-between px-5 py-4 sm:px-10">
          <Link to="/" aria-label="FINORA dan Triple One Global, beranda"><Logo ukuranMitra="h-[21px] sm:h-7" /></Link>
          <ThemeToggle />
        </header>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pt-6 pb-20">
          <h1 className="font-judul text-[34px] leading-tight font-medium">{judul}</h1>
          {keterangan && <p className="mt-2 text-redup">{keterangan}</p>}
          <div className="mt-8">{children}</div>
        </main>
      </div>
    </div>
  )
}

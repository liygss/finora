import { NavLink } from 'react-router-dom'
import { X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { menuUntuk } from '../data/menu'
import Logo from './Logo'

export default function Sidebar({ terbuka, onTutup }) {
  const { user } = useAuth()
  return (
    <>
      {terbuka && <div className="fixed inset-0 z-40 bg-malam/60 lg:hidden" onClick={onTutup} />}
      <aside
        className={`di-tinta fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-tinta text-kelabu lg:sticky lg:top-0 lg:z-auto lg:flex lg:h-dvh lg:w-64 lg:shrink-0 dark:lg:border-r dark:lg:border-garis ${
          terbuka ? 'animate-masuk-kiri' : 'hidden'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between pr-2 pl-5 text-white">
          <NavLink to="/dashboard" aria-label="FINORA dan Triple One Global, ke ringkasan"><Logo diTinta /></NavLink>
          <button type="button" onClick={onTutup} className="tombol-ikon text-kelabu hover:bg-white/10 hover:text-white lg:hidden" aria-label="Tutup menu"><X size={20} /></button>
        </div>
        <nav aria-label="Menu utama" className="flex-1 overflow-y-auto pb-4">
          {menuUntuk(user).map((bagian) => (
            <div key={bagian.label ?? 'awal'} className="mb-4">
              {bagian.label && <p className="px-5 pb-1.5 text-[13px] text-kelabu/80">{bagian.label}</p>}
              {bagian.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end
                  onClick={onTutup}
                  className="flex min-h-10 items-center gap-3 px-5 text-[15px] hover:bg-white/6 hover:text-white aria-[current=page]:bg-pandan aria-[current=page]:font-medium aria-[current=page]:text-white"
                >
                  <Icon size={18} aria-hidden="true" /> {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        {user?.company_name && (
          <div className="border-t border-white/12 px-5 py-4">
            <p className="text-[13px]">Pembukuan</p>
            <p className="truncate text-white">{user.company_name}</p>
          </div>
        )}
      </aside>
    </>
  )
}

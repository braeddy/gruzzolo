import { NavLink } from 'react-router'
import { ChartNoAxesCombined, House, ReceiptText, SquarePlus } from 'lucide-react'
import { Avatar } from './Avatar'
import { useData } from '../lib/useData'

const iconTabs = [
  { to: '/', label: 'Home', icon: House },
  { to: '/movimenti', label: 'Movimenti', icon: ReceiptText },
  { to: '/nuovo', label: 'Aggiungi movimento', icon: SquarePlus },
  { to: '/investimenti', label: 'Investimenti', icon: ChartNoAxesCombined },
] as const

const itemClass = ({ isActive }: { isActive: boolean }) =>
  `flex h-12 items-center justify-center rounded-full transition-colors ${isActive ? 'bg-black/[.06]' : 'active:bg-black/[.04]'}`

// Barra flottante in basso come quella di Instagram: solo icone, e il profilo è il tuo cerchio
export function TabBar() {
  const data = useData()
  const name = data?.settings.profile.name ?? ''

  return (
    <nav aria-label="Schede" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-5 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
      <ul className="pointer-events-auto mx-auto flex max-w-sm items-center gap-1 rounded-full bg-white/80 p-1.5 shadow-[0_8px_32px_-8px_rgba(0,0,0,0.25)] ring-1 ring-black/[.06] backdrop-blur-xl">
        {iconTabs.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex-1">
            <NavLink to={to} end={to === '/'} aria-label={label} className={itemClass}>
              {({ isActive }) => <Icon className="size-[26px]" strokeWidth={isActive ? 2.4 : 1.8} aria-hidden="true" />}
            </NavLink>
          </li>
        ))}
        <li className="flex-1">
          <NavLink to="/profilo" aria-label="Profilo" className={itemClass}>
            {({ isActive }) => <Avatar name={name} size="xs" ring={isActive ? 'active' : undefined} />}
          </NavLink>
        </li>
      </ul>
    </nav>
  )
}

import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { ArrowLeftRight, CircleAlert, Cloud, CloudOff, House, LoaderCircle, PiggyBank, Plus, Settings, Sparkles, TrendingUp } from 'lucide-react'
import { Wordmark } from './Logo'
import { useSyncState, useSyncStatus } from '../lib/sync'

// Struttura di tutte le pagine (tranne il benvenuto):
//  - telefono: barra in basso con le 5 sezioni + pulsante "+" fluttuante per aggiungere un movimento
//  - computer: barra laterale fissa a sinistra, contenuto largo a destra

export const sections = [
  { to: '/', label: 'Home', icon: House },
  { to: '/movimenti', label: 'Movimenti', icon: ArrowLeftRight },
  { to: '/consulente', label: 'Consulente', icon: Sparkles },
  { to: '/risparmi', label: 'Risparmi', icon: PiggyBank },
  { to: '/investimenti', label: 'Investimenti', icon: TrendingUp },
] as const

const withFab = new Set(['/', '/movimenti', '/risparmi'])

export function Shell() {
  const { pathname } = useLocation()
  const top = sections.some((s) => s.to === pathname)
  return (
    <div className="flex min-h-dvh flex-col lg:pl-64">
      <Sidebar />
      <Outlet />
      {top && (
        <>
          {/* spazio vuoto alto quanto la barra, così l'ultimo contenuto non finisce sotto */}
          <div aria-hidden="true" className="h-[calc(4.5rem+env(safe-area-inset-bottom))] shrink-0 lg:hidden" />
          <TabBar />
        </>
      )}
      {withFab.has(pathname) && (
        <Link
          to="/nuovo"
          aria-label="Aggiungi movimento"
          className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-30 grid size-14 place-items-center rounded-2xl bg-brand text-white shadow-[0_10px_24px_-8px_rgba(10,125,79,0.7)] active:scale-95 lg:hidden"
        >
          <Plus className="size-7" strokeWidth={2.4} />
        </Link>
      )}
    </div>
  )
}

function TabBar() {
  return (
    <nav aria-label="Sezioni" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-safe backdrop-blur-md lg:hidden">
      <ul className="mx-auto flex max-w-xl">
        {sections.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) => `flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${isActive ? 'text-brand' : 'text-muted'}`}
            >
              {({ isActive }) => (
                <>
                  <span className={`grid h-7 w-12 place-items-center rounded-full transition ${isActive ? 'bg-brand-soft' : ''}`}>
                    <Icon className="size-[22px]" strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

const sideItem = ({ isActive }: { isActive: boolean }) =>
  `flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition ${isActive ? 'bg-brand-soft text-brand' : 'text-ink hover:bg-fill'}`

function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-white px-4 py-5 lg:flex">
      <Link to="/" className="px-3">
        <Wordmark className="text-[30px]" />
      </Link>
      <Link
        to="/nuovo"
        className="mt-6 flex h-11 items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-white hover:bg-brand-strong"
      >
        <Plus className="size-5" strokeWidth={2.4} aria-hidden="true" />
        Nuovo movimento
      </Link>
      <nav aria-label="Sezioni" className="mt-6 flex-1">
        <ul className="space-y-1">
          {sections.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'} className={sideItem}>
                <Icon className="size-5" strokeWidth={2} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <SyncBadge className="mb-2 px-3" />
      <NavLink to="/impostazioni" className={sideItem}>
        <Settings className="size-5" strokeWidth={2} aria-hidden="true" />
        Impostazioni
      </NavLink>
    </aside>
  )
}

/** stato della sincronizzazione tra dispositivi, piccolo e discreto */
export function SyncBadge({ className = '' }: { className?: string }) {
  const state = useSyncState()
  const { status } = useSyncStatus()
  if (!state) return null
  const look = {
    'in-corso': { icon: LoaderCircle, text: 'Sincronizzo…', spin: true },
    offline: { icon: CloudOff, text: 'Offline', spin: false },
    errore: { icon: CircleAlert, text: 'Sincronizzazione in pausa', spin: false },
    ok: { icon: Cloud, text: 'Sincronizzato', spin: false },
    spento: { icon: Cloud, text: 'Sincronizzazione attiva', spin: false },
  }[status]
  const Icon = look.icon
  return (
    <Link to="/impostazioni/sincronizzazione" className={`flex items-center gap-1.5 text-[13px] text-muted hover:text-ink ${className}`}>
      <Icon className={`size-4 ${look.spin ? 'animate-spin' : ''}`} aria-hidden="true" />
      {look.text}
    </Link>
  )
}

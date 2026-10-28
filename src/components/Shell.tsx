import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { ArrowLeftRight, CircleAlert, Cloud, CloudOff, House, Landmark, LoaderCircle, Plus, Settings, Sparkles, Users } from 'lucide-react'
import { Wordmark } from './Logo'
import { useSyncState, useSyncStatus } from '../lib/sync'
import { useGroupList } from '../lib/groups'
import { refreshAll } from '../lib/refresh'
import { PullToRefresh } from './PullToRefresh'

// Struttura di tutte le pagine (tranne il benvenuto):
//  - telefono: barra in basso con le 5 sezioni (icona + nome) e pulsante "Aggiungi" per un nuovo movimento
//  - computer: barra laterale fissa a sinistra, contenuto largo a destra

export const sections = [
  { to: '/', label: 'Home', icon: House },
  { to: '/movimenti', label: 'Movimenti', icon: ArrowLeftRight },
  { to: '/gruppi', label: 'Gruppi', icon: Users },
  { to: '/consulente', label: 'Consulente', icon: Sparkles },
  { to: '/patrimonio', label: 'Patrimonio', icon: Landmark },
] as const

const topLevel = new Set(['/', '/movimenti', '/gruppi', '/consulente', '/patrimonio', '/patrimonio/investimenti'])
const withAdd = new Set(['/', '/movimenti'])

/** quante novità scritte da altri ci sono nei gruppi */
function useGroupNews() {
  const list = useGroupList()
  return list?.reduce((s, v) => s + v.unread, 0) ?? 0
}

export function Shell() {
  const { pathname } = useLocation()
  const news = useGroupNews()
  return (
    <div className="flex min-h-dvh flex-col lg:pl-64">
      <Sidebar news={news} />
      {/* in cima a ogni pagina: tira giù per aggiornare prezzi, sincronizzazione e gruppi */}
      <PullToRefresh onRefresh={refreshAll} />
      <Outlet />
      {topLevel.has(pathname) && (
        <>
          {/* spazio vuoto alto quanto la barra, così l'ultimo contenuto non finisce sotto */}
          <div
            aria-hidden="true"
            className={`shrink-0 lg:hidden ${withAdd.has(pathname) ? 'h-[calc(9rem+env(safe-area-inset-bottom))]' : 'h-[calc(5rem+env(safe-area-inset-bottom))]'}`}
          />
          <TabBar news={news} />
        </>
      )}
      {withAdd.has(pathname) && (
        <Link
          to="/nuovo"
          className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-30 flex h-14 items-center gap-2 rounded-full bg-brand pr-6 pl-5 text-lg font-bold text-white shadow-[0_10px_24px_-8px_rgba(10,125,79,0.7)] active:scale-95 lg:hidden"
        >
          <Plus className="size-6" strokeWidth={2.6} aria-hidden="true" />
          Aggiungi
        </Link>
      )}
    </div>
  )
}

function Badge({ n }: { n: number }) {
  if (!n) return null
  return (
    <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-bad px-1 text-[11px] leading-5 font-bold text-white" aria-label={`${n} novità`}>
      {n > 9 ? '9+' : n}
    </span>
  )
}

function TabBar({ news }: { news: number }) {
  return (
    <nav aria-label="Sezioni" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-safe lg:hidden">
      <ul className="mx-auto flex max-w-xl">
        {sections.map(({ to, label, icon: Icon }) => (
          <li key={to} className="min-w-0 flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                // misure in px: la barra resta uguale anche con il testo grande, così i nomi non escono
                `flex h-[66px] flex-col items-center justify-center gap-1 text-[12px] font-bold ${isActive ? 'text-brand' : 'text-muted'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`relative grid h-8 w-14 place-items-center rounded-full transition ${isActive ? 'bg-brand-soft' : ''}`}>
                    <Icon className="size-6" strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
                    {to === '/gruppi' && <Badge n={news} />}
                  </span>
                  <span className="max-w-full truncate px-0.5">{label}</span>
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
  `flex h-12 items-center gap-3 rounded-xl px-3 text-base font-semibold transition ${isActive ? 'bg-brand-soft text-brand' : 'text-ink hover:bg-fill'}`

function Sidebar({ news }: { news: number }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-white px-4 py-5 lg:flex">
      <Link to="/" className="px-3">
        <Wordmark className="text-[1.875rem]" />
      </Link>
      <Link to="/nuovo" className="mt-6 flex h-12 items-center justify-center gap-2 rounded-xl bg-brand text-base font-semibold text-white hover:bg-brand-strong">
        <Plus className="size-5" strokeWidth={2.4} aria-hidden="true" />
        Nuovo movimento
      </Link>
      <nav aria-label="Sezioni" className="mt-6 flex-1">
        <ul className="space-y-1">
          {sections.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'} className={sideItem}>
                <span className="relative">
                  <Icon className="size-5" strokeWidth={2} aria-hidden="true" />
                  {to === '/gruppi' && <Badge n={news} />}
                </span>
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
    <Link to="/impostazioni/sincronizzazione" className={`flex items-center gap-1.5 text-sm text-muted hover:text-ink ${className}`}>
      <Icon className={`size-4 ${look.spin ? 'animate-spin' : ''}`} aria-hidden="true" />
      {look.text}
    </Link>
  )
}

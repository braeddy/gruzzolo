import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { CircleAlert, Cloud, CloudOff, LoaderCircle } from 'lucide-react'
import { Wordmark } from './Logo'
import { icons } from './icons'
import { useSyncState, useSyncStatus } from '../lib/sync'
import { useGroupList } from '../lib/groups'
import { refreshAll } from '../lib/refresh'
import { PullToRefresh } from './PullToRefresh'

// Struttura di tutte le pagine (tranne il benvenuto):
//  - telefono: barra in basso con le 4 sezioni e, al centro, il cerchio per aggiungere un movimento
//  - computer: barra laterale fissa a sinistra, contenuto largo a destra

export const sections = [
  { to: '/', label: 'Mese', icon: icons.mese },
  { to: '/movimenti', label: 'Movimenti', icon: icons.movimenti },
  { to: '/gruppi', label: 'Gruppi', icon: icons.gruppi },
  { to: '/consulente', label: 'Consulente', icon: icons.consulente },
] as const

/** sul computer: quello che sul telefono sta nel riquadro «Gestisci il mese» della Home */
const manage = [
  { to: '/impostazioni/budget', label: 'Budget del mese', icon: icons.budget },
  { to: '/impostazioni/ricorrenti', label: 'Spese e entrate fisse', icon: icons.fisse },
  { to: '/obiettivi', label: 'Salvadanai', icon: icons.salvadanai },
  { to: '/debiti', label: 'Debiti e rate', icon: icons.debiti },
] as const

const topLevel = new Set(['/', '/movimenti', '/gruppi', '/consulente'])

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
      {/* in cima a ogni pagina: tira giù per aggiornare sincronizzazione e gruppi */}
      <PullToRefresh onRefresh={refreshAll} />
      <Outlet />
      {topLevel.has(pathname) && (
        <>
          {/* spazio vuoto alto quanto la barra, così l'ultimo contenuto non finisce sotto */}
          <div aria-hidden="true" className="h-[calc(5.75rem+env(safe-area-inset-bottom))] shrink-0 lg:hidden" />
          <TabBar news={news} />
        </>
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

function TabItem({ to, label, icon: Icon, news }: { to: string; label: string; icon: (typeof sections)[number]['icon']; news: number }) {
  return (
    <li className="min-w-0 flex-1">
      <NavLink
        to={to}
        end={to === '/'}
        className={({ isActive }) =>
          // misure in px: la barra resta uguale anche con il testo grande, così i nomi non escono
          `flex h-[66px] flex-col items-center justify-center gap-1 text-[12px] font-bold ${isActive ? 'text-brand-ink' : 'text-muted'}`
        }
      >
        {({ isActive }) => (
          <>
            <span className={`relative grid h-8 w-12 place-items-center rounded-full transition ${isActive ? 'bg-brand-soft' : ''}`}>
              <Icon className="size-6" strokeWidth={isActive ? 2.5 : 2} aria-hidden="true" />
              {to === '/gruppi' && <Badge n={news} />}
            </span>
            <span className="max-w-full truncate px-0.5">{label}</span>
          </>
        )}
      </NavLink>
    </li>
  )
}

function TabBar({ news }: { news: number }) {
  const [a, b, c, d] = sections
  return (
    <nav aria-label="Sezioni" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-safe backdrop-blur-md lg:hidden">
      <ul className="mx-auto flex max-w-xl items-end">
        <TabItem {...a} news={news} />
        <TabItem {...b} news={news} />
        {/* la cosa che si fa più spesso: sempre al centro, sempre sotto il pollice */}
        <li className="relative min-w-0 flex-1">
          <Link to="/nuovo" className="flex h-[66px] flex-col items-center justify-end gap-1 pb-[9px] text-[12px] font-bold text-ink">
            <span className="absolute -top-5 left-1/2 grid size-[3.75rem] -translate-x-1/2 place-items-center rounded-full bg-brand text-white shadow-add ring-4 ring-canvas active:scale-95">
              <icons.aggiungi className="size-8" strokeWidth={2.8} aria-hidden="true" />
            </span>
            Aggiungi
          </Link>
        </li>
        <TabItem {...c} news={news} />
        <TabItem {...d} news={news} />
      </ul>
    </nav>
  )
}

const sideItem = ({ isActive }: { isActive: boolean }) =>
  `flex h-12 items-center gap-3 rounded-xl px-3 text-base font-semibold transition ${isActive ? 'bg-brand-soft text-brand-ink' : 'text-ink hover:bg-fill'}`

function Sidebar({ news }: { news: number }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto border-r border-line bg-card px-4 py-5 lg:flex">
      <Link to="/" className="px-3">
        <Wordmark className="text-[1.875rem]" />
      </Link>
      <Link to="/nuovo" className="mt-6 flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand text-base font-semibold text-white hover:bg-brand-strong">
        <icons.aggiungi className="size-5" strokeWidth={2.6} aria-hidden="true" />
        Aggiungi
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
        <p className="mt-6 mb-1 px-3 text-sm font-semibold text-muted">Gestisci il mese</p>
        <ul className="space-y-1">
          {manage.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} className={sideItem}>
                <Icon className="size-5" strokeWidth={2} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <SyncBadge className="mt-4 mb-2 px-3" />
      <NavLink to="/impostazioni" className={sideItem}>
        <icons.impostazioni className="size-5" strokeWidth={2} aria-hidden="true" />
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

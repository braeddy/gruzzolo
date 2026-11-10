import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { CircleAlert, Cloud, CloudOff, LoaderCircle } from 'lucide-react'
import { Wordmark } from './Logo'
import { icons } from './icons'
import { useSyncState, useSyncStatus } from '../lib/sync'
import { useGroupList } from '../lib/groups'
import { refreshAll } from '../lib/refresh'
import { dismissUndo, runUndo, useUndoOffer } from '../lib/undo'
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
      {/* una pagina che si sta ancora scaricando: barra e menu restano al loro posto */}
      <Suspense fallback={<div className="flex-1" />}>
        <Outlet />
      </Suspense>
      {topLevel.has(pathname) && (
        <>
          {/* spazio vuoto alto quanto la barra, così l'ultimo contenuto non finisce sotto */}
          <div aria-hidden="true" className="h-[calc(5.5rem+env(safe-area-inset-bottom))] shrink-0 lg:hidden" />
          <TabBar news={news} />
        </>
      )}
      <UndoToast />
    </div>
  )
}

/** dopo un'eliminazione: si può tornare indietro per qualche secondo */
function UndoToast() {
  const offer = useUndoOffer()
  const { pathname } = useLocation()
  // cambiando pagina l'occasione è passata: non deve restare appesa sopra un'altra cosa
  const [shownOn, setShownOn] = useState(pathname)
  useEffect(() => {
    if (offer) setShownOn(pathname)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer])
  useEffect(() => {
    if (shownOn !== pathname) dismissUndo()
  }, [pathname, shownOn])
  if (!offer) return null
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink py-1.5 pr-1.5 pl-4 text-base text-canvas lg:bottom-6">
      <span className="min-w-0 flex-1">{offer.text}</span>
      <button type="button" onClick={() => runUndo()} className="min-h-11 shrink-0 rounded-xl px-3 font-bold active:bg-canvas/10">
        Annulla
      </button>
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
          `flex h-[62px] flex-col items-center justify-center gap-0.5 text-[12px] font-semibold ${isActive ? 'text-brand-ink' : 'text-muted'}`
        }
      >
        {({ isActive }) => (
          <>
            <span className="relative grid h-7 w-10 place-items-center">
              <Icon className="size-6" strokeWidth={isActive ? 2.5 : 1.9} aria-hidden="true" />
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
    <nav aria-label="Sezioni" className="fixed inset-x-0 bottom-0 z-30 bg-card/95 pb-safe backdrop-blur-md lg:hidden">
      <ul className="mx-auto flex max-w-xl items-center">
        <TabItem {...a} news={news} />
        <TabItem {...b} news={news} />
        {/* la cosa che si fa più spesso: sempre al centro, sempre sotto il pollice */}
        <li className="flex min-w-0 flex-1 justify-center">
          <Link to="/nuovo" aria-label="Aggiungi un movimento" title="Aggiungi" className="grid size-14 place-items-center rounded-full bg-brand text-white active:scale-95">
            <icons.aggiungi className="size-7" strokeWidth={2.6} aria-hidden="true" />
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
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto bg-card px-4 py-5 lg:flex">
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

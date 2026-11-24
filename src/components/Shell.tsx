import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { CircleAlert, Cloud, CloudOff, LoaderCircle } from 'lucide-react'
import { Wordmark } from './Logo'
import { PageError } from './PageError'
import { icons } from './icons'
import { useSyncState, useSyncStatus } from '../lib/sync'
import { useGroupList } from '../lib/groups'
import { refreshAll } from '../lib/refresh'
import { dismissUndo, runUndo, useUndoOffer } from '../lib/undo'
import { PullToRefresh } from './PullToRefresh'
import { ProfileSideLink } from './ProfileButton'
import { heroButtonInfo, useHeroButtons } from './heroButtons'
import { monthOf, today } from '../lib/dates'

// Struttura di tutte le pagine (tranne il benvenuto):
//  - telefono: capsula in basso con le sezioni e, a destra, il cerchio per aggiungere un movimento
//  - computer: barra laterale fissa a sinistra, contenuto largo a destra

export const sections = [
  { to: '/', label: 'Mese', icon: icons.mese },
  { to: '/movimenti', label: 'Movimenti', icon: icons.movimenti },
  { to: '/gruppi', label: 'Gruppi', icon: icons.gruppi },
] as const

const topLevel = new Set(sections.map((s) => s.to as string))

/** quante novità scritte da altri ci sono nei gruppi */
function useGroupNews() {
  const list = useGroupList()
  return list?.reduce((s, v) => s + v.unread, 0) ?? 0
}

export function Shell() {
  const { pathname } = useLocation()
  const news = useGroupNews()
  return (
    <div className="flex min-h-dvh flex-col lg:pl-66">
      <Sidebar news={news} />
      {/* in cima a ogni pagina: tira giù per aggiornare sincronizzazione e gruppi */}
      <PullToRefresh onRefresh={refreshAll} />
      {/* una pagina che si sta ancora scaricando: barra e menu restano al loro posto */}
      {/* se la pagina si rompe resta questo riquadro con il motivo, non solo lo sfondo; cambiando pagina si riparte */}
      <PageError key={pathname}>
        <Suspense fallback={<div className="flex-1" />}>
          <Outlet />
        </Suspense>
      </PageError>
      {topLevel.has(pathname) && (
        <>
          {/* spazio vuoto alto quanto la barra, così l'ultimo contenuto non finisce sotto */}
          <div aria-hidden="true" className="h-[calc(64px+var(--tabbar-bottom)+0.5rem)] shrink-0 lg:hidden" />
          <TabBar news={news} pathname={pathname} />
        </>
      )}
      <UndoToast tabBar={topLevel.has(pathname)} />
    </div>
  )
}

/** dopo un'eliminazione: si può tornare indietro per qualche secondo */
function UndoToast({ tabBar }: { tabBar: boolean }) {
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
    <div
      role="status"
      className={`glass-strong fixed inset-x-4 z-40 mx-auto flex max-w-md animate-[pop-in_.45s_var(--ease-spring)] items-center gap-3 rounded-full py-1.5 pr-1.5 pl-5 text-base text-ink lg:bottom-6 ${tabBar ? 'bottom-[calc(64px+var(--tabbar-bottom)+0.75rem)]' : 'bottom-[calc(env(safe-area-inset-bottom)+0.75rem)]'}`}
    >
      <span className="min-w-0 flex-1">{offer.text}</span>
      <button type="button" onClick={() => runUndo()} className="min-h-11 shrink-0 rounded-full px-4 font-bold text-brand-ink active:bg-ink/[.07]">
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
    <li className="relative min-w-0 flex-1">
      <NavLink
        to={to}
        end={to === '/'}
        className={({ isActive }) =>
          // misure in px: la barra resta uguale anche con il testo grande, così i nomi non escono
          `flex h-[56px] flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold tracking-[-0.01em] transition-[color,transform] duration-300 active:scale-95 ${isActive ? 'text-brand-ink' : 'text-ink/75'}`
        }
      >
        {({ isActive }) => (
          <>
            <span className="relative grid h-7 w-10 place-items-center">
              <Icon className="size-6" strokeWidth={isActive ? 2.4 : 1.9} aria-hidden="true" />
              {to === '/gruppi' && <Badge n={news} />}
            </span>
            <span className="max-w-full truncate">{label}</span>
          </>
        )}
      </NavLink>
    </li>
  )
}

/**
 * telefono: una capsula di vetro con le sezioni, staccata dai bordi come in iOS 26, e accanto il cerchio verde per
 * aggiungere, la cosa che si fa più spesso. Sotto la sezione attiva una goccia più chiara che scivola da una all'altra.
 */
function TabBar({ news, pathname }: { news: number; pathname: string }) {
  const active = sections.findIndex((s) => s.to === pathname)
  return (
    <>
      {/* i contenuti che passano sotto la barra sfumano, invece di tagliarsi di netto */}
      <div aria-hidden="true" className="edge-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 h-[calc(64px+var(--tabbar-bottom)+1rem)] lg:hidden" />
      <nav aria-label="Sezioni" className="fixed inset-x-0 bottom-(--tabbar-bottom) z-30 mx-auto flex max-w-xl items-center gap-2 px-3 lg:hidden">
        <ul className="glass-strong relative flex h-[64px] min-w-0 flex-1 items-center rounded-full px-1">
          {active >= 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1 left-1 h-[56px] rounded-full bg-ink/[.08] shadow-[inset_0_1px_0_var(--glass-edge)] transition-transform duration-500 ease-spring"
              style={{ width: `calc((100% - 8px) / ${sections.length})`, transform: `translateX(${active * 100}%)` }}
            />
          )}
          {sections.map((s) => (
            <TabItem key={s.to} {...s} news={news} />
          ))}
        </ul>
        <Link
          to="/nuovo"
          aria-label="Aggiungi un movimento"
          title="Aggiungi"
          className="glass-tint grid size-[64px] shrink-0 place-items-center rounded-full transition-transform duration-300 ease-spring active:scale-90"
        >
          <icons.aggiungi className="size-7" strokeWidth={2.6} aria-hidden="true" />
        </Link>
      </nav>
    </>
  )
}

const sideItem = ({ isActive }: { isActive: boolean }) =>
  `flex h-12 items-center gap-3 rounded-full px-4 text-base font-semibold transition ${isActive ? 'bg-ink/[.07] text-brand-ink' : 'text-ink hover:bg-ink/[.05]'}`

/** computer: un pannello di vetro che galleggia a sinistra */
function Sidebar({ news }: { news: number }) {
  const manage = useHeroButtons()
  return (
    <aside className="glass fixed inset-y-3 left-3 z-30 hidden w-60 flex-col overflow-y-auto rounded-3xl px-3 py-5 lg:flex">
      <Link to="/" className="px-4">
        <Wordmark className="text-[1.875rem]" />
      </Link>
      <Link to="/nuovo" className="glass-tint mt-6 flex h-12 shrink-0 items-center justify-center gap-2 rounded-full text-base font-semibold transition-transform active:scale-[.97]">
        <icons.aggiungi className="size-5" strokeWidth={2.6} aria-hidden="true" />
        Aggiungi
      </Link>
      <nav aria-label="Sezioni" className="mt-6 flex-1">
        <ul className="space-y-0.5">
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
        {/* quello che sul telefono sta nei pulsanti in fondo al riquadro del mese: stessa scelta (Profilo → Cosa vedere) */}
        {manage.length > 0 && (
          <>
            <p className="mt-6 mb-1 px-4 text-sm font-semibold text-muted">Gestisci il mese</p>
            <ul className="space-y-0.5">
              {manage.map((id) => {
                const { long, icon: Icon, to } = heroButtonInfo[id]
                return (
                  <li key={id}>
                    <NavLink to={to(monthOf(today()))} className={sideItem}>
                      <Icon className="size-5" strokeWidth={2} aria-hidden="true" />
                      {long}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </nav>
      <SyncBadge className="mt-4 mb-2 px-4" />
      <ProfileSideLink />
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

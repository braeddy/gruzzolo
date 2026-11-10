import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Share, X } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { icons } from '../components/icons'
import {
  CategoriesWidget,
  DebtsWidget,
  GroupsWidget,
  InsightsWidget,
  ManageWidget,
  MethodWidget,
  MonthClosedWidget,
  MonthHero,
  NextMoveWidget,
  PotsWidget,
  RecentWidget,
  TrendWidget,
  UpcomingWidget,
} from '../components/widgets'
import { allWidgets, defaultWidgets, setSetting, type WidgetId } from '../lib/db'
import { monthLabel, monthOf, shiftMonth, today } from '../lib/dates'
import type { Data } from '../lib/finance'
import { createLock, lockSupported } from '../lib/lock'
import { readSetting, writeSetting } from '../lib/storage'
import { useData } from '../lib/useData'

export const widgetLabels: Record<WidgetId, string> = {
  chiusura: 'Com’è andato il mese scorso',
  movimenti: 'Movimenti del mese',
  categorie: 'Dove vanno i soldi',
  gruppi: 'Amici',
  gestisci: 'Budget, fisse, salvadanai, debiti',
  scadenze: 'In arrivo',
  segnali: 'Da tenere d’occhio',
  andamento: 'Ultimi 6 mesi',
  mossa: 'La tua prossima mossa',
  salvadanai: 'Salvadanai',
  debiti: 'Debiti e rate',
  metodo: 'Metodo di risparmio',
}

const render: Record<WidgetId, (d: Data, month: string) => ReactNode> = {
  chiusura: (d, m) => (m === monthOf(today()) ? <MonthClosedWidget data={d} /> : null),
  movimenti: (d, m) => <RecentWidget data={d} month={m} />,
  categorie: (d, m) => <CategoriesWidget data={d} month={m} />,
  gruppi: () => <GroupsWidget />,
  gestisci: () => <ManageWidget />,
  scadenze: (d) => <UpcomingWidget data={d} />,
  segnali: (d) => <InsightsWidget data={d} />,
  andamento: (d) => <TrendWidget data={d} />,
  mossa: (d) => <NextMoveWidget data={d} />,
  salvadanai: (d) => <PotsWidget data={d} />,
  debiti: (d) => <DebtsWidget data={d} />,
  metodo: (d) => <MethodWidget data={d} />,
}

/** riquadri scelti (quelli di versioni vecchie che non esistono più vengono ignorati) */
export function homeWidgets(d: Data) {
  return (d.settings.homeWidgets ?? defaultWidgets).filter((w) => allWidgets.includes(w))
}

/** "Novembre": anche con il testo più grande la parola deve starci intera accanto alle frecce */
function MonthTitle({ month }: { month: string }) {
  return <span className="text-[min(1.875rem,8.5vw)] capitalize">{monthLabel(month).split(' ')[0]}</span>
}

// Il titolo della pagina è il mese: tutto ruota attorno a lui, e le frecce portano ai mesi passati con tutta la pagina.
export function HomePage() {
  const data = useData()
  const now = monthOf(today())
  const [month, setMonth] = useState(now)
  if (!data) return <Splash />

  return (
    <Screen
      wide
      title={<MonthTitle month={month} />}
      // l'anno si scrive solo se non è quello in corso
      subtitle={month.slice(0, 4) !== today().slice(0, 4) ? month.slice(0, 4) : undefined}
      right={
        <>
          <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Mese precedente" className="grid size-11 place-items-center rounded-full hover:bg-ink/5 active:bg-ink/5">
            <ChevronLeft className="size-6" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMonth(shiftMonth(month, 1))}
            disabled={month >= now}
            aria-label="Mese successivo"
            className="grid size-11 place-items-center rounded-full hover:bg-ink/5 active:bg-ink/5 disabled:opacity-25"
          >
            <ChevronRight className="size-6" aria-hidden="true" />
          </button>
          <span className="lg:hidden">
            <HeaderLink to="/impostazioni" label="Impostazioni">
              <icons.impostazioni className="size-6" strokeWidth={1.9} />
            </HeaderLink>
          </span>
        </>
      }
    >
      <div className="gap-4 md:columns-2 xl:columns-3">
        <MonthHero data={data} month={month} />
        <InstallHint />
        <FaceIdHint data={data} />
        {homeWidgets(data).map((id) => (
          <Fragment key={id}>{render[id](data, month)}</Fragment>
        ))}
      </div>
    </Screen>
  )
}

/** una volta sola: proponi di proteggere l'app con Face ID */
function FaceIdHint({ data }: { data: Data }) {
  const [supported, setSupported] = useState(false)
  const [hidden, setHidden] = useState(() => readSetting('gruzzolo-faceid-proposto') === '1')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    lockSupported().then(setSupported)
  }, [])
  if (hidden || !supported || data.settings.lockCredential) return null

  function close() {
    writeSetting('gruzzolo-faceid-proposto', '1')
    setHidden(true)
  }

  async function enable() {
    setBusy(true)
    try {
      await setSetting('lockCredential', await createLock(data.settings.profile.name))
      close()
    } catch {
      setBusy(false)
    }
  }

  return (
    <div className="mb-6 flex min-h-14 break-inside-avoid items-center gap-2 rounded-2xl bg-card py-1.5 pr-1.5 pl-4">
      <span className="min-w-0 flex-1 text-base font-medium">Proteggi con Face ID</span>
      <button type="button" onClick={enable} disabled={busy} className="min-h-11 shrink-0 px-2 text-base font-semibold text-brand-ink disabled:opacity-50">
        Attivalo
      </button>
      <button type="button" aria-label="Non ora" onClick={close} className="grid size-11 shrink-0 place-items-center rounded-full text-muted active:bg-fill">
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}

/** su iPhone in Safari: ricorda come installare l'app sulla schermata Home */
function InstallHint() {
  const [hidden, setHidden] = useState(() => readSetting('gruzzolo-install-visto') === '1')
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  if (hidden || standalone || !ios) return null
  return (
    <div className="relative mb-6 break-inside-avoid rounded-2xl bg-card p-4 pr-12 text-base">
      <p className="font-medium">Installa Gruzzolo sull’iPhone</p>
      <p className="mt-0.5 text-muted">
        Tocca <Share className="inline size-5 align-text-bottom" aria-label="Condividi" /> e poi «Aggiungi alla schermata Home».
      </p>
      <button
        type="button"
        aria-label="Chiudi"
        onClick={() => {
          writeSetting('gruzzolo-install-visto', '1')
          setHidden(true)
        }}
        className="absolute top-1.5 right-1.5 grid size-11 place-items-center rounded-full text-muted active:bg-fill"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}

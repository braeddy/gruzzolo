import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { LayoutDashboard, ScanFace, Settings, Share, X } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { Button } from '../components/ui'
import {
  DebtsWidget,
  MonthClosedWidget,
  NextMoveWidget,
  GroupsWidget,
  InsightsWidget,
  MarketsWidget,
  MethodWidget,
  MonthWidget,
  PortfolioWidget,
  PotsWidget,
  RecentWidget,
  SummaryWidget,
  UpcomingWidget,
} from '../components/widgets'
import { allWidgets, defaultWidgets, setSetting, type WidgetId } from '../lib/db'
import { fullDate, today } from '../lib/dates'
import type { Data } from '../lib/finance'
import { createLock, lockSupported } from '../lib/lock'
import { readSetting, writeSetting } from '../lib/storage'
import { useData } from '../lib/useData'

export const widgetLabels: Record<WidgetId, string> = {
  spendibile: 'Patrimonio e budget del mese',
  chiusura: 'Com’è andato il mese scorso',
  mossa: 'La tua prossima mossa',
  segnali: 'Segnali sui tuoi soldi',
  mese: 'Questo mese',
  gruppi: 'Gruppi (se ne hai)',
  movimenti: 'Ultimi movimenti',
  scadenze: 'Prossime scadenze',
  salvadanai: 'Salvadanai',
  debiti: 'Debiti e rate (se ne hai)',
  metodo: 'Metodo di risparmio e budget',
  investimenti: 'Investimenti',
  mercati: 'Mercati',
}

const render: Record<WidgetId, (d: Data) => ReactNode> = {
  spendibile: (d) => <SummaryWidget data={d} />,
  chiusura: (d) => <MonthClosedWidget data={d} />,
  mossa: (d) => <NextMoveWidget data={d} />,
  segnali: (d) => <InsightsWidget data={d} />,
  mese: (d) => <MonthWidget data={d} />,
  gruppi: () => <GroupsWidget />,
  movimenti: (d) => <RecentWidget data={d} />,
  scadenze: (d) => <UpcomingWidget data={d} />,
  salvadanai: (d) => <PotsWidget data={d} />,
  debiti: (d) => <DebtsWidget data={d} />,
  metodo: (d) => <MethodWidget data={d} />,
  investimenti: (d) => <PortfolioWidget data={d} />,
  mercati: (d) => <MarketsWidget data={d} />,
}

/** riquadri scelti (quelli di versioni vecchie che non esistono più vengono ignorati) */
export function homeWidgets(d: Data) {
  return (d.settings.homeWidgets ?? defaultWidgets).filter((w) => allWidgets.includes(w))
}

// Home essenziale: solo le cose che servono ogni giorno. Il resto si accende in "Cosa vedere in Home".
export function HomePage() {
  const data = useData()
  if (!data) return <Splash />
  const name = data.settings.profile.name

  return (
    <Screen
      wide
      title={name ? `Ciao ${name}` : 'Ciao!'}
      subtitle={fullDate(today())}
      right={
        <span className="lg:hidden">
          <HeaderLink to="/impostazioni" label="Impostazioni">
            <Settings className="size-6" strokeWidth={2} />
          </HeaderLink>
        </span>
      }
    >
      <InstallHint />
      <FaceIdHint data={data} />
      <div className="gap-4 md:columns-2 xl:columns-3">
        {homeWidgets(data).map((id) => (
          <Fragment key={id}>{render[id](data)}</Fragment>
        ))}
      </div>
      <Link
        to="/impostazioni/home"
        className="mx-auto mt-2 flex h-12 w-fit items-center gap-2 rounded-xl px-4 text-base font-semibold text-brand hover:bg-brand-soft"
      >
        <LayoutDashboard className="size-5" aria-hidden="true" />
        Scegli cosa vedere in Home
      </Link>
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
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-4 shadow-card">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand" aria-hidden="true">
        <ScanFace className="size-6" />
      </span>
      <span className="min-w-0 flex-1 basis-48">
        <span className="block text-base font-semibold">Proteggi i tuoi conti con Face ID</span>
        <span className="block text-sm text-muted">Chi prende il telefono sbloccato non vedrà i tuoi soldi.</span>
      </span>
      <span className="flex w-full gap-2 sm:w-auto">
        <Button size="sm" variant="secondary" onClick={close} className="flex-1 sm:flex-none">
          Non ora
        </Button>
        <Button size="sm" onClick={enable} busy={busy} className="flex-1 sm:flex-none">
          Attiva
        </Button>
      </span>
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
    <div className="relative mb-4 rounded-2xl border border-line bg-card p-4 pr-12 text-base shadow-card">
      <p className="font-semibold">Installa Gruzzolo sull’iPhone</p>
      <p className="mt-0.5 text-muted">
        Tocca <Share className="inline size-5 align-text-bottom" aria-label="Condividi" /> e poi «Aggiungi alla schermata Home». Così funziona come
        un’app e i dati restano al sicuro.
      </p>
      <button
        type="button"
        aria-label="Chiudi"
        onClick={() => {
          writeSetting('gruzzolo-install-visto', '1')
          setHidden(true)
        }}
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full active:bg-ink/5"
      >
        <X className="size-5" />
      </button>
    </div>
  )
}

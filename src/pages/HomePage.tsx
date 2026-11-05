import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { LayoutDashboard, ScanFace, Share, X } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { icons } from '../components/icons'
import { Button, IconTile } from '../components/ui'
import {
  AffordRow,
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
import { fullDate, monthOf, today } from '../lib/dates'
import type { Data } from '../lib/finance'
import { createLock, lockSupported } from '../lib/lock'
import { readSetting, writeSetting } from '../lib/storage'
import { useData } from '../lib/useData'

export const widgetLabels: Record<WidgetId, string> = {
  chiusura: 'Com’è andato il mese scorso',
  movimenti: 'Movimenti del mese',
  categorie: 'Dove vanno i soldi',
  gruppi: 'Con gli amici',
  segnali: 'Da tenere d’occhio',
  scadenze: 'In arrivo',
  gestisci: 'Gestisci il mese',
  andamento: 'Ultimi 6 mesi',
  mossa: 'La tua prossima mossa',
  salvadanai: 'Salvadanai',
  debiti: 'Debiti e rate',
  metodo: 'Metodo di risparmio',
}

const render: Record<WidgetId, (d: Data, month: string) => ReactNode> = {
  chiusura: (d) => <MonthClosedWidget data={d} />,
  movimenti: (d, m) => <RecentWidget data={d} month={m} />,
  categorie: (d, m) => <CategoriesWidget data={d} month={m} />,
  gruppi: (d) => <GroupsWidget data={d} />,
  segnali: (d) => <InsightsWidget data={d} />,
  scadenze: (d) => <UpcomingWidget data={d} />,
  gestisci: (d) => <ManageWidget data={d} />,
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

// Tutto ruota attorno al mese: in cima sempre il riquadro con quanto hai speso rispetto a quanto è entrato,
// sotto i movimenti e il resto. Le frecce del riquadro portano indietro nei mesi passati e tutta la pagina li segue.
export function HomePage() {
  const data = useData()
  const [month, setMonth] = useState(() => monthOf(today()))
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
            <icons.impostazioni className="size-6" strokeWidth={2} />
          </HeaderLink>
        </span>
      }
    >
      <InstallHint />
      <FaceIdHint data={data} />
      <div className="gap-4 md:columns-2 xl:columns-3">
        <MonthHero data={data} month={month} onMonth={setMonth} />
        <AffordRow />
        {homeWidgets(data).map((id) => (
          <Fragment key={id}>{render[id](data, month)}</Fragment>
        ))}
      </div>
      <Link
        to="/impostazioni/home"
        className="mx-auto mt-2 flex h-12 w-fit items-center gap-2 rounded-xl px-4 text-base font-semibold text-brand-ink hover:bg-brand-soft"
      >
        <LayoutDashboard className="size-5" aria-hidden="true" />
        Scegli cosa vedere qui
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
      <IconTile icon={ScanFace} tone="brand" />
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

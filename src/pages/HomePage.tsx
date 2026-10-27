import { Fragment, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { MessageCircle, Settings, Share, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import {
  AffordWidget,
  InsightsWidget,
  MarketsWidget,
  MethodWidget,
  MonthWidget,
  NetWorthWidget,
  PortfolioWidget,
  PotsWidget,
  RecentWidget,
  SafeWidget,
  UpcomingWidget,
} from '../components/widgets'
import { allWidgets, type WidgetId } from '../lib/db'
import { fullDate, today } from '../lib/dates'
import type { Data } from '../lib/finance'
import { readSetting, writeSetting } from '../lib/storage'
import { useData } from '../lib/useData'

export const widgetLabels: Record<WidgetId, string> = {
  spendibile: 'Quanto puoi spendere',
  segnali: 'Segnali sui tuoi soldi',
  mese: 'Questo mese',
  posso: 'Posso permettermelo?',
  metodo: 'Metodo di risparmio e budget',
  salvadanai: 'Salvadanai',
  scadenze: 'In arrivo',
  patrimonio: 'Patrimonio',
  investimenti: 'Investimenti',
  mercati: 'Mercati',
  movimenti: 'Ultimi movimenti',
}

const render: Record<WidgetId, (d: Data) => ReactNode> = {
  spendibile: (d) => <SafeWidget data={d} />,
  segnali: (d) => <InsightsWidget data={d} />,
  mese: (d) => <MonthWidget data={d} />,
  posso: () => <AffordWidget />,
  metodo: (d) => <MethodWidget data={d} />,
  salvadanai: (d) => <PotsWidget data={d} />,
  scadenze: (d) => <UpcomingWidget data={d} />,
  patrimonio: (d) => <NetWorthWidget data={d} />,
  investimenti: (d) => <PortfolioWidget data={d} />,
  mercati: (d) => <MarketsWidget data={d} />,
  movimenti: (d) => <RecentWidget data={d} />,
}

// Home a riquadri: ognuno sceglie quali vedere e in che ordine (Impostazioni → Riquadri della Home).
// Telefono: una colonna; computer: due o tre colonne.
export function HomePage() {
  const data = useData()
  if (!data) return <Splash />
  const name = data.settings.profile.name
  const widgets = data.settings.homeWidgets ?? allWidgets

  return (
    <Screen
      wide
      title={name ? `Ciao ${name}` : 'Ciao!'}
      subtitle={fullDate(today())}
      right={
        <>
          <HeaderLink to="/impostazioni/home" label="Scegli i riquadri">
            <SlidersHorizontal className="size-[22px]" strokeWidth={2} />
          </HeaderLink>
          <HeaderLink to="/chat" label="Chiedi all’AI">
            <MessageCircle className="size-[22px]" strokeWidth={2} />
          </HeaderLink>
          <span className="lg:hidden">
            <HeaderLink to="/impostazioni" label="Impostazioni">
              <Settings className="size-[22px]" strokeWidth={2} />
            </HeaderLink>
          </span>
        </>
      }
    >
      <InstallHint />
      {!data.settings.ai && (
        <Link to="/impostazioni/ai" className="mb-4 flex items-center gap-3 rounded-2xl border border-brand/30 bg-brand-soft p-3 hover:bg-brand-soft/70">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white" aria-hidden="true">
            <Sparkles className="size-5" />
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-semibold">Collega l’AI, è gratis</span>
            <span className="block text-muted">Serve per la chat, i consigli e il check-up. Ci vogliono 2 minuti.</span>
          </span>
        </Link>
      )}
      <div className="gap-4 md:columns-2 xl:columns-3">
        {widgets.map((id) => (
          <Fragment key={id}>{render[id]?.(data)}</Fragment>
        ))}
      </div>
    </Screen>
  )
}

/** su iPhone in Safari: ricorda come installare l'app sulla schermata Home */
function InstallHint() {
  const [hidden, setHidden] = useState(() => readSetting('gruzzolo-install-visto') === '1')
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  if (hidden || standalone || !ios) return null
  return (
    <div className="relative mb-4 rounded-2xl border border-line bg-white p-3 pr-10 text-sm shadow-card">
      <p className="font-semibold">Installa Gruzzolo sull’iPhone</p>
      <p className="mt-0.5 text-muted">
        Tocca <Share className="inline size-4 align-text-bottom" aria-label="Condividi" /> e poi «Aggiungi alla schermata Home». Così funziona come
        un’app e i dati restano al sicuro.
      </p>
      <button
        type="button"
        aria-label="Chiudi"
        onClick={() => {
          writeSetting('gruzzolo-install-visto', '1')
          setHidden(true)
        }}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full active:bg-black/5"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}

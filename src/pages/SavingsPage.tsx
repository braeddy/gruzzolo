import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { icons } from '../components/icons'
import { MethodWidget, PotRows } from '../components/widgets'
import { Term } from '../components/Term'
import { Meter, Widget } from '../components/ui'
import { emergency, typical, type Data } from '../lib/finance'
import { eur } from '../lib/money'
import { useData } from '../lib/useData'

const r = (c: number) => eur(c, { round: true })

/** i salvadanai: i soldi che metti da parte per qualcosa, con il fondo emergenza per primo */
export function GoalsPage() {
  const data = useData()
  if (!data) return <Splash />
  const showMethod = data.settings.method !== 'nessuno' || data.budgets.length > 0
  return (
    <Screen
      title="Salvadanai"
      back="/"
      right={
        <HeaderLink to="/conti/nuovo?tipo=salvadanaio" label="Nuovo salvadanaio">
          <Plus className="size-7" strokeWidth={2} />
        </HeaderLink>
      }
    >
      <EmergencyCard data={data} />
      <Widget title="I tuoi obiettivi" icon={icons.salvadanai} tone="saved">
        <PotRows data={data} />
      </Widget>
      {showMethod && <MethodWidget data={data} />}
    </Screen>
  )
}

function EmergencyCard({ data }: { data: Data }) {
  const em = emergency(data)
  if (typical(data).expense <= 0) return null
  return (
    <section className="mb-4 rounded-2xl border border-line bg-card p-4 shadow-card">
      <p className="text-base">
        <Term word="emergenza" />:{' '}
        <strong>{em.ok ? 'completo' : `${Number.isFinite(em.months) ? em.months.toFixed(1).replace('.', ',') : 'molti'} mesi su ${em.targetMonths}`}</strong>
      </p>
      <div className="mt-2">
        <Meter ratio={em.target ? em.fund / em.target : 0} label="Fondo emergenza" />
      </div>
      {!em.ok && <p className="mt-2 text-sm text-muted">Mancano {r(Math.max(0, em.target - em.fund))}. Viene prima degli altri obiettivi.</p>}
      {!em.flagged && (
        <Link to="/conti/nuovo?tipo=salvadanaio&emergenza=1" className="mt-1 flex min-h-11 items-center text-base font-semibold text-brand-ink">
          Crea il salvadanaio del fondo emergenza →
        </Link>
      )}
    </section>
  )
}

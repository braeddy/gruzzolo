import { NavLink } from 'react-router'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { NetWorthBreakdown } from '../components/widgets'
import { SavingsView } from './SavingsPage'
import { InvestmentsView } from './InvestmentsPage'
import { useData } from '../lib/useData'

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-12 items-center justify-center rounded-[10px] text-lg font-semibold transition ${isActive ? 'bg-card text-ink shadow-sm' : 'text-muted'}`

/** Patrimonio: tutto quello che hai, con due viste (Risparmi e Investimenti) */
export function WealthPage({ tab }: { tab: 'risparmi' | 'investimenti' }) {
  const data = useData()
  if (!data) return <Splash />
  return (
    <Screen wide title="Patrimonio" subtitle="Tutto quello che hai">
      <section className="rounded-2xl border border-line bg-card p-5 shadow-card">
        <p className="mb-1 text-base font-semibold text-muted">In tutto hai</p>
        <NetWorthBreakdown data={data} />
      </section>
      <nav aria-label="Vista" className="my-4 grid grid-cols-2 gap-1 rounded-xl bg-fill-strong/70 p-1 md:max-w-md">
        <NavLink to="/patrimonio" end replace className={tabClass}>
          Risparmi
        </NavLink>
        <NavLink to="/patrimonio/investimenti" replace className={tabClass}>
          Investimenti
        </NavLink>
      </nav>
      {tab === 'risparmi' ? <SavingsView data={data} /> : <InvestmentsView data={data} />}
    </Screen>
  )
}

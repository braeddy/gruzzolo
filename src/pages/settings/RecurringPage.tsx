import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { HeaderLink, Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Card, Empty, SectionTitle, Stat } from '../../components/ui'
import type { Recurring } from '../../lib/db'
import { dayLabel } from '../../lib/dates'
import { monthlyEquivalent, type Data } from '../../lib/finance'
import { frequencyLabel } from '../../lib/labels'
import { eur } from '../../lib/money'
import { useData } from '../../lib/useData'

export function RecurringPage() {
  const data = useData()
  if (!data) return <Splash />
  const active = data.recurring.filter((r) => r.active).sort((a, b) => a.nextDate.localeCompare(b.nextDate))
  const inactive = data.recurring.filter((r) => !r.active)
  const monthlyIn = active.filter((r) => r.kind === 'entrata').reduce((s, r) => s + monthlyEquivalent(r), 0)
  const monthlyOut = active.filter((r) => r.kind === 'uscita').reduce((s, r) => s + monthlyEquivalent(r), 0)
  const monthlySaved = active.filter((r) => r.kind === 'trasferimento' || r.kind === 'investimento').reduce((s, r) => s + monthlyEquivalent(r), 0)

  return (
    <Screen
      title="Spese e entrate fisse"
      back="/impostazioni"
      right={
        <HeaderLink to="/impostazioni/ricorrenti/nuovo" label="Nuovo ricorrente">
          <Plus className="size-7" strokeWidth={1.8} />
        </HeaderLink>
      }
    >
      {active.length === 0 && inactive.length === 0 ? (
        <Empty emoji="🔁" title="Niente di ricorrente">
          Stipendio, affitto, Netflix, bollo auto, PAC: inseriscili una volta e si registreranno da soli alla data giusta.
        </Empty>
      ) : (
        <>
          <Card className="grid grid-cols-3 gap-3 p-4">
            <Stat label="Entrate" value={eur(monthlyIn, { round: true })} detail="al mese" />
            <Stat label="Fisse" value={eur(monthlyOut, { round: true })} detail="al mese" />
            <Stat label="Risparmio" value={eur(monthlySaved, { round: true })} detail="automatico" />
          </Card>
          <p className="mt-2 text-sm text-muted">Le spese che non sono mensili (bollo, assicurazione, abbonamenti trimestrali) sono divise per mese nei totali.</p>
          <SectionTitle>Prossimi</SectionTitle>
          <div className="-mx-4">
            {active.map((r) => (
              <RecurringRow key={r.id} data={data} r={r} />
            ))}
          </div>
          {inactive.length > 0 && (
            <>
              <SectionTitle>In pausa o finiti</SectionTitle>
              <div className="-mx-4 opacity-60">
                {inactive.map((r) => (
                  <RecurringRow key={r.id} data={data} r={r} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Screen>
  )
}

function RecurringRow({ data, r }: { data: Data; r: Recurring }) {
  const cat = data.categories.find((c) => c.id === r.categoryId)
  const to = data.accounts.find((a) => a.id === r.toAccountId)
  const holding = data.holdings.find((h) => h.id === r.holdingId)
  const emoji = r.kind === 'investimento' ? '📈' : r.kind === 'trasferimento' ? (to?.emoji ?? '🔁') : (cat?.emoji ?? '🔹')
  const title = r.note || (r.kind === 'investimento' ? `PAC ${holding?.name ?? ''}` : r.kind === 'trasferimento' ? `Verso ${to?.name ?? ''}` : cat?.name)
  const plus = r.kind === 'entrata'
  return (
    <Link to={`/impostazioni/ricorrenti/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 active:bg-black/[.04]">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-fill text-xl" aria-hidden="true">
        {emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">{title}</span>
        <span className="block truncate text-sm text-muted">
          {frequencyLabel(r)} · {r.active ? dayLabel(r.nextDate) : 'in pausa'}
        </span>
      </span>
      <span className={`shrink-0 font-semibold tabular-nums ${plus ? 'text-brand' : ''}`}>
        {plus ? '+' : '−'}
        {eur(r.amount)}
      </span>
    </Link>
  )
}

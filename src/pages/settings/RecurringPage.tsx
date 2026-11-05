import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { HeaderLink, Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { icons } from '../../components/icons'
import { Card, Empty, IconTile, SectionTitle, Stat } from '../../components/ui'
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
      back="/"
      right={
        <HeaderLink to="/impostazioni/ricorrenti/nuovo" label="Nuovo ricorrente">
          <Plus className="size-7" strokeWidth={1.8} />
        </HeaderLink>
      }
    >
      {active.length === 0 && inactive.length === 0 ? (
        <Empty emoji={icons.fisse} title="Niente di fisso">
          Stipendio, affitto, Netflix, bollo auto: inseriscili una volta e si registreranno da soli alla data giusta.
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
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card shadow-card">
            {active.map((r) => (
              <RecurringRow key={r.id} data={data} r={r} />
            ))}
          </div>
          {inactive.length > 0 && (
            <>
              <SectionTitle>In pausa o finiti</SectionTitle>
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card opacity-70 shadow-card">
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
  const emoji = r.kind === 'investimento' ? '📦' : r.kind === 'trasferimento' ? (to?.emoji ?? '🔁') : (cat?.emoji ?? '🔹')
  const title = r.note || (r.kind === 'investimento' ? 'Versamento' : r.kind === 'trasferimento' ? `Verso ${to?.name ?? ''}` : cat?.name)
  const plus = r.kind === 'entrata'
  return (
    <Link to={`/impostazioni/ricorrenti/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-fill/60 active:bg-fill">
      <IconTile icon={emoji} tone={plus ? 'in' : 'neutral'} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">{title}</span>
        <span className="block truncate text-sm text-muted">
          {frequencyLabel(r)} · {r.active ? dayLabel(r.nextDate) : 'in pausa'}
        </span>
      </span>
      <span className={`shrink-0 font-bold tabular-nums ${plus ? 'text-in-ink' : ''}`}>
        {plus ? '+' : '−'}
        {eur(r.amount)}
      </span>
    </Link>
  )
}

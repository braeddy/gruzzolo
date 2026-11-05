import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { HeaderLink, Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { SwipeRow } from '../../components/SwipeRow'
import { icons } from '../../components/icons'
import { Empty, SectionTitle } from '../../components/ui'
import type { Recurring } from '../../lib/db'
import { dayLabel } from '../../lib/dates'
import { monthlyEquivalent, type Data } from '../../lib/finance'
import { frequencyLabel } from '../../lib/labels'
import { eur } from '../../lib/money'
import { removeRecurring } from '../../lib/ops'
import { useData } from '../../lib/useData'

export function RecurringPage() {
  const data = useData()
  if (!data) return <Splash />
  const active = data.recurring.filter((r) => r.active).sort((a, b) => a.nextDate.localeCompare(b.nextDate))
  const inactive = data.recurring.filter((r) => !r.active)
  const monthlyIn = active.filter((r) => r.kind === 'entrata').reduce((s, r) => s + monthlyEquivalent(r), 0)
  const monthlyOut = active.filter((r) => r.kind === 'uscita').reduce((s, r) => s + monthlyEquivalent(r), 0)

  return (
    <Screen
      title="Spese e entrate fisse"
      back="/"
      right={
        <HeaderLink to="/impostazioni/ricorrenti/nuovo" label="Nuova spesa o entrata fissa">
          <Plus className="size-7" strokeWidth={2} />
        </HeaderLink>
      }
    >
      {active.length === 0 && inactive.length === 0 ? (
        <Empty emoji={icons.fisse} tone="neutral" title="Niente di fisso">
          Stipendio, affitto, Netflix: inseriscili una volta e si registrano da soli alla data giusta.
        </Empty>
      ) : (
        <>
          <p className="mb-4 flex justify-center gap-5 text-base text-muted">
            <span>
              Entrano <strong className="font-semibold text-ink tabular-nums">{eur(monthlyIn, { round: true })}</strong>
            </span>
            <span>
              Escono <strong className="font-semibold text-ink tabular-nums">{eur(monthlyOut, { round: true })}</strong>
            </span>
            <span>al mese</span>
          </p>
          <div className="overflow-hidden rounded-2xl bg-card">
            {active.map((r) => (
              <RecurringRow key={r.id} data={data} r={r} />
            ))}
          </div>
          {inactive.length > 0 && (
            <>
              <SectionTitle>In pausa o finiti</SectionTitle>
              <div className="overflow-hidden rounded-2xl bg-card opacity-70">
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
  const title = r.note || (r.kind === 'investimento' ? 'Versamento' : r.kind === 'trasferimento' ? `Verso ${to?.name ?? ''}` : cat?.name) || 'Movimento fisso'
  const plus = r.kind === 'entrata'
  return (
    <SwipeRow label={title} onDelete={() => removeRecurring(r)}>
      <Link to={`/impostazioni/ricorrenti/${r.id}`} draggable={false} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-fill/60 active:bg-fill">
        <span className="w-7 shrink-0 text-center text-[1.375rem] leading-none" aria-hidden="true">
          {emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{title}</span>
          <span className="block truncate text-sm text-muted">
            {frequencyLabel(r)} · {r.active ? dayLabel(r.nextDate) : 'in pausa'}
          </span>
        </span>
        <span className={`shrink-0 font-semibold tabular-nums ${plus ? 'text-in-ink' : ''}`}>
          {plus ? '+' : '−'}
          {eur(r.amount)}
        </span>
      </Link>
    </SwipeRow>
  )
}

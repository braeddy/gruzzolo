import { useState } from 'react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Notice } from '../../components/ui'
import { db } from '../../lib/db'
import { monthOf, shiftMonth, today } from '../../lib/dates'
import { monthTotals } from '../../lib/finance'
import { centsToInput, eur, parseAmount } from '../../lib/money'
import { useData } from '../../lib/useData'

export function BudgetsPage() {
  const data = useData()
  if (!data) return <Splash />
  const month = monthOf(today())
  const current = monthTotals(data, month)
  const past = [1, 2, 3].map((i) => monthTotals(data, shiftMonth(month, -i)))
  const total = data.budgets.reduce((s, b) => s + b.monthly, 0)

  return (
    <Screen title="Budget mensili" back="/impostazioni">
      <Notice>
        Scrivi quanto vuoi spendere al massimo ogni mese per le categorie che ti interessano. Lascia vuoto per non avere limiti. Sotto ogni categoria trovi la media degli
        ultimi 3 mesi.
      </Notice>
      {total > 0 && (
        <p className="mt-3 text-sm">
          Totale budget: <strong>{eur(total, { round: true })}</strong> al mese
        </p>
      )}
      <ul className="-mx-4 mt-2 divide-y divide-line">
        {data.categories
          .filter((c) => c.group !== 'entrata' && !c.archived)
          .map((c) => {
            const avg = past.reduce((s, m) => s + (m.byCategory.get(c.id) ?? 0), 0) / 3
            const budget = data.budgets.find((b) => b.categoryId === c.id)
            return (
              <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="text-xl" aria-hidden="true">
                  {c.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{c.name}</span>
                  <span className="block text-[13px] text-muted">
                    media {eur(avg, { round: true })} · questo mese {eur(current.byCategory.get(c.id) ?? 0, { round: true })}
                  </span>
                </span>
                <BudgetInput categoryId={c.id} initial={budget?.monthly ?? 0} label={c.name} />
              </li>
            )
          })}
      </ul>
    </Screen>
  )
}

function BudgetInput({ categoryId, initial, label }: { categoryId: string; initial: number; label: string }) {
  const [value, setValue] = useState(initial ? centsToInput(initial) : '')
  async function save() {
    const cents = parseAmount(value)
    if (!cents) await db.budgets.delete(categoryId)
    else await db.budgets.put({ categoryId, monthly: cents })
  }
  return (
    <div className="relative w-28 shrink-0">
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        placeholder="—"
        aria-label={`Budget ${label}`}
        className="h-10 w-full rounded-xl border border-line bg-field pr-7 pl-3 text-right text-base outline-none focus:border-ink/40 focus:bg-white"
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted">€</span>
    </div>
  )
}

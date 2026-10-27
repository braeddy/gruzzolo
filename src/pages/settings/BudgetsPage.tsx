import { useState } from 'react'
import { Sparkles, Wand2 } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, ErrorMessage, Meter } from '../../components/ui'
import { proposeBudgetsWithAi } from '../../lib/assistant'
import { proposeBudgets, type BudgetPlan } from '../../lib/budgetPlan'
import { db, setSetting, type Category } from '../../lib/db'
import { monthOf, today } from '../../lib/dates'
import { categoryAverages, monthBudget, monthTotals, type Data } from '../../lib/finance'
import { centsToInput, eur, parseAmount } from '../../lib/money'
import { useData } from '../../lib/useData'

const r = (c: number) => eur(c, { round: true })

/** budget del mese: tetto totale, budget per categoria scritti a mano o proposti (in automatico o dall'AI) */
export function BudgetsPage() {
  const data = useData()
  const [plan, setPlan] = useState<BudgetPlan | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  if (!data) return <Splash />
  const month = monthOf(today())
  const mb = monthBudget(data, month)
  const ai = data.settings.ai

  function show(p: BudgetPlan) {
    setPlan(p)
    setDraft(Object.fromEntries(p.lines.map((l) => [l.categoryId, centsToInput(l.amount)])))
    setDone('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function proposeWithAi() {
    if (!ai) return
    setBusy(true)
    setError('')
    try {
      show(await proposeBudgetsWithAi(ai))
    } catch (e) {
      setError((e as Error).message)
      show(proposeBudgets(data!))
    } finally {
      setBusy(false)
    }
  }

  async function apply() {
    if (!plan) return
    await db.transaction('rw', db.budgets, db.settings, async () => {
      for (const l of plan.lines) {
        const cents = parseAmount(draft[l.categoryId] ?? '') ?? 0
        if (cents > 0) await db.budgets.put({ categoryId: l.categoryId, monthly: cents })
        else await db.budgets.delete(l.categoryId)
      }
      // il totale torna a essere la somma delle categorie
      await setSetting('monthlyBudget', null)
    })
    setPlan(null)
    setDone('Budget applicato: lo trovi in Home e nei segnali.')
  }

  return (
    <Screen title="Budget del mese" back="/impostazioni">
      <div className="space-y-5">
        {plan ? (
          <PlanReview data={data} plan={plan} draft={draft} setDraft={setDraft} onApply={apply} onCancel={() => setPlan(null)} />
        ) : (
          <>
            <TotalCard data={data} month={month} />
            <section className="rounded-2xl border border-brand/30 bg-brand-soft/60 p-4">
              <h2 className="text-lg font-bold">Ti preparo io il budget</h2>
              <p className="mt-1 text-base text-muted">
                Guardo quanto spendi di solito, le spese fisse, il tuo metodo di risparmio e i tuoi obiettivi, e ti propongo una cifra per ogni categoria. Prima di
                applicarla puoi cambiare tutto.
              </p>
              <div className="mt-3 grid gap-2">
                {ai && (
                  <Button onClick={proposeWithAi} busy={busy}>
                    {!busy && <Sparkles className="size-5" aria-hidden="true" />}
                    Proposta con l’AI
                  </Button>
                )}
                <Button variant={ai ? 'secondary' : 'primary'} onClick={() => show(proposeBudgets(data))}>
                  <Wand2 className="size-5" aria-hidden="true" />
                  Proposta automatica
                </Button>
              </div>
              {!ai && <p className="mt-2 text-sm text-muted">Collega l’AI in Impostazioni per una proposta che tiene conto anche di quello che le hai raccontato.</p>}
            </section>
          </>
        )}

        {error && <ErrorMessage>{error}</ErrorMessage>}
        {done && <p className="rounded-xl bg-brand-soft p-3 text-base text-good-ink">✓ {done}</p>}

        {!plan && (
          <section>
            <h2 className="mb-1 px-1 text-lg font-bold">Per categoria</h2>
            <p className="mb-2 px-1 text-base text-muted">Scrivi quanto vuoi spendere al massimo. Lascia vuoto per non avere limiti.</p>
            <CategoryGroup data={data} month={month} group="necessita" title="Necessità" />
            <CategoryGroup data={data} month={month} group="desideri" title="Desideri" />
            {mb.categories > 0 && (
              <p className="px-1 text-base">
                Somma delle categorie: <strong className="tabular-nums">{r(mb.categories)}</strong> al mese
              </p>
            )}
          </section>
        )}
      </div>
    </Screen>
  )
}

/** tetto di spesa del mese, con quanto ne hai già usato */
function TotalCard({ data, month }: { data: Data; month: string }) {
  const mb = monthBudget(data, month)
  const manual = data.settings.monthlyBudget
  return (
    <section className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <h2 className="text-lg font-bold">Quanto spendere al massimo ogni mese</h2>
      {mb.total > 0 ? (
        <>
          <p className="mt-1 text-[2rem] leading-tight font-bold tabular-nums">{r(mb.total)}</p>
          <div className="mt-2">
            <Meter ratio={mb.ratio} label="Budget del mese usato" />
          </div>
          <p className="mt-2 text-base">
            Spesi <strong className="tabular-nums">{r(mb.spent)}</strong> ·{' '}
            {mb.left >= 0 ? (
              <>
                restano <strong className="tabular-nums">{r(mb.left)}</strong> per {mb.daysLeft} giorni
              </>
            ) : (
              <strong className="text-bad-ink">sforato di {r(-mb.left)}</strong>
            )}
          </p>
        </>
      ) : (
        <p className="mt-1 text-base text-muted">Nessun budget ancora: scrivi una cifra qui sotto o fatti fare una proposta.</p>
      )}
      <MoneyInput
        key={`totale-${manual ?? 'auto'}`}
        initial={manual ?? 0}
        label="Tetto mensile (facoltativo)"
        hint={mb.categories > 0 ? `Se lo lasci vuoto vale la somma delle categorie (${r(mb.categories)}).` : 'Comprende spese fisse e di tutti i giorni.'}
        onSave={(cents) => setSetting('monthlyBudget', cents || null)}
      />
    </section>
  )
}

function CategoryGroup({ data, month, group, title }: { data: Data; month: string; group: Category['group']; title: string }) {
  const avg = categoryAverages(data, 3)
  const current = monthTotals(data, month)
  const cats = data.categories.filter((c) => c.group === group && !c.archived)
  return (
    <div className="mb-4">
      <h3 className="px-1 pb-1.5 text-sm font-semibold tracking-wide text-muted uppercase">{title}</h3>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-white shadow-card">
        {cats.map((c) => {
          const budget = data.budgets.find((b) => b.categoryId === c.id)
          return (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              <span className="text-2xl" aria-hidden="true">
                {c.emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">{c.name}</span>
                <span className="block text-sm text-muted">
                  di solito {r(avg.get(c.id) ?? 0)} · questo mese {r(current.byCategory.get(c.id) ?? 0)}
                </span>
              </span>
              <BudgetInput key={`${c.id}-${budget?.monthly ?? 0}`} categoryId={c.id} initial={budget?.monthly ?? 0} label={c.name} />
            </li>
          )
        })}
      </ul>
    </div>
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
    <div className="relative w-32 shrink-0">
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        placeholder="—"
        aria-label={`Budget ${label}`}
        className="h-12 w-full rounded-xl border border-line bg-white pr-8 pl-3 text-right text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-base text-muted">€</span>
    </div>
  )
}

function MoneyInput({ initial, label, hint, onSave }: { initial: number; label: string; hint: string; onSave: (cents: number) => void }) {
  const [value, setValue] = useState(initial ? centsToInput(initial) : '')
  return (
    <label className="mt-4 block">
      <span className="mb-1.5 block text-base font-semibold">{label}</span>
      <span className="relative block">
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => onSave(parseAmount(value) ?? 0)}
          placeholder="Es. 1.200"
          className="h-12 w-full rounded-xl border border-line bg-white pr-10 pl-4 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
        />
        <span className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-muted">€</span>
      </span>
      <span className="mt-1.5 block text-sm text-muted">{hint}</span>
    </label>
  )
}

/** la proposta da controllare: ogni cifra si può cambiare prima di applicarla */
function PlanReview({
  data,
  plan,
  draft,
  setDraft,
  onApply,
  onCancel,
}: {
  data: Data
  plan: BudgetPlan
  draft: Record<string, string>
  setDraft: (d: Record<string, string>) => void
  onApply: () => void
  onCancel: () => void
}) {
  const total = plan.lines.reduce((s, l) => s + (parseAmount(draft[l.categoryId] ?? '') ?? 0), 0)
  const left = plan.income - total
  return (
    <section className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        {plan.source === 'ai' ? <Sparkles className="size-5 text-brand" aria-hidden="true" /> : <Wand2 className="size-5 text-brand" aria-hidden="true" />}
        {plan.source === 'ai' ? 'La proposta dell’AI' : 'La proposta automatica'}
      </h2>
      <p className="mt-1 text-base">{plan.note}</p>
      {plan.lines.length > 0 && (
        <ul className="mt-3 divide-y divide-line">
          {plan.lines.map((l) => {
            const c = data.categories.find((x) => x.id === l.categoryId)
            return (
              <li key={l.categoryId} className="flex items-center gap-3 py-3">
                <span className="text-2xl" aria-hidden="true">
                  {c?.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold">{c?.name}</span>
                  <span className="block text-sm text-muted">{l.reason}</span>
                </span>
                <span className="relative w-32 shrink-0">
                  <input
                    inputMode="decimal"
                    value={draft[l.categoryId] ?? ''}
                    onChange={(e) => setDraft({ ...draft, [l.categoryId]: e.target.value })}
                    aria-label={`Budget proposto per ${c?.name}`}
                    className="h-12 w-full rounded-xl border border-line bg-white pr-8 pl-3 text-right text-base outline-none focus:border-brand"
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-base text-muted">€</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-3 rounded-xl bg-fill p-3 text-base">
        <p>
          Totale: <strong className="tabular-nums">{r(total)}</strong> al mese
        </p>
        {plan.income > 0 && (
          <p className={left >= plan.target ? 'text-good-ink' : 'text-warn-ink'}>
            {left >= 0 ? `Ti restano ${r(left)} da mettere da parte` : `Spenderesti ${r(-left)} più di quanto guadagni`}
            {left >= 0 && left < plan.target ? ` (l’obiettivo era ${r(plan.target)})` : ''}
          </p>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Annulla
        </Button>
        <Button onClick={onApply} disabled={!plan.lines.length}>
          Applica
        </Button>
      </div>
    </section>
  )
}

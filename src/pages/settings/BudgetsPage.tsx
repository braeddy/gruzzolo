import { useState, type FormEvent } from 'react'
import { ChevronDown, Sparkles, Wand2 } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, ButtonLink, ErrorMessage, Meter, Segmented, Toggle } from '../../components/ui'
import { proposeBudgetsWithAi } from '../../lib/assistant'
import { plannedIncome, proposeBudgets, type BudgetPlan, type PlanRule } from '../../lib/budgetPlan'
import { db, setSetting, type BudgetMode, type Category } from '../../lib/db'
import { monthOf, today } from '../../lib/dates'
import { budgetMode, categoryAverages, monthBudget, monthSpending, monthTotals, spendingLimit, type Data } from '../../lib/finance'
import { centsToInput, eur, parseAmount, pct } from '../../lib/money'
import { saveMonthlyBudget } from '../../lib/ops'
import { useData } from '../../lib/useData'

const r = (c: number) => eur(c, { round: true })

// Un solo budget del mese, generale: è quello che conta (barra in Home, segnali, AI).
// I budget per categoria sono facoltativi e valgono solo per le loro voci.

export function BudgetsPage() {
  const data = useData()
  const [plan, setPlan] = useState<BudgetPlan | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [withDetail, setWithDetail] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [openCategories, setOpenCategories] = useState<boolean | null>(null)
  if (!data) return <Splash />
  const month = monthOf(today())
  const ai = data.settings.ai
  const envelopes = data.settings.method === 'buste'
  const showCategories = openCategories ?? (envelopes || data.budgets.length > 0)
  const mode = budgetMode(data)

  function show(p: BudgetPlan) {
    setPlan(p)
    setDraft(Object.fromEntries(p.lines.map((l) => [l.categoryId, centsToInput(l.amount)])))
    // con il metodo delle buste il dettaglio per categoria serve (sono le buste)
    setWithDetail(envelopes)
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
    const lines = plan.lines.map((l) => ({ id: l.categoryId, cents: parseAmount(draft[l.categoryId] ?? '') ?? 0 }))
    const total = lines.reduce((s, l) => s + l.cents, 0) + plan.margin
    await db.transaction('rw', db.budgets, db.settings, async () => {
      await setSetting('monthlyBudget', total || null)
      if (total) await setSetting('budgetMode', 'scelto')
      if (withDetail)
        for (const l of lines) {
          if (l.cents > 0) await db.budgets.put({ categoryId: l.id, monthly: l.cents })
          else await db.budgets.delete(l.id)
        }
    })
    setPlan(null)
    setDone(`Budget del mese: ${r(total)}. Lo vedi nel riquadro del mese.`)
  }

  return (
    <Screen title="Budget del mese" back="/">
      <div className="space-y-5">
        {plan ? (
          <PlanReview
            data={data}
            plan={plan}
            draft={draft}
            setDraft={setDraft}
            withDetail={withDetail}
            setWithDetail={setWithDetail}
            onApply={apply}
            onCancel={() => setPlan(null)}
          />
        ) : (
          <>
            <BudgetChoice mode={mode} />
            {mode === 'nessuno' ? (
              <p className="px-1 text-base text-muted">Nel riquadro del mese vedi quanto hai speso, confrontato con il mese prima.</p>
            ) : (
              <>
                <GeneralBudget data={data} month={month} mode={mode} />
                <section className="rounded-2xl bg-card p-4">
                  <h2 className="text-lg font-bold">Non sai quanto mettere?</h2>
                  <p className="mt-1 text-base text-muted">Parto da quanto guadagni: prima il risparmio, poi il resto. Puoi cambiare la proposta prima di applicarla.</p>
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
                </section>
              </>
            )}
          </>
        )}

        {error && <ErrorMessage>{error}</ErrorMessage>}
        {done && <p className="rounded-xl bg-brand-soft p-3 text-base text-good-ink">✓ {done}</p>}

        {!plan && (
          <CategoryBudgets
            data={data}
            month={month}
            open={showCategories}
            onToggle={() => setOpenCategories(!showCategories)}
            envelopes={envelopes}
          />
        )}
      </div>
    </Screen>
  )
}

/** che budget usare: nessuno (si guardano solo le spese), quello consigliato dalle entrate o una cifra scritta a mano */
function BudgetChoice({ mode }: { mode: BudgetMode }) {
  return (
    <Segmented<BudgetMode>
      label="Budget del mese"
      value={mode}
      onChange={(v) => setSetting('budgetMode', v)}
      options={[
        { value: 'nessuno', label: 'Nessuno' },
        { value: 'consigliato', label: 'Consigliato' },
        { value: 'scelto', label: 'Lo scrivo io' },
      ]}
    />
  )
}

/** il budget generale: una sola cifra per tutte le spese del mese */
function GeneralBudget({ data, month, mode }: { data: Data; month: string; mode: BudgetMode }) {
  const mb = monthBudget(data, month)
  const manual = data.settings.monthlyBudget
  const income = plannedIncome(data).amount
  const left = income - (manual ?? 0)
  const limit = spendingLimit(data)
  const { free, flow } = monthSpending(data, month)
  // la barra si legge sul budget in uso, scritto o consigliato
  const total = limit?.amount ?? 0
  const ratio = total > 0 ? flow.expense / total : 0
  return (
    <section className="rounded-2xl bg-card p-4">
      <h2 className="text-lg font-bold">Quanto vuoi spendere al massimo in un mese</h2>
      {mode === 'scelto' ? (
        <BigMoneyInput key={`generale-${manual ?? 'vuoto'}`} initial={manual ?? 0} onSave={saveMonthlyBudget} />
      ) : limit ? (
        <p className="mt-3 text-[2rem] leading-tight font-extrabold tracking-tight tabular-nums">{r(limit.amount)}</p>
      ) : null}
      {mode === 'consigliato' && (
        <p className="mt-2 text-sm text-muted">
          {limit?.chosen
            ? `È la somma delle tue buste.`
            : limit
              ? `Le entrate (${r(income)}) meno ${r(income - limit.amount)} da mettere da parte.`
              : 'Scrivi quanto guadagni nel profilo: il budget consigliato nasce dalle entrate.'}
        </p>
      )}
      {mode === 'scelto' && (manual ?? 0) > 0 && income > 0 && (
        // la cifra va sempre letta insieme alle entrate: è lì che si vede se è sostenibile
        <p className={`mt-2 text-sm ${left <= 0 ? 'text-bad-ink' : left < income * 0.1 ? 'text-warn-ink' : 'text-muted'}`}>
          {left > 0
            ? `Con entrate di ${r(income)} ti restano ${r(left)} al mese da mettere da parte, il ${pct(left / income)}${left < income * 0.2 ? ' (il riferimento è almeno il 20%)' : ''}.`
            : `⚠ È più di quanto entra in un mese (${r(income)}): così non resta niente da parte.`}
        </p>
      )}
      {total > 0 && (
        <div className="mt-4">
          <Meter ratio={ratio} label="Budget del mese usato" />
          <p className="mt-2 text-base">
            Spesi <strong className="tabular-nums">{r(flow.expense)}</strong> su {r(total)}
            {flow.fixedToCome > 0 ? `, più ${r(flow.fixedToCome)} di spese fisse da pagare` : ''} ·{' '}
            {free >= 0 ? (
              <>
                restano <strong className="tabular-nums">{r(free)}</strong> per {mb.daysLeft} giorni
              </>
            ) : (
              <strong className="text-bad-ink">⚠ oltre di {r(-free)}</strong>
            )}
          </p>
        </div>
      )}
    </section>
  )
}

/** campo grande per il budget: si salva quando esci dal campo (o con Invio) */
function BigMoneyInput({ initial, onSave }: { initial: number; onSave: (cents: number) => void }) {
  const [value, setValue] = useState(initial ? centsToInput(initial) : '')
  // si salva solo se la cifra è cambiata: toccare il campo e uscire non deve cambiare niente (con 0 il budget si toglie)
  const commit = () => {
    const cents = parseAmount(value) ?? 0
    if (cents !== initial) onSave(cents)
  }
  function save(e?: FormEvent) {
    e?.preventDefault()
    commit()
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  return (
    <form onSubmit={save} className="relative mt-3">
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        placeholder="Es. 1.200"
        aria-label="Budget del mese in euro"
        className="h-16 w-full rounded-2xl bg-fill pr-12 pl-4 text-[2rem] font-extrabold tabular-nums outline-none focus:ring-2 focus:ring-brand/30"
      />
      <span className="pointer-events-none absolute inset-y-0 right-5 grid place-items-center text-2xl text-muted">€</span>
    </form>
  )
}

/** budget per singole categorie: facoltativi (con il metodo delle buste sono le buste) */
function CategoryBudgets({ data, month, open, onToggle, envelopes }: { data: Data; month: string; open: boolean; onToggle: () => void; envelopes: boolean }) {
  const mb = monthBudget(data, month)
  return (
    <section>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-2xl bg-card p-4 text-left hover:bg-fill/40"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold">Budget per categoria {data.budgets.length > 0 ? `(${data.budgets.length})` : ''}</span>
          <span className="block text-base text-muted">
            {envelopes ? 'Con il metodo delle buste sono le tue buste.' : 'Facoltativi: un limite per singole voci.'}
          </span>
        </span>
        <ChevronDown className={`size-6 shrink-0 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="mt-3">
          <CategoryGroup data={data} month={month} group="necessita" title="Necessità" />
          <CategoryGroup data={data} month={month} group="desideri" title="Desideri" />
          {mb.categories > 0 && (
            <p className="px-1 text-base">
              Somma delle categorie: <strong className="tabular-nums">{r(mb.categories)}</strong>
              {mb.manual && mb.categories > mb.total && (
                <span className="block text-warn-ink">Supera il budget del mese ({r(mb.total)}): abbassa qualche categoria o alza il budget.</span>
              )}
            </p>
          )}
          {data.budgets.length > 0 && (
            <Button
              variant="danger"
              size="sm"
              className="mt-3 w-full"
              onClick={async () => {
                if (confirm('Togliere tutti i budget per categoria? Resta solo il budget del mese.')) await db.budgets.clear()
              }}
            >
              Togli tutti i budget per categoria
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

function CategoryGroup({ data, month, group, title }: { data: Data; month: string; group: Category['group']; title: string }) {
  const avg = categoryAverages(data, 3)
  const current = monthTotals(data, month)
  const cats = data.categories.filter((c) => c.group === group && !c.archived)
  return (
    <div className="mb-4">
      <h3 className="px-1 pb-1.5 text-[0.9375rem] font-semibold text-muted">{title}</h3>
      <ul className="divide-y divide-line rounded-2xl bg-card">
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
        className="h-12 w-full rounded-xl border border-line bg-card pr-8 pl-3 text-right text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-base text-muted">€</span>
    </div>
  )
}

/** i controlli su cui si regge la proposta: entrate, risparmio, limiti 50/30/20, fondo emergenza */
function RulesList({ rules }: { rules: PlanRule[] }) {
  if (!rules.length) return null
  const mark: Record<PlanRule['tone'], string> = { good: '✓', warn: '⚠', bad: '⚠', info: '•' }
  const color: Record<PlanRule['tone'], string> = { good: 'text-good-ink', warn: 'text-warn-ink', bad: 'text-bad-ink', info: 'text-muted' }
  return (
    <div className="mt-4 rounded-xl bg-fill p-3">
      <h3 className="text-base font-semibold">Su cosa mi sono basato</h3>
      <ul className="mt-1.5 space-y-2">
        {rules.map((x) => (
          <li key={x.id} className="flex gap-2 text-sm">
            <span className={`shrink-0 ${color[x.tone]}`} aria-hidden="true">
              {mark[x.tone]}
            </span>
            <span>
              <strong className="font-semibold">{x.label}.</strong> {x.detail}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** la proposta da controllare: in grande il budget del mese, sotto come è stato calcolato */
function PlanReview({
  data,
  plan,
  draft,
  setDraft,
  withDetail,
  setWithDetail,
  onApply,
  onCancel,
}: {
  data: Data
  plan: BudgetPlan
  draft: Record<string, string>
  setDraft: (d: Record<string, string>) => void
  withDetail: boolean
  setWithDetail: (v: boolean) => void
  onApply: () => void
  onCancel: () => void
}) {
  const total = plan.lines.reduce((s, l) => s + (parseAmount(draft[l.categoryId] ?? '') ?? 0), 0) + plan.margin
  const left = plan.income - total
  if (plan.needsIncome)
    return (
      <section className="rounded-2xl bg-card p-4">
        <h2 className="text-lg font-bold">Prima mi serve sapere quanto guadagni</h2>
        <p className="mt-2 text-base">{plan.note}</p>
        <div className="mt-4 grid gap-2">
          <ButtonLink to="/impostazioni/profilo">Scrivi le tue entrate</ButtonLink>
          <Button variant="secondary" onClick={onCancel}>
            Chiudi
          </Button>
        </div>
      </section>
    )
  return (
    <section className="rounded-2xl bg-card p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        {plan.source === 'ai' ? <Sparkles className="size-5 text-brand-ink" aria-hidden="true" /> : <Wand2 className="size-5 text-brand-ink" aria-hidden="true" />}
        {plan.source === 'ai' ? 'La proposta dell’AI' : 'La proposta automatica'}
      </h2>
      <p className="mt-2 text-base text-muted">Entrate {r(plan.income)} al mese → budget del mese</p>
      <p className="text-[2.5rem] leading-tight font-bold tabular-nums">{r(total)}</p>
      {plan.income > 0 && (
        <p className={`text-base ${left >= plan.target * 0.95 ? 'text-good-ink' : 'text-warn-ink'}`}>
          {left >= 0
            ? `Ti restano ${r(left)} da mettere da parte, il ${pct(left / plan.income)} di quello che guadagni`
            : `Spenderesti ${r(-left)} più di quanto guadagni`}
          {left >= 0 && left < plan.target * 0.95 ? ` (l’obiettivo era ${r(plan.target)})` : ''}
        </p>
      )}
      <p className="mt-2 text-base">{plan.note}</p>
      <RulesList rules={plan.rules} />

      {plan.lines.length > 0 && (
        <>
          <h3 className="mt-4 text-base font-semibold">Come l’ho calcolato (puoi cambiare le cifre)</h3>
          <ul className="mt-1 divide-y divide-line">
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
                      aria-label={`Cifra per ${c?.name}`}
                      className="h-12 w-full rounded-xl border border-line bg-card pr-8 pl-3 text-right text-base outline-none focus:border-brand"
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-base text-muted">€</span>
                  </span>
                </li>
              )
            })}
            {plan.margin > 0 && (
              <li className="flex items-center gap-3 py-3">
                <span className="text-2xl" aria-hidden="true">
                  🪙
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold">Liberi</span>
                  <span className="block text-sm text-muted">Per imprevisti e sfizi: le spese di sempre non li usano.</span>
                </span>
                <span className="w-32 shrink-0 pr-3 text-right text-base tabular-nums">{r(plan.margin)}</span>
              </li>
            )}
          </ul>
          <div className="mt-3 rounded-xl bg-fill p-3">
            <Toggle
              checked={withDetail}
              onChange={setWithDetail}
              label="Salva anche un limite per ogni categoria"
              hint="Facoltativo. Se lo lasci spento, conta solo il budget del mese."
            />
          </div>
        </>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Annulla
        </Button>
        <Button onClick={onApply} disabled={!total}>
          Applica
        </Button>
      </div>
    </section>
  )
}

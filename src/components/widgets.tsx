import { useState } from 'react'
import { Link } from 'react-router'
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Gauge,
  Info,
  CalendarCheck,
  Compass,
  Scissors,
  Landmark,
  ListChecks,
  PiggyBank,
  ReceiptText,
  Scale,
  TrendingUp,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { Change, Meter, TextLink, Widget } from './ui'
import { TxRow } from './TxRow'
import { AllocationBar, series } from './charts'
import { ProgressRing } from './ProgressRing'
import { BalanceText } from './groupParts'
import { SplitRows } from './MethodCharts'
import {
  friendsBalance,
  budgetStatus,
  debtTotals,
  goalStatus,
  monthBudget,
  monthSaved,
  monthTotals,
  occurrences,
  pots,
  portfolio,
  totals,
  typical,
  type Data,
} from '../lib/finance'
import { debtKinds } from '../lib/labels'
import { insights, type Insight, type Tone } from '../lib/insights'
import { formatPrice, typeLabels, useQuotes, type Quote } from '../lib/markets'
import { moneyPlan, savingOpportunities } from '../lib/advisor'
import { useGroupList } from '../lib/groups'
import { lastClosedMonth, monthReview } from '../pages/MonthReviewPage'
import { addDays, atMonth, dayLabel, monthLabel, monthOf, today } from '../lib/dates'
import { eur, pct } from '../lib/money'

const r = (c: number) => eur(c, { round: true })

// ---------- riquadro principale: patrimonio e budget del mese ----------

// sul verde scuro il rosso normale non si legge: si usa un rosso chiaro (contrasto 5:1)
const overInk = 'text-[#ffb4ab]'

/** barra del budget del mese: verde finché sei nel limite, piena e rossa quando lo superi */
function BudgetBar({ data }: { data: Data }) {
  const mb = monthBudget(data, monthOf(today()))
  if (mb.total <= 0)
    return (
      <Link to="/impostazioni/budget" className="mt-5 flex min-h-12 items-center justify-between gap-2 rounded-xl bg-white/12 px-4 py-2 text-base font-semibold hover:bg-white/20">
        Imposta il budget del mese
        <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
      </Link>
    )
  const over = mb.spent > mb.total
  const ratio = over ? 1 : Math.min(1, mb.spent / mb.total)
  return (
    <Link to="/impostazioni/budget" className="mt-5 block rounded-xl hover:bg-white/5" aria-label={`Budget del mese: usati ${r(mb.spent)} su ${r(mb.total)}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-base">
        <span className="font-semibold text-white/85">Budget del mese</span>
        <span className="font-semibold tabular-nums">
          {over ? <span className={overInk}>⚠ oltre di {r(mb.spent - mb.total)}</span> : <>restano {r(mb.left)}</>}
        </span>
      </div>
      <div
        role="meter"
        aria-label="Budget del mese usato"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((mb.spent / mb.total) * 100)}
        className="h-3 overflow-hidden rounded-full bg-white/20"
      >
        <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(2, ratio * 100)}%`, background: over ? '#ff6b6b' : 'var(--color-brand-light)' }} />
      </div>
      <p className="mt-1.5 text-base tabular-nums">
        <strong className={over ? overInk : 'text-white'}>{r(mb.spent)}</strong>
        <span className="text-white"> / {r(mb.total)}</span>
        {!over && mb.daysLeft > 0 && <span className="text-white/75"> · circa {r(mb.left / mb.daysLeft)} al giorno</span>}
      </p>
    </Link>
  )
}

/** in grande tutto quello che hai, sotto il budget del mese (usato e rimanente) */
export function SummaryWidget({ data }: { data: Data }) {
  const [open, setOpen] = useState(false)
  const tot = totals(data)
  const parts: [string, number][] = [
    ['Conti e contanti', tot.liquid],
    ['Risparmi e salvadanai', tot.savings],
    ['Investimenti', tot.investments],
  ]
  if (tot.friends) parts.push([tot.friends > 0 ? 'Ti devono gli amici' : 'Devi agli amici', tot.friends])
  if (tot.debt) parts.push(['Debiti da restituire', -tot.debt])
  return (
    <section className="mb-4 break-inside-avoid rounded-2xl bg-gradient-to-br from-brand-deep to-brand-night p-5 text-white shadow-card">
      <p className="flex items-center gap-2 text-base font-semibold text-white/85">
        <Landmark className="size-5" aria-hidden="true" />
        Patrimonio
      </p>
      <p className="mt-1 text-[2.75rem] leading-none font-bold tracking-tight tabular-nums">{r(tot.netWorth)}</p>
      <BudgetBar data={data} />
      <Link
        to="/posso"
        className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-3 py-2 text-center text-base font-bold text-brand-deep hover:bg-white/90"
      >
        <Scale className="size-5" aria-hidden="true" />
        Posso permettermi una spesa?
      </Link>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-3 flex min-h-11 items-center gap-1 text-base font-semibold text-white/90">
        Di cosa è fatto il patrimonio
        <ChevronDown className={`size-4 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <dl className="mt-1 space-y-1 text-base">
          {parts.map(([label, v]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-white/80">{label}</dt>
              <dd className="font-semibold tabular-nums">{v < 0 ? `−${r(-v)}` : r(v)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

// ---------- segnali ----------

const toneLook: Record<Tone, { icon: typeof Info; className: string; label: string }> = {
  bad: { icon: CircleAlert, className: 'text-bad bg-bad-soft', label: 'Problema' },
  warn: { icon: TriangleAlert, className: 'text-warn-ink bg-warn-soft', label: 'Attenzione' },
  info: { icon: Info, className: 'text-sky bg-info-soft', label: 'Da sapere' },
  good: { icon: CircleCheck, className: 'text-good-ink bg-brand-soft', label: 'Bene' },
}

export function InsightRow({ insight: x }: { insight: Insight }) {
  const look = toneLook[x.tone]
  const Icon = look.icon
  const body = (
    <>
      <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${look.className}`}>
        <Icon className="size-[18px]" aria-label={look.label} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{x.title}</span>
        <span className="block text-base text-muted">{x.text}</span>
      </span>
      {x.to && <ChevronRight className="mt-1.5 size-5 shrink-0 text-muted" aria-hidden="true" />}
    </>
  )
  return x.to ? (
    <Link to={x.to} className="-mx-2 flex gap-3 rounded-xl px-2 py-2 hover:bg-fill/60 active:bg-fill">
      {body}
    </Link>
  ) : (
    <div className="flex gap-3 py-2">{body}</div>
  )
}

export function InsightsWidget({ data, limit = 2 }: { data: Data; limit?: number }) {
  const list = insights(data)
  return (
    <Widget title="Segnali sui tuoi soldi" icon={ListChecks} action={list.length > limit ? <TextLink to="/consulente">Vedi tutti ({list.length})</TextLink> : undefined}>
      {list.length ? (
        <div className="divide-y divide-line">
          {list.slice(0, limit).map((x) => (
            <InsightRow key={x.id} insight={x} />
          ))}
        </div>
      ) : (
        <p className="text-base text-muted">Nessun segnale per ora. Registra qualche settimana di movimenti e qui vedrai cosa va bene e cosa sistemare.</p>
      )}
    </Widget>
  )
}

// ---------- questo mese ----------

export function MonthWidget({ data }: { data: Data }) {
  const month = monthOf(today())
  const m = monthTotals(data, month)
  const typ = typical(data)
  const saved = m.income - m.expense
  return (
    <Widget title="Questo mese" icon={Gauge} action={<TextLink to="/movimenti">Dettagli</TextLink>}>
      <div className="grid grid-cols-3 gap-2">
        {[
          ['Entrate', m.income],
          ['Uscite', m.expense],
          ['Messi via', saved],
        ].map(([label, v]) => (
          <div key={label as string} className="rounded-xl bg-fill px-3 py-2">
            <p className="text-sm font-semibold text-muted">{label}</p>
            <p className={`truncate text-lg font-bold tabular-nums ${label === 'Messi via' && (v as number) < 0 ? 'text-bad-ink' : ''}`}>{r(v as number)}</p>
          </div>
        ))}
      </div>
      {typ.expense > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between gap-2 text-base">
            <span className="text-muted">Speso rispetto al solito</span>
            <span className="font-semibold tabular-nums">
              {r(m.expense)} / {r(typ.expense)}
            </span>
          </div>
          <Meter ratio={m.expense / typ.expense} label="Spese rispetto a un mese tipico" />
        </div>
      )}
    </Widget>
  )
}

// ---------- metodo di risparmio ----------

export function MethodWidget({ data }: { data: Data }) {
  const month = monthOf(today())
  const method = data.settings.method
  const charts = <TextLink to="/impostazioni/metodo">Grafici</TextLink>
  if (method === '50-30-20')
    return (
      <Widget title="50 / 30 / 20 di questo mese" icon={PiggyBank} action={charts}>
        <SplitRows data={data} />
      </Widget>
    )
  if (method === 'paga-prima-te') {
    const ms = monthSaved(data, month)
    const income = ms.income || typical(data).income
    const target = Math.round((income * data.settings.payFirstPct) / 100)
    return (
      <Widget title="Paga prima te stesso" icon={PiggyBank} action={charts}>
        <p className="text-base">
          Messi da parte questo mese: <strong className="tabular-nums">{r(ms.saved)}</strong>
          {target > 0 && <span className="text-muted"> su {r(target)} ({data.settings.payFirstPct}% delle entrate)</span>}
        </p>
        {target > 0 && (
          <div className="mt-2">
            <Meter ratio={ms.saved / target} label="Risparmio del mese rispetto all'obiettivo" />
          </div>
        )}
      </Widget>
    )
  }
  const budgets = budgetStatus(data, month)
  const mb = monthBudget(data, month)
  const title = method === 'buste' ? 'Le tue buste' : 'Budget del mese'
  if (!budgets.length && !mb.total)
    return (
      <Widget title={title} icon={PiggyBank}>
        <Link to="/impostazioni/budget" className="block rounded-xl border border-dashed border-line p-3 text-base text-muted hover:bg-fill">
          Decidi quanto spendere al massimo ogni mese (anche con l’aiuto dell’AI) e qui vedrai quanto ti resta →
        </Link>
      </Widget>
    )
  return (
    <Widget title={title} icon={PiggyBank} action={method === 'buste' ? charts : <TextLink to="/impostazioni/budget">Modifica</TextLink>}>
      {mb.total > 0 && (
        <div className="mb-3">
          <div className="mb-1 flex justify-between gap-2 text-base">
            <span className="font-semibold">In tutto</span>
            <span className="tabular-nums">
              {r(mb.spent)} <span className="text-muted">/ {r(mb.total)}</span>
            </span>
          </div>
          <Meter ratio={mb.ratio} label="Budget del mese" />
        </div>
      )}
      <div className="space-y-3">
        {budgets.slice(0, 5).map((b) => (
          <div key={b.budget.categoryId}>
            <div className="mb-1 flex justify-between gap-2 text-base">
              <span className="truncate font-semibold">
                {b.category!.emoji} {b.category!.name}
              </span>
              <span className="shrink-0 tabular-nums">
                {b.left >= 0 ? (
                  <>
                    restano <strong>{r(b.left)}</strong>
                  </>
                ) : (
                  <span className="font-semibold text-bad-ink">sforato di {r(-b.left)}</span>
                )}
              </span>
            </div>
            <Meter ratio={b.ratio} label={b.category!.name} />
          </div>
        ))}
      </div>
    </Widget>
  )
}

// ---------- salvadanai ----------

/** elenco dei salvadanai con anello di avanzamento (il fondo emergenza per primo) */
export function PotRows({ data }: { data: Data }) {
  const list = [...pots(data)].sort((a, b) => Number(!!b.isEmergency) - Number(!!a.isEmergency))
  if (!list.length)
    return <p className="text-base text-muted">Vacanza, auto, fondo emergenza: crea un salvadanaio per ogni obiettivo e segui quanto manca.</p>
  return (
        <div className="space-y-1">
          {list.map((p) => {
            const g = goalStatus(data, p)
            return (
              <Link key={p.id} to={`/conti/${p.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-fill/60 active:bg-fill">
                <ProgressRing progress={g.progress} size={48}>
                  <span aria-hidden="true">{p.emoji}</span>
                </ProgressRing>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">{p.name}</span>
                  <span className="block truncate text-sm text-muted">
                    {g.target ? `${r(g.balance)} di ${r(g.target)}` : r(g.balance)}
                    {g.target > 0 && g.monthsLeft !== null && !g.onTrack ? ' · in ritardo' : ''}
                  </span>
                </span>
                {g.target > 0 && <span className="text-base font-bold tabular-nums">{Math.round(g.progress * 100)}%</span>}
              </Link>
            )
          })}
        </div>
  )
}

export function PotsWidget({ data }: { data: Data }) {
  return (
    <Widget title="Salvadanai" icon={PiggyBank} action={<TextLink to="/conti/nuovo?tipo=salvadanaio">+ Nuovo</TextLink>}>
      <PotRows data={data} />
    </Widget>
  )
}

// ---------- gruppi ----------

/** i tuoi saldi nei gruppi di spese condivise (sparisce se non sei in nessun gruppo) */
export function GroupsWidget() {
  const list = useGroupList()
  if (!list?.length) return null
  return (
    <Widget title="Gruppi" icon={Users} action={<TextLink to="/gruppi">Apri</TextLink>}>
      <div className="divide-y divide-line">
        {list.slice(0, 4).map((v) => (
          <Link key={v.group.id} to={`/gruppi/${v.group.id}`} className="flex items-center gap-3 py-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
              {v.state.info.emoji}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold">{v.state.info.name}</span>
              {v.unread > 0 && <span className="block text-sm font-semibold text-brand">{v.unread} novità</span>}
            </span>
            <BalanceText balance={v.state.myBalance} />
          </Link>
        ))}
      </div>
    </Widget>
  )
}

// ---------- scadenze ----------

export function UpcomingWidget({ data }: { data: Data }) {
  const t = today()
  const list = occurrences(data, addDays(t, 1), addDays(t, 21))
  return (
    <Widget title="In arrivo" icon={CalendarClock} action={<TextLink to="/impostazioni/ricorrenti">Tutte</TextLink>}>
      {list.length ? (
        <div className="divide-y divide-line">
          {list.slice(0, 5).map((o) => {
            const x = o.recurring
            const cat = data.categories.find((c) => c.id === x.categoryId)
            const plus = x.kind === 'entrata'
            return (
              <div key={`${x.id}-${o.date}`} className="flex items-center gap-3 py-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-fill text-lg" aria-hidden="true">
                  {x.kind === 'investimento' ? '📈' : x.kind === 'trasferimento' ? '🐷' : (cat?.emoji ?? '🔹')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">{x.note || cat?.name}</span>
                  <span className="block text-sm text-muted">{dayLabel(o.date)}</span>
                </span>
                <span className={`font-semibold tabular-nums ${plus ? 'text-good-ink' : ''}`}>
                  {plus ? '+' : '−'}
                  {eur(x.amount)}
                </span>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="text-sm text-muted">Nessuna scadenza nelle prossime 3 settimane. Aggiungi stipendio, affitto e abbonamenti tra i ricorrenti.</p>
      )}
    </Widget>
  )
}

// ---------- patrimonio ----------

/** il totale di quello che hai, diviso per tipo (usato in Home e in Patrimonio) */
export function NetWorthBreakdown({ data }: { data: Data }) {
  const tot = totals(data)
  const friends = friendsBalance(data)
  const parts = [
    { key: 'liquidi', label: 'Conti e contanti', value: Math.max(0, tot.liquid), color: series[0] },
    { key: 'risparmi', label: 'Risparmi', value: Math.max(0, tot.savings), color: series[2] },
    { key: 'investimenti', label: 'Investimenti', value: Math.max(0, tot.investments), color: series[1] },
  ].filter((x) => x.value > 0)
  return (
    <>
      <p className="text-[2.5rem] leading-none font-bold tracking-tight tabular-nums">{r(tot.netWorth)}</p>
      {parts.length > 0 && (
        <div className="mt-4">
          <AllocationBar slices={parts} />
        </div>
      )}
      {tot.debt > 0 && (
        <p className="mt-3 text-base">
          Già tolti i <strong className="tabular-nums text-bad-ink">{r(tot.debt)}</strong> che devi restituire (
          <Link to="/debiti" className="font-semibold text-brand">
            Debiti
          </Link>
          )
        </p>
      )}
      {friends.net !== 0 && (
        <p className="mt-3 text-base text-muted">
          Compresi {friends.net > 0 ? `i ${r(friends.net)} che ti devono gli amici` : `i ${r(-friends.net)} che devi agli amici`} (
          <Link to="/gruppi" className="font-semibold text-brand">
            Gruppi
          </Link>
          )
        </p>
      )}
    </>
  )
}

/** la cosa più utile da fare adesso, secondo il piano: funziona anche senza AI */
export function NextMoveWidget({ data, roadmap = false }: { data: Data; roadmap?: boolean }) {
  const [open, setOpen] = useState(false)
  const plan = moneyPlan(data)
  const next = plan.next
  if (!next) return null
  const later = plan.steps.filter((s) => !s.done && s !== next)
  return (
    <Widget title="La tua prossima mossa" icon={Compass}>
      <p className="text-lg font-bold">{next.title}</p>
      <p className="mt-1 text-base text-muted">{next.why}</p>
      {next.monthly > 0 && next.until && next.gap > 0 && (
        <p className="mt-2 text-base">
          Con <strong className="tabular-nums">{r(next.monthly)} al mese</strong> finisci {atMonth(next.until)}.
        </p>
      )}
      {plan.idle > 0 && next.kind !== 'perdita' && next.kind !== 'entrate' && (
        <p className="mt-2 rounded-xl bg-brand-soft p-3 text-base">
          Sul conto hai <strong className="tabular-nums">{r(plan.idle)}</strong> oltre un mese e mezzo di spese: puoi usarli subito per questo.
        </p>
      )}
      {next.to && (
        <Link to={next.to} className="mt-2 flex min-h-11 items-center gap-1 text-base font-semibold text-brand">
          Vai
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      )}
      {roadmap && later.length > 0 && (
        <>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-11 items-center gap-1 text-base font-semibold">
            E dopo?
            <ChevronDown className={`size-4 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {open && (
            <ol className="mt-1 list-decimal space-y-2 pl-5 text-base">
              {later.map((s) => (
                <li key={s.id}>
                  <span className="font-semibold">{s.title}</span>
                  {s.until && s.kind !== 'investi' ? <span className="text-muted"> · fino {atMonth(s.until)}</span> : null}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </Widget>
  )
}

/** dove conviene guardare, dalla voce che vale di più: calcoli fissi, senza AI */
export function SavingTipsWidget({ data }: { data: Data }) {
  const list = savingOpportunities(data).slice(0, 4)
  if (!list.length) return null
  return (
    <Widget title="Dove puoi risparmiare" icon={Scissors}>
      <div className="divide-y divide-line">
        {list.map((o) => (
          <div key={o.id} className="flex gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold">{o.title}</p>
              <p className="text-sm text-muted">{o.detail}</p>
            </div>
            <p className="shrink-0 text-right text-base font-bold tabular-nums">
              {r(o.monthly)}
              <span className="block text-sm font-normal text-muted">al mese</span>
            </p>
          </div>
        ))}
      </div>
    </Widget>
  )
}

/** Home: nei primi giorni del mese, com'è andato quello appena finito */
export function MonthClosedWidget({ data }: { data: Data }) {
  const day = Number(today().slice(8))
  const month = lastClosedMonth()
  const m = monthReview(data, month)
  // si fa vedere solo quando serve: primi 12 giorni del mese e solo se il mese scorso ha movimenti
  if (day > 12 || m.empty) return null
  return (
    <Link to={`/mese/${month}`} className="mb-4 block break-inside-avoid rounded-2xl border border-brand/30 bg-brand-soft p-4 hover:bg-brand-soft/70">
      <p className="flex items-center gap-2 text-lg font-bold">
        <CalendarCheck className="size-5 text-brand" aria-hidden="true" />
        Com’è andato {monthLabel(month)}
      </p>
      <p className="mt-1 text-base">
        {m.saved >= 0 ? (
          <>
            Ti sono rimasti <strong className="tabular-nums">{r(m.saved)}</strong>
            {m.income > 0 ? ` (${pct(m.rate)} delle entrate)` : ''}.
          </>
        ) : (
          <>
            Hai speso <strong className="tabular-nums text-bad-ink">{r(-m.saved)}</strong> più di quanto è entrato.
          </>
        )}{' '}
        {m.diff > 0 ? `Hai speso ${r(m.diff)} in più del mese prima.` : m.diff < 0 ? `Hai speso ${r(-m.diff)} in meno del mese prima.` : ''}
      </p>
      <p className="mt-2 text-base font-semibold text-brand">Apri la chiusura del mese →</p>
    </Link>
  )
}

/** Home: i debiti aperti, con il più caro in evidenza */
export function DebtsWidget({ data }: { data: Data }) {
  const t = debtTotals(data)
  if (!t.count) return null
  return (
    <Widget title="Debiti e rate" icon={Landmark} action={<TextLink to="/debiti">Vedi tutti</TextLink>}>
      <p className="text-2xl font-bold tabular-nums">{r(t.balance)}</p>
      <p className="text-base text-muted">
        da restituire · {r(t.monthly)} al mese
        {t.interest > 0 ? ` (${r(t.interest)} di interessi)` : ''}
      </p>
      <div className="mt-3 divide-y divide-line">
        {t.open.slice(0, 3).map(({ debt, status }) => (
          <Link key={debt.id} to={`/debiti/${debt.id}`} className="flex items-center gap-3 py-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
              {debtKinds[debt.kind].emoji}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold">{debt.name}</span>
              <span className="block text-sm text-muted">
                {debt.rate > 0 ? `${debt.rate.toLocaleString('it-IT')}%` : 'senza interessi'}
                {status.monthsLeft ? ` · ancora ${status.monthsLeft} ${status.monthsLeft === 1 ? 'mese' : 'mesi'}` : ''}
              </span>
            </span>
            <span className="text-base font-semibold tabular-nums">{r(status.balance)}</span>
          </Link>
        ))}
      </div>
    </Widget>
  )
}

// ---------- investimenti ----------

/** variazione di oggi in euro degli investimenti con prezzo automatico */
export function todayChange(data: Data) {
  let change = 0
  for (const h of data.holdings) {
    if (h.archived || !h.symbol || h.quantity === undefined || h.priceChange === undefined) continue
    change += h.currentValue - h.currentValue / (1 + h.priceChange)
  }
  return Math.round(change)
}

export function PortfolioWidget({ data }: { data: Data }) {
  const p = portfolio(data)
  const day = todayChange(data)
  return (
    <Widget title="Investimenti" icon={TrendingUp} action={<TextLink to="/patrimonio/investimenti">Apri</TextLink>}>
      {p.list.length ? (
        <>
          <p className="text-[2rem] leading-none font-bold tracking-tight tabular-nums">{r(p.value)}</p>
          <p className="mt-1.5 flex flex-wrap gap-x-3 text-sm">
            <Change value={p.gain}>
              {eur(p.gain, { round: true, sign: true })} ({pct(p.gainPct, 1)}) in totale
            </Change>
            {day !== 0 && <Change value={day}>{eur(day, { round: true, sign: true })} oggi</Change>}
          </p>
          <div className="mt-3 divide-y divide-line">
            {[...p.list]
              .sort((a, b) => b.holding.currentValue - a.holding.currentValue)
              .slice(0, 3)
              .map((x) => (
                <Link key={x.holding.id} to={`/investimenti/${x.holding.id}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate font-semibold">{x.holding.name}</span>
                  <span className="shrink-0 text-right tabular-nums">
                    {r(x.holding.currentValue)}
                    {x.holding.priceChange !== undefined && x.holding.symbol && (
                      <Change value={x.holding.priceChange} className="ml-2 text-xs">
                        {pct(Math.abs(x.holding.priceChange), 2)}
                      </Change>
                    )}
                  </span>
                </Link>
              ))}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">ETF, azioni, BTP, crypto: aggiungili e collega la quotazione, il valore si aggiorna da solo.</p>
      )}
    </Widget>
  )
}

// ---------- mercati ----------

/** nomi lunghi degli ETF accorciati ("iShares Core MSCI World UCITS ETF USD (Acc)" → "iShares Core MSCI World") */
export function shortName(name: string, type = '') {
  if (type !== 'ETF' && type !== 'MUTUALFUND') return name
  const short = name
    .replace(/\((Acc|Dist)\)/gi, '')
    .replace(/\b(UCITS|ETF|USD|EUR|GBP|Acc|Accumulation|Accumulating|Dist|Distributing)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  return short || name
}

export function QuoteRow({ symbol, quote, to }: { symbol: string; quote?: Quote; to?: string }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">{quote && !quote.error ? shortName(quote.name, quote.type) : symbol}</span>
        <span className="block truncate text-sm text-muted">
          {symbol}
          {quote?.type ? ` · ${typeLabels[quote.type] ?? quote.type}` : ''}
        </span>
      </span>
      <span className="shrink-0 text-right">
        {quote && !quote.error ? (
          <>
            <span className="block text-base font-semibold tabular-nums">{formatPrice(quote)}</span>
            <Change value={quote.changePct} className="block text-sm">
              {pct(Math.abs(quote.changePct), 2)}
            </Change>
          </>
        ) : (
          <span className="text-sm text-muted">{quote?.error ? 'non trovato' : '…'}</span>
        )}
      </span>
    </>
  )
  return to ? (
    <Link to={to} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-fill/60 active:bg-fill">
      {body}
    </Link>
  ) : (
    <div className="flex items-center gap-3 py-2">{body}</div>
  )
}

export function MarketsWidget({ data }: { data: Data }) {
  const list = data.settings.watchlist
  const { quotes, error } = useQuotes(list)
  return (
    <Widget title="Mercati" icon={TrendingUp} action={<TextLink to="/patrimonio/investimenti#mercati">Modifica</TextLink>}>
      {error && <p className="mb-2 text-sm text-warn-ink">{error}</p>}
      <div className="divide-y divide-line">
        {list.slice(0, 6).map((s) => (
          <QuoteRow key={s} symbol={s} quote={quotes.get(s)} to={`/mercati/${encodeURIComponent(s)}`} />
        ))}
      </div>
      <p className="mt-2 text-sm text-muted">Fonte Yahoo Finance, ritardo fino a 15 minuti.</p>
    </Widget>
  )
}

// ---------- ultimi movimenti ----------

export function RecentWidget({ data }: { data: Data }) {
  return (
    <Widget title="Ultimi movimenti" icon={ReceiptText} action={<TextLink to="/movimenti">Tutti</TextLink>}>
      {data.transactions.length ? (
        <div className="-mb-2">
          {data.transactions.slice(0, 6).map((t) => (
            <TxRow key={t.id} data={data} tx={t} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">Ancora niente. Tocca «Aggiungi» per registrare la prima spesa: basta scrivere «pizza 12 €».</p>
      )}
    </Widget>
  )
}

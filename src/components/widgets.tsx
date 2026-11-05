import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronDown, ChevronRight, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import { IconTile, Meter, TextLink, Widget } from './ui'
import { icons } from './icons'
import { TxRow } from './TxRow'
import { CategoryBars, MonthBars } from './charts'
import { ProgressRing } from './ProgressRing'
import { BalanceInline } from './groupParts'
import { SplitRows } from './MethodCharts'
import {
  budgetStatus,
  debtTotals,
  goalStatus,
  history,
  monthBudget,
  monthFlow,
  monthSaved,
  occurrences,
  pots,
  typical,
  type Data,
} from '../lib/finance'
import { debtKinds } from '../lib/labels'
import { insights, type Insight, type Tone as InsightTone } from '../lib/insights'
import { moneyPlan } from '../lib/advisor'
import { useGroupList } from '../lib/groups'
import { lastClosedMonth, monthReview } from '../pages/MonthReviewPage'
import { addDays, atMonth, dayLabel, monthLabel, monthOf, monthShort, today } from '../lib/dates'
import { eur } from '../lib/money'

const r = (c: number) => eur(c, { round: true })

// ---------- il riquadro del mese ----------

/** una riga dei dettagli: etichetta a sinistra, cifra a destra */
function HeroLine({ label, value, to }: { label: string; value: string; to?: string }) {
  const body = (
    <>
      <span className="min-w-0 flex-1 text-base text-white/80">{label}</span>
      <span className="shrink-0 text-base font-semibold tabular-nums">{value}</span>
      {to && <ChevronRight className="size-4 shrink-0 text-white/60" aria-hidden="true" />}
    </>
  )
  const look = 'flex min-h-10 items-center gap-2 py-1'
  return to ? (
    <Link to={to} className={look}>
      {body}
    </Link>
  ) : (
    <div className={look}>{body}</div>
  )
}

/** il pezzo più importante dell'app: quanto hai speso questo mese rispetto a quanto è entrato. Il resto si apre a richiesta */
export function MonthHero({ data, month }: { data: Data; month: string }) {
  const [open, setOpen] = useState(false)
  const f = monthFlow(data, month)
  const mb = monthBudget(data, month)
  const showBudget = f.current && mb.total > 0
  const overBudget = showBudget && mb.spent > mb.total
  const over = f.income > 0 && f.left < 0
  const nothing = f.income <= 0 && f.expense <= 0
  const share = f.income > 0 ? Math.min(1, f.expense / f.income) : f.expense > 0 ? 1 : 0

  return (
    <section aria-label={`Il mese: ${monthLabel(month)}`} className="mb-6 break-inside-avoid rounded-3xl bg-hero p-5 text-white">
      <p className="text-base text-white/80">Hai speso</p>
      <p className="mt-0.5 text-[3.25rem] leading-none font-extrabold tracking-tight">{r(f.expense)}</p>
      {f.income > 0 ? (
        <p className="mt-1.5 text-lg text-white/80">
          su {f.estimated ? 'circa ' : ''}
          <span className="font-semibold text-white">{r(f.income)}</span> di entrate
        </p>
      ) : f.current ? (
        <Link to="/impostazioni/profilo" className="mt-1 flex min-h-11 items-center gap-1 text-lg font-semibold underline underline-offset-4">
          Scrivi quanto guadagni
          <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
        </Link>
      ) : (
        <p className="mt-1.5 text-lg text-white/80">{f.count ? 'nessuna entrata registrata' : 'nessun movimento'}</p>
      )}

      {!nothing && (
        <>
          <div
            role="meter"
            aria-label="Parte delle entrate già spesa"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(share * 100)}
            className="mt-4 h-2 overflow-hidden rounded-full bg-white/15"
          >
            <div className="h-full rounded-full bg-hero-out" style={{ width: `${Math.max(1, share * 100)}%` }} />
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <dt className="text-base text-white/80">{over ? '⚠ Oltre le entrate' : f.current ? 'Restano' : 'Ti sono rimasti'}</dt>
              <dd className="text-2xl font-bold tracking-tight">{r(Math.abs(f.left))}</dd>
            </div>
            {f.current && f.income > 0 ? (
              <div>
                <dt className="text-base text-white/80">{f.forecastLeft < 0 ? '⚠ A fine mese' : 'A fine mese'}</dt>
                <dd className="text-2xl font-bold tracking-tight">
                  {f.forecastLeft < 0 ? '−' : '~'}
                  {r(Math.abs(f.forecastLeft))}
                </dd>
              </div>
            ) : (
              f.saved > 0 && (
                <div>
                  <dt className="text-base text-white/80">Messi da parte</dt>
                  <dd className="text-2xl font-bold tracking-tight">{r(f.saved)}</dd>
                </div>
              )
            )}
          </dl>

          {overBudget && <p className="mt-3 text-base font-semibold">⚠ Budget del mese superato di {r(mb.spent - mb.total)}</p>}

          {f.current ? (
            <>
              <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-2 -mb-2 flex min-h-11 items-center gap-1 text-base text-white/80">
                Dettagli
                <ChevronDown className={`size-4 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {open && (
                <div className="mt-2 border-t border-white/15 pt-1">
                  {f.estimated && <p className="py-1 text-base text-white/80">Lo stipendio non è ancora segnato: conto quello che entra di solito.</p>}
                  {!f.estimated && f.expectedIncome > 0 && <HeroLine label="Entrate ancora in arrivo" value={r(f.expectedIncome)} />}
                  {f.fixedToCome > 0 && <HeroLine label="Spese fisse ancora da pagare" value={r(f.fixedToCome)} to="/impostazioni/ricorrenti" />}
                  {f.saved !== 0 && <HeroLine label="Messi da parte" value={r(f.saved)} to="/obiettivi" />}
                  {f.income > 0 && <HeroLine label="Per stare a posto, al giorno" value={`~${r(f.perDay)}`} />}
                  {showBudget && !overBudget && <HeroLine label="Budget del mese: restano" value={r(mb.left)} to="/impostazioni/budget" />}
                </div>
              )}
            </>
          ) : (
            f.count > 0 && (
              <Link to={`/mese/${month}`} className="mt-2 -mb-2 flex min-h-11 items-center gap-1 text-base text-white/80">
                Com’è andato
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            )
          )}
        </>
      )}
    </section>
  )
}

// ---------- i movimenti del mese ----------

export function RecentWidget({ data, month }: { data: Data; month: string }) {
  const list = data.transactions.filter((t) => monthOf(t.date) === month)
  return (
    <Widget flush={list.length > 0} title="Movimenti" action={list.length > 5 ? <TextLink to={`/movimenti?mese=${month}`}>Tutti</TextLink> : undefined}>
      {list.length ? (
        list.slice(0, 5).map((t, i) => <TxRow key={t.id} data={data} tx={t} withDay peek={i === 0} />)
      ) : (
        <p className="text-base text-muted">Ancora niente. Tocca + e scrivi per esempio «pizza 12 €».</p>
      )}
    </Widget>
  )
}

/** dove stanno andando i soldi, voce per voce, rispetto a quanto entra */
export function CategoriesWidget({ data, month }: { data: Data; month: string }) {
  const navigate = useNavigate()
  const f = monthFlow(data, month)
  const items = [...f.byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => {
      const c = data.categories.find((x) => x.id === id)
      return { key: id, emoji: c?.emoji ?? '🔹', label: c?.name ?? 'Senza categoria', value }
    })
  if (!items.length) return null
  return (
    <Widget title="Dove vanno i soldi" action={items.length > 4 ? <TextLink to={`/movimenti?mese=${month}&vista=grafici`}>Tutte</TextLink> : undefined}>
      <CategoryBars items={items.slice(0, 4)} total={f.expense} base={f.income} onSelect={(id) => navigate(`/movimenti?mese=${month}&categoria=${id}`)} />
    </Widget>
  )
}

/** gli ultimi 6 mesi: entrate contro uscite */
export function TrendWidget({ data }: { data: Data }) {
  const months = history(data, 6).map((h) => ({ label: monthShort(h.month), income: h.income, expense: h.expense }))
  if (!months.some((m) => m.income || m.expense)) return null
  return (
    <Widget title="Ultimi 6 mesi">
      <MonthBars months={months} />
    </Widget>
  )
}

// ---------- gestire il mese ----------

/** le quattro cose che si regolano per il mese: budget, spese fisse, salvadanai, debiti */
export function ManageWidget() {
  const items = [
    { to: '/impostazioni/budget', label: 'Budget', icon: icons.budget },
    { to: '/impostazioni/ricorrenti', label: 'Fisse', icon: icons.fisse },
    { to: '/obiettivi', label: 'Salvadanai', icon: icons.salvadanai },
    { to: '/debiti', label: 'Debiti', icon: icons.debiti },
  ]
  return (
    <nav aria-label="Gestisci il mese" className="mb-6 grid break-inside-avoid grid-cols-4 gap-2">
      {items.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-2xl bg-card px-1 py-2 text-center text-sm font-medium hover:bg-fill/60 active:bg-fill">
          <Icon className="size-[22px]" strokeWidth={1.9} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  )
}

// ---------- segnali ----------

const toneLook: Record<InsightTone, { icon: typeof Info; tone: 'bad' | 'warn' | 'in' | 'saved'; label: string }> = {
  bad: { icon: CircleAlert, tone: 'bad', label: 'Problema' },
  warn: { icon: TriangleAlert, tone: 'warn', label: 'Attenzione' },
  info: { icon: Info, tone: 'in', label: 'Da sapere' },
  good: { icon: CircleCheck, tone: 'saved', label: 'Bene' },
}

export function InsightRow({ insight: x }: { insight: Insight }) {
  const look = toneLook[x.tone]
  const body = (
    <>
      <span className="mt-0.5" role="img" aria-label={look.label}>
        <IconTile icon={look.icon} tone={look.tone} size="sm" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium">{x.title}</span>
        <span className="block text-sm text-muted">{x.text}</span>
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
  if (!list.length) return null
  return (
    <Widget title="Da tenere d’occhio" action={list.length > limit ? <TextLink to="/consulente">Tutti</TextLink> : undefined}>
      <div>
        {list.slice(0, limit).map((x) => (
          <InsightRow key={x.id} insight={x} />
        ))}
      </div>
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
      <Widget title="50 / 30 / 20 di questo mese" action={charts}>
        <SplitRows data={data} />
      </Widget>
    )
  if (method === 'paga-prima-te') {
    const ms = monthSaved(data, month)
    const income = ms.income || typical(data).income
    const target = Math.round((income * data.settings.payFirstPct) / 100)
    return (
      <Widget title="Paga prima te stesso" action={charts}>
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
      <Widget title={title}>
        <Link to="/impostazioni/budget" className="block rounded-xl border border-dashed border-line p-3 text-base text-muted hover:bg-fill">
          Decidi quanto spendere al massimo ogni mese (anche con l’aiuto dell’AI) e qui vedrai quanto ti resta →
        </Link>
      </Widget>
    )
  return (
    <Widget title={title} action={method === 'buste' ? charts : <TextLink to="/impostazioni/budget">Modifica</TextLink>}>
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
    <Widget title="Salvadanai" action={<TextLink to="/conti/nuovo?tipo=salvadanaio">+ Nuovo</TextLink>}>
      <PotRows data={data} />
    </Widget>
  )
}

// ---------- gruppi ----------

/** i conti con gli amici: gruppo per gruppo, a che punto sei. Senza gruppi non c'è: la sezione Gruppi è già lì sotto */
export function GroupsWidget() {
  const list = useGroupList()
  if (!list?.length) return null
  return (
    <Widget flush title="Amici" action={list.length > 3 ? <TextLink to="/gruppi">Tutti</TextLink> : undefined}>
      {list.slice(0, 3).map((v) => (
        <Link key={v.group.id} to={`/gruppi/${v.group.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-fill/60 active:bg-fill">
          <span className="w-7 shrink-0 text-center text-[1.375rem] leading-none" aria-hidden="true">
            {v.state.info.emoji}
          </span>
          <span className="min-w-0 flex-1 truncate text-base font-medium">
            {v.state.info.name}
            {v.unread > 0 && <span className="ml-2 inline-block size-2 rounded-full bg-friends align-middle" aria-label={`${v.unread} novità`} />}
          </span>
          <BalanceInline balance={v.state.myBalance} />
        </Link>
      ))}
    </Widget>
  )
}

// ---------- scadenze ----------

export function UpcomingWidget({ data }: { data: Data }) {
  const t = today()
  const list = occurrences(data, addDays(t, 1), addDays(t, 21))
  if (!list.length) return null
  return (
    <Widget flush title="In arrivo" action={<TextLink to="/impostazioni/ricorrenti">Tutte</TextLink>}>
      {list.slice(0, 4).map((o) => {
        const x = o.recurring
        const cat = data.categories.find((c) => c.id === x.categoryId)
        const plus = x.kind === 'entrata'
        return (
          <div key={`${x.id}-${o.date}`} className="flex min-h-14 items-center gap-3 px-4 py-2">
            <span className="w-7 shrink-0 text-center text-[1.375rem] leading-none" aria-hidden="true">
              {x.kind === 'investimento' ? '📦' : x.kind === 'trasferimento' ? '🐷' : (cat?.emoji ?? '🔹')}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-medium">{x.note || cat?.name}</span>
              <span className="block text-sm text-muted">{dayLabel(o.date)}</span>
            </span>
            <span className={`font-semibold tabular-nums ${plus ? 'text-in-ink' : ''}`}>
              {plus ? '+' : '−'}
              {eur(x.amount)}
            </span>
          </div>
        )
      })}
    </Widget>
  )
}

// ---------- consulente ----------

/** la cosa più utile da fare adesso, secondo il piano: funziona anche senza AI */
export function NextMoveWidget({ data, roadmap = false }: { data: Data; roadmap?: boolean }) {
  const [open, setOpen] = useState(false)
  const plan = moneyPlan(data)
  const next = plan.next
  if (!next) return null
  const later = plan.steps.filter((s) => !s.done && s !== next)
  return (
    <Widget title="La tua prossima mossa">
      <p className="text-lg font-bold">{next.title}</p>
      <p className="mt-1 text-base text-muted">{next.why}</p>
      {next.monthly > 0 && next.until && next.gap > 0 && (
        <p className="mt-2 text-base">
          Con <strong className="tabular-nums">{r(next.monthly)} al mese</strong> finisci {atMonth(next.until)}.
        </p>
      )}
      {next.to && (
        <Link to={next.to} className="mt-2 flex min-h-11 items-center gap-1 text-base font-semibold text-brand-ink">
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
                  {s.until && s.kind !== 'ritmo' ? <span className="text-muted"> · fino {atMonth(s.until)}</span> : null}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </Widget>
  )
}

/** nei primi giorni del mese, com'è andato quello appena finito: una riga sola, il resto è nella sua pagina */
export function MonthClosedWidget({ data }: { data: Data }) {
  const day = Number(today().slice(8))
  const month = lastClosedMonth()
  const m = monthReview(data, month)
  if (day > 12 || m.empty) return null
  return (
    <Link to={`/mese/${month}`} className="mb-6 flex min-h-14 break-inside-avoid items-center gap-3 rounded-2xl bg-card px-4 py-3 hover:bg-fill/60 active:bg-fill">
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium">Com’è andato {monthLabel(month).split(' ')[0]}</span>
        <span className="block text-sm text-muted">{m.saved >= 0 ? `Ti sono rimasti ${r(m.saved)}` : `Hai speso ${r(-m.saved)} più di quanto è entrato`}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
    </Link>
  )
}

/** i debiti aperti, con il più caro in evidenza */
export function DebtsWidget({ data }: { data: Data }) {
  const t = debtTotals(data)
  if (!t.count) return null
  return (
    <Widget title="Debiti e rate" action={<TextLink to="/debiti">Vedi tutti</TextLink>}>
      <p className="text-2xl font-bold tabular-nums">{r(t.balance)}</p>
      <p className="text-base text-muted">
        da restituire · {r(t.monthly)} al mese
        {t.interest > 0 ? ` (${r(t.interest)} di interessi)` : ''}
      </p>
      <div className="mt-3">
        {t.open.slice(0, 3).map(({ debt, status }) => (
          <Link key={debt.id} to={`/debiti/${debt.id}`} className="flex items-center gap-3 py-2.5">
            <IconTile icon={debtKinds[debt.kind].emoji} tone="plain" />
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

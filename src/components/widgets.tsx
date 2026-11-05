import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronDown, ChevronRight, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import { IconTile, Meter, MonthSwitch, RowLink, TextLink, Widget } from './ui'
import { icons } from './icons'
import { TxRow } from './TxRow'
import { CategoryBars, MonthBars } from './charts'
import { ProgressRing } from './ProgressRing'
import { BalanceText } from './groupParts'
import { SplitRows } from './MethodCharts'
import {
  budgetStatus,
  debtTotals,
  friendsBalance,
  goalStatus,
  history,
  monthBudget,
  monthFlow,
  monthlyEquivalent,
  monthSaved,
  occurrences,
  pots,
  typical,
  type Data,
} from '../lib/finance'
import { debtKinds } from '../lib/labels'
import { insights, type Insight, type Tone as InsightTone } from '../lib/insights'
import { moneyPlan, savingOpportunities } from '../lib/advisor'
import { useGroupList } from '../lib/groups'
import { lastClosedMonth, monthReview } from '../pages/MonthReviewPage'
import { addDays, atMonth, dayLabel, monthLabel, monthOf, monthShort, shiftMonth, today } from '../lib/dates'
import { eur, pct } from '../lib/money'

const r = (c: number) => eur(c, { round: true })

// ---------- il riquadro del mese ----------

/** una riga del conto del mese: etichetta a sinistra, cifra a destra */
function HeroLine({ label, value, hint, to }: { label: string; value: string; hint?: string; to?: string }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-base text-white/85">{label}</span>
        {hint && <span className="block text-sm text-white/70">{hint}</span>}
      </span>
      <span className="shrink-0 text-lg font-bold tabular-nums">{value}</span>
      {to && <ChevronRight className="size-5 shrink-0 text-white/60" aria-hidden="true" />}
    </>
  )
  const look = 'flex min-h-12 items-center gap-2 py-2'
  return to ? (
    <Link to={to} className={look}>
      {body}
    </Link>
  ) : (
    <div className={look}>{body}</div>
  )
}

/**
 * Le entrate del mese come un'unica barra: la parte arancione è uscita, quella verde è messa da parte,
 * quella chiara è quello che resta. Ogni pezzo ha il suo nome nella legenda e, se ci sta, la sua percentuale.
 */
function IncomeBar({ income, expense, saved, budget }: { income: number; expense: number; saved: number; budget: number }) {
  const set = Math.max(0, saved)
  const whole = Math.max(income, expense + set, 1)
  const parts = [
    { key: 'uscite', label: 'Uscite', value: expense, block: 'bg-hero-out text-[#14231d]', dot: 'bg-hero-out' },
    { key: 'parte', label: 'Da parte', value: set, block: 'bg-hero-saved text-[#14231d]', dot: 'bg-hero-saved' },
    { key: 'resta', label: 'Restano', value: Math.max(0, income - expense - set), block: 'bg-white/20 text-white', dot: 'bg-white/35' },
  ].filter((p) => p.value > 0)
  const share = (v: number) => Math.round((v / whole) * 100)
  const label = parts.map((p) => `${p.label} ${share(p.value)}%`).join(', ')
  return (
    <figure className="mt-4">
      <div className="relative">
        <div className="flex h-7 gap-0.5 overflow-hidden rounded-lg bg-white/10" role="img" aria-label={label || 'Ancora nessun movimento'}>
          {parts.map((p) => (
            <span key={p.key} className={`flex items-center overflow-hidden rounded-[4px] px-1.5 text-sm font-bold whitespace-nowrap ${p.block}`} style={{ width: `${(p.value / whole) * 100}%` }}>
              {/* dentro il pezzo solo se ci sta: la percentuale resta comunque nell'etichetta per chi legge con lo screen reader */}
              {p.value / whole >= 0.12 ? `${share(p.value)}%` : ''}
            </span>
          ))}
        </div>
        {budget > 0 && budget < whole && <span className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-white" style={{ left: `${(budget / whole) * 100}%` }} aria-hidden="true" />}
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/85">
        {parts.map((p) => (
          <span key={p.key} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-sm ${p.dot}`} aria-hidden="true" />
            {p.label}
          </span>
        ))}
        {budget > 0 && budget < whole && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 rounded-full bg-white" aria-hidden="true" />
            Budget
          </span>
        )}
      </figcaption>
    </figure>
  )
}

/** il pezzo più importante dell'app: quanto hai speso questo mese rispetto a quanto è entrato */
export function MonthHero({ data, month, onMonth }: { data: Data; month: string; onMonth: (m: string) => void }) {
  const now = monthOf(today())
  const f = monthFlow(data, month)
  const mb = monthBudget(data, month)
  const showBudget = f.current && mb.total > 0
  const over = f.income > 0 && f.left < 0
  const nothing = f.income <= 0 && f.expense <= 0

  return (
    <section aria-label={`Il mese: ${monthLabel(month)}`} className="mb-4 break-inside-avoid rounded-3xl bg-hero px-4 pt-2 pb-3 text-white shadow-card">
      <MonthSwitch light label={monthLabel(month)} canGoForward={month < now} onBack={() => onMonth(shiftMonth(month, -1))} onForward={() => onMonth(shiftMonth(month, 1))} />

      <div className="mt-1 px-1">
        <p className="text-base font-semibold text-white/85">{f.current ? 'Hai speso' : 'Hai speso in tutto'}</p>
        <p className="text-[3.25rem] leading-[1.05] font-extrabold tracking-tight">{r(f.expense)}</p>
        {f.income > 0 ? (
          <p className="mt-0.5 text-lg text-white/90">
            su <strong className="font-bold text-white">{r(f.income)}</strong> di entrate
            {f.estimated ? ' (stima)' : ''}
          </p>
        ) : f.current ? (
          <Link to="/impostazioni/profilo" className="mt-1 flex min-h-11 items-center gap-1 text-lg font-semibold underline underline-offset-4">
            Scrivi quanto guadagni al mese
            <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
          </Link>
        ) : (
          <p className="mt-0.5 text-lg text-white/90">{f.count ? 'nessuna entrata registrata' : 'nessun movimento in questo mese'}</p>
        )}

        {!nothing && <IncomeBar income={f.income} expense={f.expense} saved={f.saved} budget={showBudget ? mb.total : 0} />}
      </div>

      {!nothing && (
        <div className="mt-3 divide-y divide-white/10 rounded-2xl bg-white/[.07] px-3.5">
          {over ? (
            <HeroLine label="⚠ Più di quanto è entrato" value={r(-f.left)} />
          ) : (
            <HeroLine
              label={f.current ? 'Restano adesso' : 'Ti sono rimasti'}
              value={r(f.left)}
              hint={f.estimated ? `Stima: di solito entrano ${r(f.income)}, lo stipendio non è ancora segnato` : f.expectedIncome > 0 ? `Contati i ${r(f.expectedIncome)} ancora in arrivo` : undefined}
            />
          )}
          {f.saved > 0 && <HeroLine label="Messi da parte" value={r(f.saved)} />}
          {f.current && f.fixedToCome > 0 && <HeroLine label="Spese fisse ancora da pagare" value={r(f.fixedToCome)} to="/impostazioni/ricorrenti" />}
          {f.current && f.income > 0 && (
            <HeroLine
              label={f.forecastLeft < 0 ? '⚠ A fine mese, a questo ritmo' : 'A fine mese, a questo ritmo'}
              value={`${f.forecastLeft < 0 ? 'sotto di ' : 'circa '}${r(Math.abs(f.forecastLeft))}`}
              hint={f.room > 0 ? `Per stare a posto: circa ${r(f.perDay)} al giorno` : undefined}
            />
          )}
          {showBudget && (
            <HeroLine
              label={mb.spent > mb.total ? '⚠ Budget del mese superato' : 'Budget del mese'}
              value={mb.spent > mb.total ? `oltre di ${r(mb.spent - mb.total)}` : `restano ${r(mb.left)}`}
              to="/impostazioni/budget"
            />
          )}
          {!f.current && f.count > 0 && <HeroLine label="Com’è andato" value="" to={`/mese/${month}`} />}
        </div>
      )}
    </section>
  )
}

/** la domanda che si fa prima di comprare qualcosa */
export function AffordRow() {
  return (
    <Link to="/posso" className="mb-4 flex min-h-14 break-inside-avoid items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card hover:bg-fill/40 active:bg-fill">
      <IconTile icon={icons.posso} tone="brand" size="sm" />
      <span className="min-w-0 flex-1 text-base font-semibold">Posso permettermi una spesa?</span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
    </Link>
  )
}

// ---------- i movimenti del mese ----------

export function RecentWidget({ data, month }: { data: Data; month: string }) {
  const list = data.transactions.filter((t) => monthOf(t.date) === month)
  return (
    <Widget title="Movimenti" icon={icons.movimenti} action={list.length > 0 ? <TextLink to={`/movimenti?mese=${month}`}>Tutti ({list.length})</TextLink> : undefined}>
      {list.length ? (
        <div className="-mb-2">
          {list.slice(0, 5).map((t) => (
            <TxRow key={t.id} data={data} tx={t} withDay />
          ))}
        </div>
      ) : (
        <p className="text-base text-muted">Ancora niente in questo mese. Tocca «Aggiungi» e scrivi per esempio «pizza 12 €»: basta così.</p>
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
    <Widget title="Dove vanno i soldi" icon={icons.categorie} tone="out" action={items.length > 5 ? <TextLink to={`/movimenti?mese=${month}&vista=grafici`}>Tutte</TextLink> : undefined}>
      {f.income > 0 && <p className="-mt-1 mb-3 text-sm text-muted">La percentuale è su quanto entra nel mese.</p>}
      <CategoryBars items={items.slice(0, 5)} total={f.expense} base={f.income} onSelect={(id) => navigate(`/movimenti?mese=${month}&categoria=${id}`)} />
    </Widget>
  )
}

/** gli ultimi 6 mesi: entrate contro uscite */
export function TrendWidget({ data }: { data: Data }) {
  const months = history(data, 6).map((h) => ({ label: monthShort(h.month), income: h.income, expense: h.expense }))
  if (!months.some((m) => m.income || m.expense)) return null
  return (
    <Widget title="Ultimi 6 mesi" icon={icons.andamento}>
      <MonthBars months={months} />
    </Widget>
  )
}

// ---------- gestire il mese ----------

/** le quattro cose che si regolano per il mese: budget, fisse, salvadanai, debiti */
export function ManageWidget({ data }: { data: Data }) {
  const month = monthOf(today())
  const mb = monthBudget(data, month)
  const fixed = data.recurring.filter((x) => x.active && x.kind === 'uscita').reduce((s, x) => s + monthlyEquivalent(x), 0)
  const list = pots(data)
  const debts = debtTotals(data)
  return (
    <section className="mb-4 break-inside-avoid">
      <h2 className="px-1 pb-1.5 text-lg font-bold">Gestisci il mese</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card shadow-card">
        <RowLink to="/impostazioni/budget" icon={icons.budget} tone="brand" value={mb.total > 0 ? r(mb.total) : 'Da impostare'}>
          Budget del mese
        </RowLink>
        <RowLink to="/impostazioni/ricorrenti" icon={icons.fisse} tone="out" value={fixed > 0 ? `${r(fixed)} al mese` : undefined} detail={fixed > 0 ? undefined : 'Stipendio, affitto, abbonamenti'}>
          Spese e entrate fisse
        </RowLink>
        <RowLink to="/obiettivi" icon={icons.salvadanai} tone="saved" value={list.length || undefined} detail={list.length ? undefined : 'Vacanza, auto, fondo emergenza'}>
          Salvadanai
        </RowLink>
        <RowLink to="/debiti" icon={icons.debiti} tone="neutral" value={debts.count ? `${r(debts.monthly)} al mese` : 'Nessuno'}>
          Debiti e rate
        </RowLink>
      </div>
    </section>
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
  if (!list.length) return null
  return (
    <Widget title="Da tenere d’occhio" icon={icons.segnali} tone="warn" action={list.length > limit ? <TextLink to="/consulente">Tutti ({list.length})</TextLink> : undefined}>
      <div className="divide-y divide-line">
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
      <Widget title="50 / 30 / 20 di questo mese" icon={icons.salvadanai} tone="saved" action={charts}>
        <SplitRows data={data} />
      </Widget>
    )
  if (method === 'paga-prima-te') {
    const ms = monthSaved(data, month)
    const income = ms.income || typical(data).income
    const target = Math.round((income * data.settings.payFirstPct) / 100)
    return (
      <Widget title="Paga prima te stesso" icon={icons.salvadanai} tone="saved" action={charts}>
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
      <Widget title={title} icon={icons.budget} tone="brand">
        <Link to="/impostazioni/budget" className="block rounded-xl border border-dashed border-line p-3 text-base text-muted hover:bg-fill">
          Decidi quanto spendere al massimo ogni mese (anche con l’aiuto dell’AI) e qui vedrai quanto ti resta →
        </Link>
      </Widget>
    )
  return (
    <Widget title={title} icon={icons.budget} tone="brand" action={method === 'buste' ? charts : <TextLink to="/impostazioni/budget">Modifica</TextLink>}>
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
    <Widget title="Salvadanai" icon={icons.salvadanai} tone="saved" action={<TextLink to="/conti/nuovo?tipo=salvadanaio">+ Nuovo</TextLink>}>
      <PotRows data={data} />
    </Widget>
  )
}

// ---------- gruppi ----------

/** i conti con gli amici: quanto ti devono, quanto devi. Senza gruppi, l'invito a provarli */
export function GroupsWidget({ data }: { data: Data }) {
  const list = useGroupList()
  if (!list) return null
  if (!list.length)
    return (
      <Link to="/gruppi" className="mb-4 flex min-h-14 break-inside-avoid items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card hover:bg-fill/40 active:bg-fill">
        <IconTile icon={icons.gruppi} tone="friends" size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">Dividi le spese con gli amici</span>
          <span className="block text-sm text-muted">Casa, vacanze, cene: chi deve quanto a chi</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
      </Link>
    )
  const friends = friendsBalance(data)
  return (
    <Widget title="Con gli amici" icon={icons.gruppi} tone="friends" action={<TextLink to="/gruppi">Apri</TextLink>}>
      {list.length > 1 && (friends.credit > 0 || friends.debt > 0) && (
        <p className="-mt-1 mb-1 text-base text-muted">
          {friends.credit > 0 && (
            <>
              Ti devono <strong className="text-ink tabular-nums">{r(friends.credit)}</strong>
            </>
          )}
          {friends.credit > 0 && friends.debt > 0 && ' · '}
          {friends.debt > 0 && (
            <>
              Devi <strong className="text-ink tabular-nums">{r(friends.debt)}</strong>
            </>
          )}
        </p>
      )}
      <div className="divide-y divide-line">
        {list.slice(0, 3).map((v) => (
          <Link key={v.group.id} to={`/gruppi/${v.group.id}`} className="flex items-center gap-3 py-2">
            <IconTile icon={v.state.info.emoji} tone="friends" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold">{v.state.info.name}</span>
              {v.unread > 0 && <span className="block text-sm font-semibold text-friends-ink">{v.unread} novità</span>}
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
  if (!list.length) return null
  return (
    <Widget title="In arrivo" icon={icons.scadenze} action={<TextLink to="/impostazioni/ricorrenti">Tutte</TextLink>}>
      <div className="divide-y divide-line">
        {list.slice(0, 4).map((o) => {
          const x = o.recurring
          const cat = data.categories.find((c) => c.id === x.categoryId)
          const plus = x.kind === 'entrata'
          return (
            <div key={`${x.id}-${o.date}`} className="flex items-center gap-3 py-2">
              <IconTile icon={x.kind === 'investimento' ? '📦' : x.kind === 'trasferimento' ? '🐷' : (cat?.emoji ?? '🔹')} tone={plus ? 'in' : 'neutral'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold">{x.note || cat?.name}</span>
                <span className="block text-sm text-muted">{dayLabel(o.date)}</span>
              </span>
              <span className={`font-bold tabular-nums ${plus ? 'text-in-ink' : ''}`}>
                {plus ? '+' : '−'}
                {eur(x.amount)}
              </span>
            </div>
          )
        })}
      </div>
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
    <Widget title="La tua prossima mossa" icon={icons.mossa} tone="brand">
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

/** dove conviene guardare, dalla voce che vale di più: calcoli fissi, senza AI */
export function SavingTipsWidget({ data }: { data: Data }) {
  const list = savingOpportunities(data).slice(0, 4)
  if (!list.length) return null
  return (
    <Widget title="Dove puoi risparmiare" icon={icons.risparmiare} tone="saved">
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
    <Link to={`/mese/${month}`} className="mb-4 block break-inside-avoid rounded-2xl border border-line bg-card p-4 shadow-card hover:bg-fill/40">
      <span className="flex items-center gap-2.5 text-lg font-bold">
        <IconTile icon={icons.chiusura} tone="brand" size="sm" />
        Com’è andato {monthLabel(month)}
      </span>
      <span className="mt-2 block text-base">
        {m.saved >= 0 ? (
          <>
            Ti sono rimasti <strong className="tabular-nums">{r(m.saved)}</strong>
            {m.income > 0 ? ` (${pct(m.rate)} delle entrate)` : ''}.
          </>
        ) : (
          <>
            Hai speso <strong className="text-bad-ink tabular-nums">{r(-m.saved)}</strong> più di quanto è entrato.
          </>
        )}{' '}
        {m.diff > 0 ? `Hai speso ${r(m.diff)} in più del mese prima.` : m.diff < 0 ? `Hai speso ${r(-m.diff)} in meno del mese prima.` : ''}
      </span>
      <span className="mt-2 block text-base font-semibold text-brand-ink">Apri la chiusura del mese →</span>
    </Link>
  )
}

/** i debiti aperti, con il più caro in evidenza */
export function DebtsWidget({ data }: { data: Data }) {
  const t = debtTotals(data)
  if (!t.count) return null
  return (
    <Widget title="Debiti e rate" icon={icons.debiti} action={<TextLink to="/debiti">Vedi tutti</TextLink>}>
      <p className="text-2xl font-bold tabular-nums">{r(t.balance)}</p>
      <p className="text-base text-muted">
        da restituire · {r(t.monthly)} al mese
        {t.interest > 0 ? ` (${r(t.interest)} di interessi)` : ''}
      </p>
      <div className="mt-3 divide-y divide-line">
        {t.open.slice(0, 3).map(({ debt, status }) => (
          <Link key={debt.id} to={`/debiti/${debt.id}`} className="flex items-center gap-3 py-2.5">
            <IconTile icon={debtKinds[debt.kind].emoji} />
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

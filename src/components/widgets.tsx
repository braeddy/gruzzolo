import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import { IconTile, Meter, TextLink, Widget } from './ui'
import { TxRow } from './TxRow'
import { CategoryBars, MonthBars } from './charts'
import { ProgressRing } from './ProgressRing'
import { BalanceInline } from './groupParts'
import { SplitRows } from './MethodCharts'
import {
  budgetMode,
  budgetStatus,
  goalStatus,
  history,
  monthBudget,
  monthFlow,
  monthSaved,
  monthSpending,
  monthTotals,
  accountsMonth,
  spentUntil,
  occurrences,
  pots,
  typical,
  type Data,
} from '../lib/finance'
import { insights, type Insight, type Tone as InsightTone } from '../lib/insights'
import { moneyPlan } from '../lib/advisor'
import { useGroupList } from '../lib/groups'
import { lastClosedMonth, monthReview, reviewYear, yearReviewTime } from '../lib/report'
import { addDays, atMonth, dayLabel, monthLabel, monthOf, monthShort, shiftMonth, today } from '../lib/dates'
import { eur } from '../lib/money'
import { heroButtonInfo, heroRows, pickHeroButtons } from './heroButtons'

const r = (c: number) => eur(c, { round: true })

// ---------- il riquadro del mese ----------

/** al centesimo: queste cifre si devono poter sommare a occhio */
const exact = (c: number) => eur(c, { exact: true })

/** una riga del riquadro: a sinistra cosa, a destra la cifra. Toccandola si vede da dove viene quel numero */
function HeroRow({ label, hint, value, mark, to }: { label: string; hint?: string; value: string; mark?: boolean; to: string }) {
  // a vedersi le righe stanno vicine, ma da toccare sono alte 44px
  return (
    <Link to={to} className="relative flex min-h-8 items-baseline gap-3 after:absolute after:inset-x-0 after:-inset-y-1.5">
      <span className="min-w-0 flex-1">
        <span className="block text-base text-white/85">
          {mark && <span className="mr-2 inline-block size-2.5 rounded-full bg-hero-out/50" aria-hidden="true" />}
          {label}
        </span>
        {hint && <span className="block text-sm text-white/70">{hint}</span>}
      </span>
      <span className="shrink-0 text-base font-semibold tabular-nums">{value}</span>
    </Link>
  )
}

/** il budget a colpo d'occhio: già speso, spese fisse ancora da pagare, e il vuoto è quello che resta */
function BudgetBar({ spent, fixed, budget }: { spent: number; fixed: number; budget: number }) {
  const whole = Math.max(budget, spent + fixed)
  const width = (c: number) => `${Math.max(1, (c / whole) * 100)}%`
  return (
    <span
      role="meter"
      aria-label={`Budget del mese: spesi ${r(spent)} su ${r(budget)}${fixed > 0 ? `, altri ${r(fixed)} di spese fisse da pagare` : ''}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round((spent / budget) * 100))}
      className="relative mt-2.5 block h-3 overflow-hidden rounded-full bg-white/[.12] shadow-[inset_0_1px_2px_rgba(0,0,0,.4),inset_0_-1px_0_rgba(255,255,255,.12)]"
    >
      {/* un tubo di vetro che si riempie di liquido quando apri il mese */}
      <span className="absolute inset-0 flex origin-left animate-[fill-in_1s_var(--ease-spring)] gap-0.5">
        {spent > 0 && <span className="rounded-full bg-[linear-gradient(180deg,#ffa27a,var(--color-hero-out)_55%,#e65d2a)] shadow-[inset_0_1px_0_rgba(255,255,255,.5),inset_-3px_0_4px_-2px_rgba(255,255,255,.35)]" style={{ width: width(spent) }} />}
        {fixed > 0 && <span className="rounded-full bg-hero-out/45 shadow-[inset_0_1px_0_rgba(255,255,255,.25)]" style={{ width: width(fixed) }} />}
      </span>
    </span>
  )
}

/** il giorno di un'entrata, a parole: "il 27" */
const onDay = (day: string | null) => (day ? `il ${Number(day.slice(8))}` : 'questo mese')

/**
 * Il pezzo più importante dell'app: quanto hai speso rispetto al budget. Il riferimento non sono MAI le entrate: i soldi che
 * entrano non sono tutti da spendere. Speso + spese fisse da pagare + quello che resta fa il budget, al centesimo.
 */
export function MonthHero({ data, month }: { data: Data; month: string }) {
  const { flow: f, limit, free, forecastFree, perDay, toSetAside } = monthSpending(data, month)
  const buttons = pickHeroButtons(data.settings.heroButtons).filter((b) => b !== 'resoconto' || f.current)
  // senza budget (chi guarda solo le spese) il riferimento è il mese prima, fino allo stesso giorno
  const prev = shiftMonth(month, -1)
  const prevKnown = !limit && monthTotals(data, prev).count > 0
  const prevSpent = prevKnown ? spentUntil(data, prev, f.day) : 0
  // chi ha scelto di non usare un budget non deve sentirsi chiedere lo stipendio
  const noBudget = budgetMode(data) === 'nessuno'
  const askIncome = f.current && budgetMode(data) === 'consigliato'
  const movements = `/movimenti?mese=${month}`
  const incomeHint = f.estimated
    ? 'quello che entra di solito'
    : f.expectedIncome > 0
      ? f.received > 0
        ? `di cui ${r(f.expectedIncome)} in arrivo ${onDay(f.expectedOn)}`
        : `in arrivo ${onDay(f.expectedOn)}`
      : undefined

  return (
    <section aria-label={`Il mese: ${monthLabel(month)}`} className="hero-surface mb-6 break-inside-avoid rounded-3xl p-5 pt-6">
      <Link to={movements} className="block">
        <span className="block text-base text-white/85">Hai speso</span>
        <span className="mt-1 block text-[min(3.75rem,15vw)] leading-[0.95] font-extrabold tracking-[-0.035em] tabular-nums">{exact(f.expense)}</span>
      </Link>

      {!limit && (prevKnown || (f.current && f.pace > 0)) && (
        <div className="mt-2 space-y-0.5 text-base text-white/85">
          {prevKnown && (
            <p>
              {f.current ? 'Il mese scorso a oggi' : `A ${monthLabel(prev).split(' ')[0]}`}: <span className="font-semibold text-white tabular-nums">{r(prevSpent)}</span>
            </p>
          )}
          {f.current && f.pace > 0 && <p>Circa {r(f.pace)} al giorno</p>}
        </div>
      )}

      {limit && (
        <>
          <Link to="/impostazioni/budget" className="relative mt-2 block after:absolute after:inset-x-0 after:-inset-y-1">
            <span className="block text-base text-white/85">
              su <span className="font-semibold text-white">{limit.amount % 100 === 0 ? r(limit.amount) : exact(limit.amount)}</span> di budget{limit.chosen ? '' : ' consigliato'}
            </span>
            {f.income > 0 && limit.amount >= f.income && <span className="block text-sm text-white/85">⚠ È più di quello che entra</span>}
            <BudgetBar spent={f.expense} fixed={f.fixedToCome} budget={limit.amount} />
          </Link>

          <div className="mt-4 space-y-1.5">
            {f.fixedToCome > 0 && (
              <HeroRow
                mark
                label="Spese fisse da pagare"
                value={exact(f.fixedToCome)}
                to="/impostazioni/ricorrenti"
              />
            )}
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-lg font-semibold">{free < 0 ? '⚠ Oltre il budget' : f.current ? 'Restano' : 'Avanzati'}</p>
              <p className="text-[1.75rem] font-extrabold tracking-[-0.025em] tabular-nums">{exact(Math.abs(free))}</p>
            </div>
          </div>

          {f.current && f.pace > 0 && (
            <p className="mt-1 text-base text-white/85">
              {forecastFree >= 0
                ? `Spendendo circa ${r(f.pace)} al giorno, a fine mese avanzano circa ${r(forecastFree)}.`
                : `${free >= 0 ? '⚠ ' : ''}Spendendo circa ${r(f.pace)} al giorno superi il budget di circa ${r(-forecastFree)}.${free > 0 ? ` Per restarci: ${r(perDay)} al giorno.` : ''}`}
              {f.untracked > 0 && ` Conto anche circa ${r(f.untracked)} spesi prima del ${f.startDay}, quando non usavi ancora l’app.`}
            </p>
          )}
        </>
      )}

      {(!limit && f.fixedToCome > 0) || f.income > 0 || askIncome || !noBudget || f.saved !== 0 || toSetAside > 0 ? (
        <div className="mt-4 space-y-1.5 border-t border-white/[.12] pt-3">
          {/* senza budget le spese fisse ancora da pagare stanno qui: sopra c'è solo quello che è già uscito */}
          {!limit && f.fixedToCome > 0 && (
            <HeroRow
              label="Spese fisse da pagare"
              value={exact(f.fixedToCome)}
              to="/impostazioni/ricorrenti"
            />
          )}
          {f.income > 0 ? (
            <HeroRow
              label={f.estimated ? 'Entrate previste' : 'Entrate'}
              hint={incomeHint}
              value={exact(f.income)}
              to={f.estimated ? '/nuovo?tipo=entrata' : f.expectedIncome > 0 ? '/impostazioni/ricorrenti' : movements}
            />
          ) : askIncome ? (
            // il budget consigliato nasce dalle entrate: senza, non c'è
            <Link to="/impostazioni/profilo" className="flex min-h-11 items-center justify-between gap-2 text-base font-semibold">
              Scrivi quanto guadagni
              <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
            </Link>
          ) : noBudget ? null : (
            <p className="text-base text-white/85">Nessuna entrata registrata</p>
          )}
          {(f.saved !== 0 || toSetAside > 0) && (
            <HeroRow
              label={f.saved < 0 ? 'Presi dai risparmi' : 'Messi da parte'}
              value={f.saved < 0 ? exact(-f.saved) : toSetAside > 0 ? `${r(f.saved)} di ${r(toSetAside)}` : exact(f.saved)}
              to="/obiettivi"
            />
          )}
        </div>
      ) : null}

      {!f.current && f.count > 0 && (
        <Link to={`/mese/${month}`} className="mt-2 -mb-2 flex min-h-11 items-center gap-1 text-base text-white/85">
          Com’è andato
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      )}

      {/* le cose che si regolano per il mese, dentro il riquadro (sul computer stanno nella barra laterale): quali e in che
          ordine si sceglie in Profilo → Cosa vedere. Nei mesi passati il resoconto ha già «Com'è andato» qui sopra */}
      {buttons.length > 0 && (
        <nav aria-label="Gestisci il mese" className="mt-5 space-y-2 lg:hidden">
          {/* file il più possibile uguali: 4 → 2 + 2, 5 → 3 + 2 (heroRows) */}
          {heroRows(buttons).map((row) => (
            <div key={row.join()} className={`grid gap-2 ${row.length === 1 ? 'grid-cols-1' : row.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {row.map((id) => {
                const { label, icon: Icon, to } = heroButtonInfo[id]
                return (
                  <Link
                    key={id}
                    to={to(month)}
                    className="flex min-h-15 flex-col items-center justify-center gap-1 rounded-2xl bg-white/[.1] px-1 py-2 text-center text-[0.875rem] leading-tight font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14)] transition-transform duration-300 ease-spring active:scale-95 hover:bg-white/[.14]"
                  >
                    <Icon className="size-5 shrink-0" strokeWidth={2} aria-hidden="true" />
                    <span className="max-w-full break-words">{label}</span>
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>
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

/** dove stanno andando i soldi, voce per voce */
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
      <CategoryBars items={items.slice(0, 4)} total={f.expense} onSelect={(id) => navigate(`/movimenti?mese=${month}&categoria=${id}`)} />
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

// ---------- segnali ----------

const toneLook: Record<InsightTone, { icon: typeof Info; tone: 'bad' | 'warn' | 'in' | 'saved'; label: string }> = {
  bad: { icon: CircleAlert, tone: 'bad', label: 'Problema' },
  warn: { icon: TriangleAlert, tone: 'warn', label: 'Attenzione' },
  info: { icon: Info, tone: 'in', label: 'Da sapere' },
  good: { icon: CircleCheck, tone: 'saved', label: 'Bene' },
}

function InsightRow({ insight: x }: { insight: Insight }) {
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
  // i segnali sono tutti qui: «Tutti» li apre sul posto
  const [all, setAll] = useState(false)
  if (!list.length) return null
  const more =
    list.length > limit ? (
      <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="shrink-0 py-1 text-[0.9375rem] font-semibold text-brand-ink">
        {all ? 'Meno' : 'Tutti'}
      </button>
    ) : undefined
  return (
    <Widget title="Da tenere d’occhio" action={more}>
      <div>
        {(all ? list : list.slice(0, limit)).map((x) => (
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

// ---------- conti ----------

/** il mese conto per conto: quanto è uscito e quanto è entrato da ognuno (mai il saldo). Si tocca un conto per i suoi movimenti */
export function AccountsWidget({ data, month }: { data: Data; month: string }) {
  const rows = accountsMonth(data, month)
  const total = rows.reduce((s, r) => s + r.out, 0)
  if (rows.length < 2) {
    return (
      <Widget title="Conti del mese">
        <p className="text-base text-muted">
          Hai un solo conto: tutte le spese escono da lì. Se paghi anche in contanti o con un’altra carta, aggiungila da{' '}
          <Link to="/impostazioni/conti" className="font-semibold text-brand-ink">
            Profilo → Conti
          </Link>
          .
        </p>
      </Widget>
    )
  }
  return (
    <Widget flush title="Conti del mese">
      {rows.map(({ account: a, out, in: income, count }) => (
        <Link key={a.id} to={`/conti/${a.id}`} className="block px-4 py-2.5 hover:bg-fill/50">
          <span className="flex min-h-9 items-center gap-3">
            <span className="w-7 shrink-0 text-center text-[1.375rem] leading-none" aria-hidden="true">
              {a.emoji}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-medium">{a.name}</span>
              <span className="block text-sm text-muted">
                {count === 0 ? 'Nessun movimento' : count === 1 ? 'Un movimento' : `${count} movimenti`}
                {income > 0 && <span className="text-in-ink"> · entrati {eur(income)}</span>}
              </span>
            </span>
            <span className="shrink-0 text-right font-semibold tabular-nums">{out > 0 ? `−${eur(out)}` : '—'}</span>
            <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
          </span>
          {total > 0 && (
            <span className="mt-1.5 ml-10 block h-1.5 overflow-hidden rounded-full bg-fill" aria-hidden="true">
              <span className="block h-full rounded-full bg-out" style={{ width: `${(out / total) * 100}%` }} />
            </span>
          )}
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

// ---------- la prossima mossa ----------

/** la cosa più utile da fare adesso, secondo il piano (advisor.ts) */
export function NextMoveWidget({ data }: { data: Data }) {
  const next = moneyPlan(data).next
  if (!next) return null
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
    </Widget>
  )
}

/** nei primi giorni del mese, com'è andato quello appena finito: una riga sola, il resto è nella sua pagina */
export function MonthClosedWidget({ data }: { data: Data }) {
  const day = Number(today().slice(8))
  const month = lastClosedMonth()
  const m = monthReview(data, month)
  const year = yearReviewTime() ? reviewYear() : null
  const showMonth = day <= 12 && !m.empty
  if (!showMonth && !year) return null
  return (
    <>
      {year && (
        <Link to={`/anno/${year}`} className="mb-3 flex min-h-14 break-inside-avoid items-center gap-3 rounded-2xl bg-card px-4 py-3 hover:bg-fill/60 active:bg-fill">
          <span className="min-w-0 flex-1">
            <span className="block text-base font-medium">Il tuo {year} in AuraGruzzolo</span>
            <span className="block text-sm text-muted">Com’è andato l’anno, con il PDF da tenere</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
        </Link>
      )}
      {showMonth && <MonthClosedRow month={month} saved={m.saved} />}
    </>
  )
}

function MonthClosedRow({ month, saved }: { month: string; saved: number }) {
  return (
    <Link to={`/mese/${month}`} className="mb-6 flex min-h-14 break-inside-avoid items-center gap-3 rounded-2xl bg-card px-4 py-3 hover:bg-fill/60 active:bg-fill">
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium">Com’è andato {monthLabel(month).split(' ')[0]}</span>
        <span className="block text-sm text-muted">{saved >= 0 ? `Hai risparmiato ${r(saved)}` : `Hai speso ${r(-saved)} più di quanto è entrato`}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
    </Link>
  )
}

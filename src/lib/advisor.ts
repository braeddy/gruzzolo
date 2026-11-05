import { addDays, monthOf, shiftMonth, today } from './dates'
import {
  categoryAverages,
  debtStatus,
  debtTotals,
  emergency,
  fixedByCategory,
  goalStatus,
  incomeRatios,
  monthlyEquivalent,
  monthTotals,
  payoff,
  pots,
  totals,
  typical,
  type Data,
} from './finance'
import { eur } from './money'

// Il ragionamento del consulente, senza AI: che cosa conviene fare adesso, dove si può risparmiare
// e cosa succede se cambia qualcosa. Sempre gli stessi conti per tutti: funziona anche senza chiave,
// e quando l'AI c'è riceve questi risultati invece di doverli immaginare.

const r = (c: number) => eur(c, { round: true })
const near5 = (c: number) => Math.round(c / 500) * 500
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim()

/** sopra questo tasso un debito viene prima del fondo emergenza completo */
export const expensiveRate = 8
/** sotto questo tasso non conviene anticipare: si paga la rata e il resto lavora altrove */
const worthPrepayingRate = 4

// ---------- la strada da seguire ----------

export interface PlanStep {
  id: string
  kind: 'entrate' | 'perdita' | 'cuscinetto' | 'debito-caro' | 'fondo' | 'debito' | 'obiettivi' | 'investi'
  title: string
  why: string
  /** quanto manca per finire questo passo */
  gap: number
  /** quanto metterci ogni mese */
  monthly: number
  /** quanti mesi ci vogliono (0: fatto, null: non si può dire) */
  months: number | null
  /** il mese in cui finisce (AAAA-MM) */
  until: string | null
  done: boolean
  to?: string
}

export interface MoneyPlan {
  steps: PlanStep[]
  next: PlanStep | null
  /** quanto avanza ogni mese */
  room: number
  income: number
  /** soldi sul conto oltre il necessario, che potrebbero lavorare meglio */
  idle: number
}

export interface PlanChange {
  /** in più (+) o in meno (−) ogni mese */
  monthly?: number
  /** soldi che arrivano (+) o che escono (−) una volta sola */
  cash?: number
}

/** i soldi sul conto oltre un mese e mezzo di spese: servono solo a perdere valore */
export function idleCash(d: Data) {
  const typ = typical(d)
  if (typ.expense <= 0) return 0
  const idle = totals(d).liquid - Math.round(typ.expense * 1.5)
  return idle >= 20000 ? near5(idle) : 0
}

/**
 * Il piano in ordine di priorità: si fa un passo alla volta, usando tutto quello che avanza.
 * L'ordine è quello classico: smettere di perdere soldi, un mese di spese da parte, debiti cari,
 * fondo emergenza pieno, altri debiti, obiettivi, investimenti. Quando un debito finisce, la sua rata si libera.
 */
export function moneyPlan(d: Data, change: PlanChange = {}): MoneyPlan {
  const typ = typical(d)
  const now = monthOf(today())
  const income = typ.income
  if (typ.income <= 0) {
    const ask: PlanStep = {
      id: 'entrate',
      kind: 'entrate',
      title: 'Dimmi quanto entra ogni mese',
      why: 'Senza le entrate non posso dirti niente di serio: tutto il resto si calcola da lì.',
      gap: 0,
      monthly: 0,
      months: null,
      until: null,
      done: false,
      to: '/impostazioni/profilo',
    }
    return { steps: [ask], next: ask, room: 0, income: 0, idle: 0 }
  }

  const em = emergency(d)
  const dt = debtTotals(d)
  let room = typ.surplus + (change.monthly ?? 0)
  const startRoom = room
  let cash = Math.max(0, change.cash ?? 0)
  const spent = Math.max(0, -(change.cash ?? 0))
  let elapsed: number | null = 0
  const steps: PlanStep[] = []

  /** aggiunge un passo: prima usa i soldi una tantum, poi quello che avanza ogni mese */
  function add(step: Pick<PlanStep, 'id' | 'kind' | 'title' | 'why' | 'to'>, gap: number, months?: (left: number) => number | null) {
    const used = Math.min(cash, gap)
    cash -= used
    const left = gap - used
    const done = left <= 0
    const need: number | null = done ? 0 : months ? months(left) : room > 0 ? Math.ceil(left / room) : null
    if (elapsed !== null) elapsed = need === null ? null : elapsed + need
    steps.push({ ...step, gap: left, monthly: done ? 0 : Math.max(0, room), months: need, until: elapsed === null ? null : shiftMonth(now, elapsed), done })
  }

  if (room <= 0)
    steps.push({
      id: 'perdita',
      kind: 'perdita',
      title: 'Smetti di spendere più di quanto entra',
      why: room < 0 ? `Ogni mese escono ${r(-room)} più di quanti ne entrano. Finché è così, qualsiasi altro piano regge poco.` : 'Entra esattamente quanto esce: basta un imprevisto per andare sotto.',
      gap: -room,
      monthly: 0,
      months: null,
      until: null,
      done: false,
      to: '/movimenti',
    })

  const monthCost = typ.expense
  const fund = em.fund
  if (monthCost > 0) {
    add(
      {
        id: 'cuscinetto',
        kind: 'cuscinetto',
        title: 'Metti da parte il primo mese di spese',
        why: `Hai ${r(fund)} da parte e ne spendi ${r(monthCost)} al mese: oggi un imprevisto finirebbe su carta o a debito.`,
        to: '/patrimonio',
      },
      Math.max(0, monthCost - fund) + spent,
    )
  }

  /** quando un debito finisce e la sua rata era già tra le spese, quei soldi si liberano per il passo dopo */
  const pays = (debtId: string) =>
    d.recurring.some((x) => x.active && x.debtId === debtId) || d.transactions.some((t) => t.debtId === debtId && t.date >= addDays(today(), -62))

  const open = dt.open.slice().sort((a, b) => b.debt.rate - a.debt.rate)
  const debtStep = (x: (typeof open)[number], kind: 'debito-caro' | 'debito') => {
    const rate = x.debt.rate.toLocaleString('it-IT')
    add(
      {
        id: `debito-${x.debt.id}`,
        kind,
        title: kind === 'debito-caro' ? `Chiudi ${x.debt.name}` : `Anticipa ${x.debt.name}`,
        why:
          kind === 'debito-caro'
            ? `Al ${rate}% ti costa ${r(x.status.monthlyInterest)} al mese di soli interessi: nessun investimento rende altrettanto con la stessa sicurezza.`
            : `Al ${rate}% restituirlo prima rende quasi quanto investire, ma senza rischi.`,
        to: `/debiti/${x.debt.id}`,
      },
      x.status.balance,
      (left) => payoff(left, x.debt.rate, x.debt.monthly + Math.max(0, room)).months,
    )
    if (pays(x.debt.id)) room += x.debt.monthly
  }
  for (const x of open.filter((o) => o.debt.rate >= expensiveRate)) debtStep(x, 'debito-caro')

  if (em.target > 0)
    add(
      {
        id: 'fondo',
        kind: 'fondo',
        title: `Completa il fondo emergenza (${em.targetMonths} mesi di spese)`,
        why: `L’obiettivo è ${r(em.target)}: è la rete che ti permette di non indebitarti quando succede qualcosa.`,
        to: '/patrimonio',
      },
      Math.max(0, em.target - Math.max(fund, monthCost)),
    )

  for (const x of open.filter((o) => o.debt.rate >= worthPrepayingRate && o.debt.rate < expensiveRate)) debtStep(x, 'debito')

  const goals = pots(d)
    .filter((p) => !p.isEmergency && (p.target ?? 0) > 0)
    .map((p) => ({ pot: p, g: goalStatus(d, p) }))
    .filter((x) => x.g.remaining > 0)
  if (goals.length) {
    const remaining = goals.reduce((s, x) => s + x.g.remaining, 0)
    const required = goals.reduce((s, x) => s + x.g.required, 0)
    add(
      {
        id: 'obiettivi',
        kind: 'obiettivi',
        title: goals.length === 1 ? `Riempi «${goals[0].pot.name}»` : 'Riempi i salvadanai',
        why: `Mancano ${r(remaining)}${required > Math.max(0, room) ? `: per le scadenze che hai dato servirebbero ${r(required)} al mese, più di quello che avanza` : ''}.`,
        to: '/patrimonio',
      },
      remaining,
    )
  }

  if (room > 0)
    steps.push({
      id: 'investi',
      kind: 'investi',
      title: 'Investi per il lungo periodo',
      why: `Con le basi a posto, ${r(room)} al mese possono lavorare per te invece di perdere valore con l’inflazione.`,
      gap: 0,
      monthly: room,
      months: null,
      until: null,
      done: false,
      to: '/patrimonio/investimenti',
    })

  return { steps, next: steps.find((s) => !s.done) ?? null, room: startRoom, income, idle: idleCash(d) }
}

// ---------- abbonamenti nascosti ----------

export interface Subscription {
  name: string
  monthly: number
  categoryId?: string
}

/** movimenti con la stessa nota e quasi la stessa cifra, mese dopo mese: sembrano abbonamenti non dichiarati */
export function detectSubscriptions(d: Data): Subscription[] {
  const from = addDays(today(), -190)
  const groups = new Map<string, { name: string; amounts: number[]; months: Set<string>; categoryId?: string }>()
  for (const t of d.transactions) {
    if (t.kind !== 'uscita' || t.date < from || t.recurringId || t.debtId || t.id.startsWith('g-')) continue
    const key = norm(t.note)
    if (key.length < 3 || key === norm(d.categories.find((c) => c.id === t.categoryId)?.name ?? '')) continue
    const g = groups.get(key) ?? { name: t.note, amounts: [], months: new Set<string>(), categoryId: t.categoryId }
    g.amounts.push(t.amount)
    g.months.add(monthOf(t.date))
    groups.set(key, g)
  }
  const out: Subscription[] = []
  for (const g of groups.values()) {
    if (g.months.size < 3 || g.amounts.length > g.months.size * 1.25) continue
    const avg = g.amounts.reduce((s, v) => s + v, 0) / g.amounts.length
    if (Math.max(...g.amounts) - Math.min(...g.amounts) > avg * 0.15) continue
    // affitto, bollette e simili sono necessità: qui interessa quello che si può togliere
    if (d.categories.find((c) => c.id === g.categoryId)?.group === 'necessita') continue
    out.push({ name: g.name, monthly: Math.round(avg), categoryId: g.categoryId })
  }
  return out.sort((a, b) => b.monthly - a.monthly)
}

// ---------- dove risparmiare ----------

export interface Opportunity {
  id: string
  title: string
  detail: string
  /** quanto vale al mese */
  monthly: number
  /** true: è quanto costa oggi, non quanto si risparmia per forza */
  cost: boolean
  to?: string
}

/** i posti dove conviene guardare, in ordine di quanto valgono: prima le voci grosse, poi le piccole abitudini */
export function savingOpportunities(d: Data): Opportunity[] {
  const typ = typical(d)
  const avg = categoryAverages(d, 3)
  const fixed = fixedByCategory(d)
  const ratios = incomeRatios(d)
  const name = (id: string) => d.categories.find((c) => c.id === id)
  const out: Opportunity[] = []

  if (ratios.known && ratios.housingShare > 0.3)
    out.push({
      id: 'casa',
      title: `La casa pesa il ${Math.round(ratios.housingShare * 100)}% delle entrate`,
      detail: `Sono ${r(ratios.housing)} al mese, ${r(ratios.housing - typ.income * 0.3)} sopra il 30% consigliato. Non si risolve con le piccole rinunce: contratto luce e gas, coinquilino, casa più piccola quando sarà il momento.`,
      monthly: Math.round(ratios.housing - typ.income * 0.3),
      cost: true,
    })

  const dt = debtTotals(d)
  if (dt.interest > 0)
    out.push({
      id: 'interessi',
      title: `Interessi sui debiti: ${r(dt.interest * 12)} l’anno`,
      detail: `Ogni mese ${r(dt.interest)} vanno solo in interessi${dt.worst ? `, soprattutto per ${dt.worst.debt.name}` : ''}. Chiudere prima il più caro è il risparmio più sicuro.`,
      monthly: dt.interest,
      cost: true,
      to: '/debiti',
    })

  // i desideri che pesano di più: un quarto in meno, sulla parte non fissa
  const wants = d.categories
    .filter((c) => c.group === 'desideri' && !c.archived)
    .map((c) => ({ c, usual: avg.get(c.id) ?? 0, variable: Math.max(0, (avg.get(c.id) ?? 0) - (fixed.get(c.id) ?? 0)) }))
    .filter((x) => x.variable >= 3000)
    .sort((a, b) => b.variable - a.variable)
    .slice(0, 3)
  for (const x of wants) {
    const cut = near5(x.variable * 0.25)
    if (cut >= 500)
      out.push({
        id: `taglio-${x.c.id}`,
        title: `${x.c.name}: un quarto in meno`,
        detail: `Di solito ${r(x.usual)} al mese. ${r(cut)} in meno al mese sono ${r(cut * 12)} in un anno.`,
        monthly: cut,
        cost: false,
      })
  }

  // abbonamenti dichiarati + quelli che si riconoscono dai movimenti
  const declared = d.recurring
    .filter((x) => x.active && x.kind === 'uscita' && x.categoryId && name(x.categoryId)?.group === 'desideri')
    .map((x) => ({ name: x.note || name(x.categoryId!)?.name || 'Abbonamento', monthly: monthlyEquivalent(x) }))
  const subs = [...declared, ...detectSubscriptions(d)]
  const subsMonthly = subs.reduce((s, x) => s + x.monthly, 0)
  if (subsMonthly >= 500)
    out.push({
      id: 'abbonamenti',
      title: `Abbonamenti e spese ripetute: ${r(subsMonthly * 12)} l’anno`,
      detail: `${subs.slice(0, 4).map((x) => `${x.name} ${r(x.monthly)}`).join(', ')}. Tieni solo quello che usi davvero.`,
      monthly: subsMonthly,
      cost: true,
      to: '/impostazioni/ricorrenti',
    })

  // quello che è cresciuto di recente rispetto ai mesi prima
  const month = monthOf(today())
  const lastMonth = monthTotals(d, shiftMonth(month, -1))
  const before = [2, 3, 4].map((i) => monthTotals(d, shiftMonth(month, -i))).filter((m) => m.count > 0)
  if (before.length >= 2) {
    const grown: { id: string; now: number; old: number }[] = []
    for (const [id, now] of lastMonth.byCategory) {
      const old = before.reduce((s, m) => s + (m.byCategory.get(id) ?? 0), 0) / before.length
      if (now - old >= 3000 && now >= old * 1.25 && name(id)?.group !== 'entrata') grown.push({ id, now, old: Math.round(old) })
    }
    grown.sort((a, b) => b.now - b.old - (a.now - a.old))
    for (const x of grown.slice(0, 2))
      out.push({
        id: `crescita-${x.id}`,
        title: `${name(x.id)?.name ?? 'Una categoria'} è salita di ${r(x.now - x.old)}`,
        detail: `Il mese scorso ${r(x.now)}, prima circa ${r(x.old)} al mese. È un caso o una nuova abitudine?`,
        monthly: x.now - x.old,
        cost: false,
      })
  }

  // piccole spese molto frequenti: pesano più di quanto sembra
  const from = addDays(today(), -92)
  const counts = new Map<string, { n: number; total: number }>()
  for (const t of d.transactions) {
    if (t.kind !== 'uscita' || t.date < from || !t.categoryId || name(t.categoryId)?.group !== 'desideri') continue
    const c = counts.get(t.categoryId) ?? { n: 0, total: 0 }
    c.n++
    c.total += t.amount
    counts.set(t.categoryId, c)
  }
  for (const [id, c] of counts) {
    const perMonth = c.n / 3
    const ticket = c.total / c.n
    if (perMonth >= 8 && ticket <= 1500)
      out.push({
        id: `frequenti-${id}`,
        title: `${name(id)?.name}: ${Math.round(perMonth)} volte al mese`,
        detail: `In media ${eur(Math.round(ticket))} l’una. Una volta in meno a settimana sono ${r(ticket * 4)} al mese, ${r(ticket * 52)} in un anno.`,
        monthly: Math.round(ticket * 4),
        cost: false,
      })
  }

  return out.sort((a, b) => b.monthly - a.monthly).slice(0, 6)
}

// ---------- cosa succede se... ----------

export interface ScenarioInput {
  /** entrate in più al mese */
  moreIncome?: number
  /** spese in meno al mese */
  lessExpense?: number
  /** spese in più al mese */
  moreExpense?: number
  /** soldi che arrivano una volta sola */
  cashIn?: number
  /** spesa una tantum */
  cashOut?: number
}

export function scenario(d: Data, input: ScenarioInput) {
  const delta = (input.moreIncome ?? 0) + (input.lessExpense ?? 0) - (input.moreExpense ?? 0)
  const cash = (input.cashIn ?? 0) - (input.cashOut ?? 0)
  const before = moneyPlan(d)
  const after = moneyPlan(d, { monthly: delta, cash })
  const typ = typical(d)
  const incomeAfter = typ.income + (input.moreIncome ?? 0)
  const rate = (room: number, income: number) => (income > 0 ? room / income : 0)
  const byId = new Map(after.steps.map((s) => [s.id, s]))
  return {
    delta,
    cash,
    yearly: delta * 12,
    roomBefore: before.room,
    roomAfter: after.room,
    rateBefore: rate(before.room, typ.income),
    rateAfter: rate(after.room, incomeAfter),
    /** quando finisce ogni passo del piano, prima e dopo */
    steps: before.steps
      .filter((s) => !s.done && s.kind !== 'investi' && s.kind !== 'perdita')
      .map((s) => ({ title: s.title, before: s.until, after: byId.get(s.id)?.until ?? null, monthsBefore: s.months, monthsAfter: byId.get(s.id)?.months ?? null })),
    nextAfter: after.next,
  }
}

// ---------- debiti: l'ordine giusto ----------

/** i debiti dal più caro, con quanto si guadagna aggiungendo qualcosa alla rata */
export function debtPlan(d: Data, extra?: number) {
  const dt = debtTotals(d)
  const add = extra ?? Math.max(0, typical(d).surplus)
  const rows = dt.open
    .slice()
    .sort((a, b) => b.debt.rate - a.debt.rate)
    .map(({ debt }, i) => {
      const status = debtStatus(d, debt)
      const faster = payoff(status.balance, debt.rate, debt.monthly + (i === 0 ? add : 0))
      return {
        debt,
        status,
        faster,
        monthsSaved: status.monthsLeft !== null && faster.months !== null ? status.monthsLeft - faster.months : null,
        interestSaved: status.monthsLeft !== null ? Math.max(0, status.totalInterest - faster.interest) : null,
      }
    })
  return { rows, extra: add, balance: dt.balance, monthly: dt.monthly, interest: dt.interest }
}

// ---------- andamento delle spese ----------

/** le categorie in ordine di spesa, negli ultimi mesi chiusi, con la tendenza */
export function categoryTrend(d: Data, months = 6) {
  const now = monthOf(today())
  const list = Array.from({ length: months }, (_, i) => monthTotals(d, shiftMonth(now, -(i + 1)))).filter((m) => m.count > 0)
  if (!list.length) return []
  const half = Math.max(1, Math.floor(list.length / 2))
  const recent = list.slice(0, half)
  const older = list.slice(half)
  const mean = (arr: typeof list, id: string) => (arr.length ? arr.reduce((s, m) => s + (m.byCategory.get(id) ?? 0), 0) / arr.length : 0)
  return d.categories
    .filter((c) => c.group !== 'entrata')
    .map((c) => ({ name: c.name, group: c.group, avg: Math.round(mean(list, c.id)), recent: Math.round(mean(recent, c.id)), older: Math.round(mean(older, c.id)) }))
    .filter((x) => x.avg > 0)
    .sort((a, b) => b.avg - a.avg)
}

// ---------- obiettivi ----------

export function goalTiming(d: Data) {
  const now = monthOf(today())
  return pots(d).map((pot) => {
    const g = goalStatus(d, pot)
    return { pot, ...g, until: g.eta !== null ? shiftMonth(now, Math.ceil(g.eta)) : null }
  })
}

// ---------- calcolatrice ----------

/** fa i conti che l'AI non deve fare a mente: + − × ÷ parentesi e percentuali. Nessun eval: si legge carattere per carattere */
export function calculate(expression: string): number {
  const src = expression
    .replace(/\s+/g, '')
    .replace(/[×x]/gi, '*')
    .replace(/[÷:]/g, '/')
    .replace(/−/g, '-')
    .replace(/€|euro/gi, '')
    // 1.200,50 e 1200,5 all'italiana
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
    .replace(/,/g, '.')
  let i = 0
  const number = () => {
    const start = i
    while (i < src.length && /[\d.]/.test(src[i])) i++
    if (start === i) throw new Error('Espressione non valida')
    return Number(src.slice(start, i))
  }
  const factor = (): number => {
    if (src[i] === '-') {
      i++
      return -factor()
    }
    if (src[i] === '(') {
      i++
      const v = expr()
      if (src[i] !== ')') throw new Error('Parentesi non chiusa')
      i++
      return percent(v)
    }
    return percent(number())
  }
  const percent = (v: number) => {
    if (src[i] === '%') {
      i++
      return v / 100
    }
    return v
  }
  const term = (): number => {
    let v = factor()
    while (src[i] === '*' || src[i] === '/') {
      const op = src[i++]
      const w = factor()
      v = op === '*' ? v * w : v / w
    }
    return v
  }
  function expr(): number {
    let v = term()
    while (src[i] === '+' || src[i] === '-') {
      const op = src[i++]
      const w = term()
      v = op === '+' ? v + w : v - w
    }
    return v
  }
  const result = expr()
  if (i !== src.length || !Number.isFinite(result)) throw new Error('Espressione non valida')
  return Math.round(result * 100) / 100
}

import type { Holding, HoldingKind, InvestTargets, Trade, TradeKind, Transaction, Valuation } from './db'
import { addDays, addMonths, daysBetween, toDay, today } from './dates'

// Tutti i conti sugli investimenti, senza database e senza rete: entrano operazioni, valori scritti a mano e prezzi.
// Regola che comanda tutto (scelta del proprietario, dicembre 2026): gli investimenti stanno fuori dal mese. finance.ts,
// advisor.ts, budgetPlan.ts e aiContext.ts non devono mai importare questo file, e una prova lo controlla.

/** l'ultimo prezzo conosciuto di una quotazione */
export interface Price {
  symbol: string
  /** prezzo di una quota in euro */
  eur: number
  /** prezzo nella valuta della borsa */
  native: number
  currency: string
  /** variazione dell'ultima giornata: 0.012 = +1,2% */
  change: number | null
  /** quando è stato fatto quel prezzo in borsa (ISO) */
  at: string
}

/** la chiusura di ogni giorno (o settimana) in euro, dalla più vecchia */
export type History = [day: string, eur: number][]

export interface PortfolioData {
  holdings: Holding[]
  trades: Trade[]
  valuations: Valuation[]
  prices: Record<string, Price>
  histories: Record<string, History>
}

export type ValueSource = 'prezzo' | 'mano' | 'costo'

export interface Position {
  holding: Holding
  /** dalla più recente */
  trades: Trade[]
  byQuantity: boolean
  quantity: number
  /** quanto hai pagato quello che hai ancora, commissioni comprese */
  cost: number
  value: number
  /** da dove viene il valore: prezzo di borsa, scritto a mano, oppure (se non c'è altro) quanto l'hai pagato */
  source: ValueSource
  /** il giorno a cui si riferisce il valore */
  valueDate: string | null
  price: Price | null
  /** prezzo medio di carico di una quota, in euro */
  average: number | null
  /** valore − costo: il guadagno «sulla carta» */
  paper: number
  /** guadagno delle vendite già fatte */
  realized: number
  /** dividendi, cedole e interessi */
  income: number
  /** bolli e spese non legati a un acquisto o a una vendita */
  costs: number
  /** tutto insieme: sulla carta + vendite + dividendi − spese */
  total: number
  /** quanto è cambiato il valore nell'ultima giornata di borsa */
  dayChange: number | null
  /** venduto del tutto */
  closed: boolean
}

export interface Portfolio {
  open: Position[]
  closed: Position[]
  value: number
  cost: number
  paper: number
  realized: number
  income: number
  costs: number
  total: number
  dayChange: number | null
}

const quoteKinds: HoldingKind[] = ['etf', 'azioni', 'fondi', 'crypto']

export const quotedByDefault = (kind: HoldingKind) => quoteKinds.includes(kind)

/** si conta in quote? Chi ha un prezzo di borsa sempre */
export function usesQuantity(h: Pick<Holding, 'byQuantity' | 'symbol' | 'quantity'>) {
  return Boolean(h.symbol) || (h.byQuantity ?? Boolean(h.quantity))
}

const kindOrder: Record<TradeKind, number> = { acquisto: 0, dividendo: 1, cedola: 1, commissione: 1, vendita: 2 }

/** le quote sono numeri con la virgola: sotto questa soglia è solo un errore di arrotondamento */
const tiny = 1e-8

interface State {
  quantity: number
  cost: number
  realized: number
  income: number
  costs: number
  /** quanto vale secondo l'ultimo valore scritto a mano, più quello che è entrato e meno quello che è uscito dopo */
  manual: number
  manualDate: string | null
}

type Event = { day: string; order: number; at: string; trade?: Trade; valuation?: Valuation }

function eventsOf(trades: Trade[], valuations: Valuation[]): Event[] {
  const events: Event[] = [
    ...trades.map((trade) => ({ day: trade.date, order: kindOrder[trade.kind], at: trade.createdAt, trade })),
    // un valore senza ora (vecchia sezione) comprende già le operazioni di quel giorno
    ...valuations.map((valuation) => ({ day: valuation.date, order: 3, at: valuation.at ?? '9', valuation })),
  ]
  return events.sort((a, b) => {
    if (a.day !== b.day) return a.day < b.day ? -1 : 1
    // tra un'operazione e un valore scritto a mano dello stesso giorno conta quale è stato segnato prima
    if (Boolean(a.valuation) !== Boolean(b.valuation)) return a.at < b.at ? -1 : 1
    return a.order - b.order || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)
  })
}

/** ripercorre le operazioni una per una fino a un certo giorno (compreso) */
function replay(events: Event[], until: string): State {
  const s: State = { quantity: 0, cost: 0, realized: 0, income: 0, costs: 0, manual: 0, manualDate: null }
  for (const e of events) {
    if (e.day > until) break
    if (e.valuation) {
      s.manual = e.valuation.value
      s.manualDate = e.day
      continue
    }
    const t = e.trade!
    const fee = t.fee ?? 0
    if (t.kind === 'acquisto') {
      s.quantity += t.quantity ?? 0
      s.cost += t.amount + fee
      s.manual += t.amount
    } else if (t.kind === 'vendita') {
      const part = soldPart(s, t)
      const removed = Math.round(s.cost * part)
      s.realized += t.amount - fee - removed
      s.cost -= removed
      s.manual -= Math.round(s.manual * part)
      s.quantity = part === 1 ? 0 : Math.max(0, s.quantity - (t.quantity ?? 0))
      if (s.quantity < tiny) s.quantity = 0
    } else if (t.kind === 'commissione') {
      s.costs += t.amount
    } else {
      s.income += t.amount - fee
    }
  }
  return s
}

/** che parte di quello che avevi se ne va con questa vendita (1 = tutto) */
function soldPart(s: State, t: Trade) {
  if (t.all) return 1
  if (t.quantity) return s.quantity - t.quantity < tiny ? 1 : t.quantity / s.quantity
  return s.manual > 0 ? Math.min(1, t.amount / s.manual) : 1
}

const groupBy = <T extends { holdingId: string }>(rows: T[]) => {
  const out = new Map<string, T[]>()
  for (const r of rows) {
    const list = out.get(r.holdingId)
    if (list) list.push(r)
    else out.set(r.holdingId, [r])
  }
  return out
}

/** quante quote avevi in un certo giorno, senza contare un'operazione che stai modificando */
export function quantityOn(trades: Trade[], day: string, exceptId?: string) {
  return replay(eventsOf(trades.filter((t) => t.id !== exceptId), []), day).quantity
}

function position(h: Holding, trades: Trade[], valuations: Valuation[], price: Price | undefined, until: string): Position {
  const s = replay(eventsOf(trades, valuations), until)
  const byQuantity = usesQuantity(h)
  const priceDay = price ? toDay(new Date(price.at)) : null
  // vince il più recente: se il prezzo automatico si è fermato, un valore scritto a mano dopo conta di più
  const usePrice = Boolean(price && byQuantity && s.quantity > 0 && (!s.manualDate || priceDay! >= s.manualDate))
  const value = usePrice ? Math.round(s.quantity * price!.eur * 100) : s.manual
  const paper = value - s.cost
  // «Oggi» è solo oggi: il prezzo di ieri di una borsa ancora chiusa e le quote comprate oggi non contano
  const change = usePrice && priceDay === until ? price!.change : null
  const kept = change === null ? 0 : Math.min(s.quantity, quantityOn(trades, addDays(until, -1)))
  return {
    holding: h,
    trades: [...trades].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1)),
    byQuantity,
    quantity: s.quantity,
    cost: s.cost,
    value,
    source: usePrice ? 'prezzo' : s.manualDate ? 'mano' : 'costo',
    valueDate: usePrice ? priceDay : s.manualDate,
    price: price ?? null,
    average: byQuantity && s.quantity > 0 ? s.cost / 100 / s.quantity : null,
    paper,
    realized: s.realized,
    income: s.income,
    costs: s.costs,
    total: paper + s.realized + s.income - s.costs,
    dayChange: change === null ? null : Math.round(kept * price!.eur * 100 * (1 - 1 / (1 + change))),
    closed: trades.some((t) => t.kind === 'vendita') && s.cost === 0 && value === 0,
  }
}

const sum = (list: Position[], key: 'value' | 'cost' | 'paper' | 'realized' | 'income' | 'costs' | 'total') => list.reduce((a, p) => a + p[key], 0)

export function portfolio(d: PortfolioData, until = today()): Portfolio {
  const trades = groupBy(d.trades)
  const valuations = groupBy(d.valuations)
  const all = d.holdings.map((h) => position(h, trades.get(h.id) ?? [], valuations.get(h.id) ?? [], h.symbol ? d.prices[h.symbol] : undefined, until))
  const open = all.filter((p) => !p.closed).sort((a, b) => b.value - a.value || a.holding.name.localeCompare(b.holding.name))
  const moved = open.filter((p) => p.dayChange !== null)
  return {
    open,
    closed: all.filter((p) => p.closed).sort((a, b) => a.holding.name.localeCompare(b.holding.name)),
    value: sum(all, 'value'),
    cost: sum(all, 'cost'),
    paper: sum(all, 'paper'),
    realized: sum(all, 'realized'),
    income: sum(all, 'income'),
    costs: sum(all, 'costs'),
    total: sum(all, 'total'),
    dayChange: moved.length ? moved.reduce((a, p) => a + p.dayChange!, 0) : null,
  }
}

// ---------- rendimento che tiene conto delle date ----------

export interface Return {
  /** 0.07 = +7%: all'anno se `yearly`, altrimenti in tutto il periodo */
  rate: number
  yearly: boolean
  since: string
}

/**
 * Rendimento pesato per i soldi versati e per quando (lo stesso di XIRR in Excel). Sotto l'anno non si annualizza:
 * +3% in un mese diventerebbe un +43% all'anno che non vuol dire niente.
 */
export function moneyReturn(positions: Position[], until = today()): Return | null {
  const flows: { day: string; amount: number }[] = []
  for (const p of positions) {
    for (const t of p.trades) {
      if (t.date > until) continue
      const fee = t.fee ?? 0
      const amount = t.kind === 'acquisto' ? -(t.amount + fee) : t.kind === 'commissione' ? -t.amount : t.amount - fee
      if (amount) flows.push({ day: t.date, amount })
    }
  }
  if (!flows.length) return null
  const since = flows.reduce((min, f) => (f.day < min ? f.day : min), flows[0].day)
  // con tutto venduto il periodo finisce con l'ultima operazione, non oggi
  const value = positions.reduce((a, p) => a + p.value, 0)
  const end = value > 0 ? until : flows.reduce((max, f) => (f.day > max ? f.day : max), since)
  if (value > 0) flows.push({ day: until, amount: value })
  const span = daysBetween(since, end)
  if (span < 1 || !flows.some((f) => f.amount > 0) || !flows.some((f) => f.amount < 0)) return null
  const yearly = span >= 365
  const unit = yearly ? 365 : span
  const points = flows.map((f) => ({ t: daysBetween(since, f.day) / unit, amount: f.amount }))
  const worth = (rate: number) => points.reduce((a, p) => a + p.amount / (1 + rate) ** p.t, 0)

  let low = -0.9999
  let high = 1
  while (worth(low) * worth(high) > 0 && high < 1e4) high *= 4
  if (worth(low) * worth(high) > 0) return null
  const start = Math.sign(worth(low))
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2
    if (Math.sign(worth(mid)) === start) low = mid
    else high = mid
  }
  return { rate: (low + high) / 2, yearly, since }
}

// ---------- andamento nel tempo ----------

export type RangeId = '1m' | '6m' | '1a' | 'tutto'

export interface TrendPoint {
  day: string
  value: number
  /** quanto avevi pagato quello che possedevi quel giorno */
  cost: number
}

export function firstDay(d: Pick<PortfolioData, 'trades' | 'valuations'>) {
  return [...d.trades, ...d.valuations].reduce<string | null>((min, r) => (min === null || r.date < min ? r.date : min), null)
}

/** l'ultimo prezzo fino a quel giorno; niente se la storia comincia dopo */
export function priceOn(history: History | undefined, day: string): number | null {
  if (!history?.length || history[0][0] > day) return null
  let low = 0
  let high = history.length - 1
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (history[mid][0] <= day) low = mid
    else high = mid - 1
  }
  return history[low][1]
}

/**
 * Quante quote si comprano con quei soldi (centesimi) a quel prezzo (euro).
 * I decimali bastano a tornare all'importo entro un centesimo: 4 per un ETF da 130 €, 7 per un bitcoin.
 */
export function sharesFor(cents: number | null, price: number | null): number | null {
  if (!cents || !price || cents < 0 || price < 0) return null
  const digits = Math.min(8, Math.max(2, Math.round(Math.log10(price * 100))))
  return Number((cents / 100 / price).toFixed(digits)) || null
}

/**
 * Valore e soldi versati nei giorni passati. L'ultimo punto è il valore di oggi, lo stesso scritto in cima alla pagina.
 * Dove non c'è la storia dei prezzi vale l'ultimo valore scritto a mano, o quanto si è pagato.
 */
export function trend(d: PortfolioData, range: RangeId, now = today(), steps = 60): TrendPoint[] {
  const first = firstDay(d)
  if (!first || first >= now) return []
  const wanted = range === '1m' ? addMonths(now, -1) : range === '6m' ? addMonths(now, -6) : range === '1a' ? addMonths(now, -12) : first
  const from = wanted < first ? first : wanted
  const days = daysBetween(from, now)
  const count = Math.min(steps, days)
  const trades = groupBy(d.trades)
  const valuations = groupBy(d.valuations)
  const rows = d.holdings.map((h) => ({
    history: h.symbol ? d.histories[h.symbol] : undefined,
    byQuantity: usesQuantity(h),
    events: eventsOf(trades.get(h.id) ?? [], valuations.get(h.id) ?? []),
  }))
  const out: TrendPoint[] = []
  for (let i = 0; i < count; i++) {
    const day = addDays(from, Math.round((days * i) / count))
    let value = 0
    let cost = 0
    for (const r of rows) {
      const s = replay(r.events, day)
      const price = r.byQuantity && s.quantity > 0 ? priceOn(r.history, day) : null
      value += price === null ? s.manual : Math.round(s.quantity * price * 100)
      cost += s.cost
    }
    out.push({ day, value, cost })
  }
  const last = portfolio(d, now)
  return [...out, { day: now, value: last.value, cost: last.cost }]
}

// ---------- composizione e obiettivi ----------

export interface Slice {
  /** il tipo di investimento o l'id del titolo */
  key: string
  value: number
  /** parte del totale, da 0 a 1 */
  weight: number
  /** quella che vorresti, da 0 a 1; null se non l'hai scritta */
  target: number | null
  /** quanto c'è in più (positivo) o in meno rispetto a quella parte, in centesimi */
  gap: number | null
}

export function composition(p: Portfolio, by: keyof InvestTargets, targets: InvestTargets): Slice[] {
  const values = new Map<string, number>()
  for (const x of p.open) {
    const key = by === 'tipo' ? x.holding.kind : x.holding.id
    values.set(key, (values.get(key) ?? 0) + x.value)
  }
  const wanted = targets[by] ?? {}
  // un tipo che vorresti ma non hai ancora si vede lo stesso; un titolo eliminato o venduto no
  if (by === 'tipo') for (const key of Object.keys(wanted)) if (wanted[key] > 0 && !values.has(key)) values.set(key, 0)
  return [...values]
    .map(([key, value]) => {
      const target = wanted[key] === undefined ? null : wanted[key] / 100
      return { key, value, weight: p.value > 0 ? value / p.value : 0, target, gap: target === null ? null : value - Math.round(p.value * target) }
    })
    .sort((a, b) => b.value - a.value || (b.target ?? 0) - (a.target ?? 0))
}

// ---------- chi arriva dalla vecchia sezione ----------

/**
 * Prima gli acquisti erano movimenti del mese e il capitale iniziale un numero nella scheda. Si leggono come operazioni
 * senza riscriverli: i movimenti restano dov'erano, e due dispositivi non creano doppioni.
 */
export function withOldData(holdings: Holding[], trades: Trade[], valuations: Valuation[], old: Transaction[]): Pick<PortfolioData, 'holdings' | 'trades' | 'valuations'> {
  const moreTrades: Trade[] = []
  const moreValuations: Valuation[] = []
  const known = new Set(holdings.map((h) => h.id))
  const moved = old.filter((t) => t.holdingId && known.has(t.holdingId) && (t.kind === 'investimento' || t.kind === 'disinvestimento'))
  for (const t of moved) {
    moreTrades.push({
      id: `${oldPrefix}${t.id}`,
      holdingId: t.holdingId!,
      kind: t.kind === 'investimento' ? 'acquisto' : 'vendita',
      date: t.date,
      amount: t.amount,
      quantity: t.quantity ? Math.abs(t.quantity) : undefined,
      note: t.note || undefined,
      createdAt: t.createdAt,
    })
  }
  for (const h of holdings) {
    if (!h.initialInvested && !h.quantity) continue
    const mine = moreTrades.filter((t) => t.holdingId === h.id)
    const bought = mine.reduce((a, t) => a + (t.kind === 'acquisto' ? 1 : -1) * (t.quantity ?? 0), 0)
    const start = Math.max(0, (h.quantity ?? 0) - bought)
    if (h.initialInvested || start > tiny) {
      const created = toDay(new Date(h.createdAt))
      const first = mine.reduce((min, t) => (t.date < min ? t.date : min), created)
      moreTrades.push({
        id: `${oldPrefix}${h.id}`,
        holdingId: h.id,
        kind: 'acquisto',
        date: first,
        amount: h.initialInvested,
        quantity: start > tiny ? start : undefined,
        createdAt: '2000',
      })
    }
    const day = toDay(new Date(h.valueUpdatedAt))
    if (h.currentValue && !valuations.some((v) => v.holdingId === h.id && v.date >= day)) {
      moreValuations.push({ id: `${oldPrefix}${h.id}`, holdingId: h.id, date: day, value: h.currentValue, at: h.valueUpdatedAt })
    }
  }
  return { holdings, trades: [...trades, ...moreTrades], valuations: [...valuations, ...moreValuations] }
}

const oldPrefix = 'vecchio-'

/** viene dalla vecchia sezione: si vede ma non si modifica da qui */
export const isOld = (t: Pick<Trade, 'id'>) => t.id.startsWith(oldPrefix)

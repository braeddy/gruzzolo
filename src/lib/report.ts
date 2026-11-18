import type { CategoryGroup, GroupCategory, MonthGoal, Transaction } from './db'
import { groupCategories, type GroupState } from './groups'
import { addDays, daysBetween, daysInMonth, endOfMonth, fullDate, monthOf, shiftMonth, today } from './dates'
import { eur } from './money'
import { balances, chosenBudget, debtStatus, monthSaved, monthSpending, monthTotals, monthlyEquivalent, split503020, typical, type Data } from './finance'

// I resoconti del mese e dell'anno: tutti i numeri si calcolano qui, così la pagina, il PDF e l'AI dicono le stesse cose.
// Niente saldi dei conti: si ragiona su quello che è entrato e uscito (come nel resto dell'app).

export interface CatLine {
  id: string
  name: string
  emoji: string
  group: CategoryGroup | 'altro'
  amount: number
  /** media dei 3 mesi prima con movimenti (0 se non ce ne sono) */
  usual: number
}

export interface BigSpend {
  id: string
  note: string
  emoji: string
  category: string
  amount: number
  date: string
  /** grossa e rara: non va presa come abitudine */
  rare: boolean
}

export interface PotLine {
  name: string
  emoji: string
  /** quanto c'era a fine periodo (somma dei movimenti fino a lì) */
  balance: number
  target: number
}

export interface DebtLine {
  name: string
  /** rate pagate nel periodo */
  paid: number
  /** di cui interessi */
  interest: number
  /** quanto mancava a fine periodo */
  balance: number
  /** quanto mancava a inizio periodo */
  before: number
}

export interface GoalCheck {
  goal: MonthGoal
  text: string
  /** quanto è andata: speso nella categoria o messo da parte */
  actual: number
  done: boolean
}

/** una cosa da fare nel mese dopo, con la cifra: si controlla da sola nel resoconto successivo */
export function goalText(d: Pick<Data, 'categories'>, g: MonthGoal) {
  if (g.kind === 'risparmio') return `Mettere da parte almeno ${euro(g.amount)}`
  const c = d.categories.find((x) => x.id === g.categoryId)
  return `${c ? c.name : 'Questa categoria'}: al massimo ${euro(g.limit)}`
}

const euro = (cents: number) => `${Math.round(cents / 100).toLocaleString('it-IT')} €`
const down10 = (cents: number) => Math.max(1000, Math.floor(cents / 1000) * 1000)

const isFixed = (x: Transaction) => !!x.recurringId || !!x.debtId

function catInfo(d: Data, id: string) {
  const c = d.categories.find((x) => x.id === id)
  return c ? { name: c.name, emoji: c.emoji, group: c.group } : { name: 'Senza categoria', emoji: '📦', group: 'altro' as const }
}

/** i dati come erano alla fine di quel giorno: per i salvadanai e i debiti dei periodi passati */
const until = (d: Data, day: string): Data => ({ ...d, transactions: d.transactions.filter((t) => t.date <= day) })

function potLines(d: Data, day: string): PotLine[] {
  const bal = balances(until(d, day))
  return d.accounts
    .filter((a) => !a.archived && (a.kind === 'salvadanaio' || a.kind === 'risparmio') && (a.target ?? 0) > 0)
    .map((a) => ({ name: a.name, emoji: a.emoji, balance: Math.max(0, bal.get(a.id) ?? 0), target: a.target ?? 0 }))
}

function debtLines(d: Data, from: string, to: string): DebtLine[] {
  const before = until(d, addDays(from, -1))
  const after = until(d, to)
  return d.debts
    .filter((x) => !x.archived)
    .map((x) => {
      const a = debtStatus(before, x)
      const b = debtStatus(after, x)
      const paid = d.transactions.filter((t) => t.debtId === x.id && t.kind === 'uscita' && t.date >= from && t.date <= to).reduce((s, t) => s + t.amount, 0)
      return { name: x.name, paid, interest: Math.max(0, b.interestPaid - a.interestPaid), balance: b.balance, before: a.balance }
    })
    .filter((x) => x.paid > 0 || x.balance > 0)
}

function topSpends(d: Data, spends: Transaction[], n: number): BigSpend[] {
  const rare = Math.max(5000, typical(d).variable * 0.25)
  return spends
    .filter((x) => !isFixed(x))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n)
    .map((x) => {
      const c = catInfo(d, x.categoryId ?? '')
      return { id: x.id, note: x.note || c.name, emoji: c.emoji, category: c.name, amount: x.amount, date: x.date, rare: x.amount >= rare }
    })
}

/** quanto si spende di solito per categoria: media dei 3 mesi prima con almeno un movimento */
function usualByCategory(d: Data, month: string) {
  const months = Array.from({ length: 6 }, (_, i) => monthTotals(d, shiftMonth(month, -(i + 1))))
    .filter((m) => m.count > 0)
    .slice(0, 3)
  const out = new Map<string, number>()
  for (const m of months) for (const [id, v] of m.byCategory) out.set(id, (out.get(id) ?? 0) + v / months.length)
  return { usual: out, months: months.length }
}

/** una voce è davvero diversa dal solito se cambia di almeno 20 € e del 15% */
export const notable = (x: Pick<CatLine, 'amount' | 'usual'>) => Math.abs(x.amount - x.usual) >= 2000 && (x.usual === 0 || Math.abs(x.amount - x.usual) / x.usual >= 0.15)

export interface MonthReport {
  month: string
  current: boolean
  empty: boolean
  income: number
  expense: number
  /** entrate − uscite */
  saved: number
  rate: number
  prevExpense: number
  budget: { amount: number; chosen: boolean } | null
  /** uscite fisse (spese programmate e rate) e quelle su cui si può decidere */
  fixed: number
  flexible: number
  /** dove sono andati i soldi, dalla voce più grossa */
  categories: CatLine[]
  /** quanti mesi ci sono dietro «il solito» (0 = primo mese) */
  usualMonths: number
  /** spese di tutti i giorni accumulate giorno per giorno (fino a oggi, nel mese in corso) */
  daily: number[]
  days: number
  /** il budget per le spese di tutti i giorni: budget − spese fisse (null senza budget) */
  dailyBudget: number | null
  split: { income: number; needs: number; wants: number; saved: number }
  top: BigSpend[]
  /** messi da parte nei salvadanai (al netto di quello che si è tolto) */
  setAside: number
  pots: PotLine[]
  debts: DebtLine[]
  /** la tua parte delle spese con gli amici */
  withFriends: number
  /** spese fisse nuove, aggiunte in questo mese */
  newFixed: { name: string; monthly: number }[]
  /** l'obiettivo che ti eri dato il mese prima, e com'è andata */
  check: GoalCheck | null
  /** la proposta per il mese dopo */
  suggestion: MonthGoal | null
}

export function monthReport(d: Data, month: string): MonthReport {
  const t = monthTotals(d, month)
  const current = month === monthOf(today())
  const days = daysInMonth(month)
  const spends = d.transactions.filter((x) => x.kind === 'uscita' && monthOf(x.date) === month)
  const fixed = spends.filter(isFixed).reduce((s, x) => s + x.amount, 0)
  const { usual, months: usualMonths } = usualByCategory(d, month)

  const ids = new Set([...t.byCategory.keys()])
  const categories = [...ids]
    .map((id) => ({ id, ...catInfo(d, id), amount: t.byCategory.get(id) ?? 0, usual: Math.round(usual.get(id) ?? 0) }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount)

  // spese di tutti i giorni, giorno per giorno
  const lastDay = current ? Number(today().slice(8)) : days
  const perDay = Array.from({ length: days }, () => 0)
  for (const x of spends) if (!isFixed(x)) perDay[Number(x.date.slice(8)) - 1] += x.amount
  const daily: number[] = []
  let run = 0
  for (let i = 0; i < lastDay; i++) daily.push((run += perDay[i]))

  const spending = monthSpending(d, month)
  const budget = spending.limit
  const fixedPlanned = Math.max(fixed, fixed + (current ? spending.flow.fixedToCome : 0))

  const prevPlan = d.settings.monthPlans?.[shiftMonth(month, -1)]?.goal ?? null
  return {
    month,
    current,
    empty: t.count === 0,
    income: t.income,
    expense: t.expense,
    saved: t.income - t.expense,
    rate: t.income > 0 ? (t.income - t.expense) / t.income : 0,
    prevExpense: monthTotals(d, shiftMonth(month, -1)).expense,
    budget,
    fixed,
    flexible: t.expense - fixed,
    categories,
    usualMonths,
    daily,
    days,
    dailyBudget: budget ? Math.max(0, budget.amount - fixedPlanned) : null,
    split: split503020(d, month),
    top: topSpends(d, spends, 5),
    setAside: monthSaved(d, month).saved,
    pots: potLines(d, current ? today() : endOfMonth(month)),
    debts: debtLines(d, `${month}-01`, current ? today() : endOfMonth(month)),
    withFriends: spends.filter((x) => x.id.startsWith('g-')).reduce((s, x) => s + x.amount, 0),
    newFixed: d.recurring
      .filter((r) => r.kind === 'uscita' && r.active && monthOf(r.createdAt.slice(0, 10)) === month)
      .map((r) => ({ name: r.note || catInfo(d, r.categoryId ?? '').name, monthly: monthlyEquivalent(r) })),
    check: prevPlan ? checkGoal(d, prevPlan, month) : null,
    suggestion: suggestGoal(categories, t.income, t.expense),
  }
}

/** com'è andato l'obiettivo che ti eri dato per questo mese */
export function checkGoal(d: Data, goal: MonthGoal, month: string): GoalCheck {
  const actual = goal.kind === 'risparmio' ? monthSaved(d, month).saved : (monthTotals(d, month).byCategory.get(goal.categoryId) ?? 0)
  const done = goal.kind === 'risparmio' ? actual >= goal.amount : actual <= goal.limit
  return { goal, text: goalText(d, goal), actual, done }
}

/**
 * Una sola cosa per il mese dopo. Prima i desideri cresciuti più del solito (si torna al solito, arrotondato in giù a 10 €),
 * poi il desiderio più grosso (−10%); senza desideri, mettere da parte il 20% di quello che entra.
 */
export function suggestGoal(categories: CatLine[], income: number, expense: number): MonthGoal | null {
  const wants = categories.filter((c) => c.group === 'desideri' && c.amount >= 3000)
  const grown = wants.filter((c) => c.usual > 0 && c.amount > c.usual && notable(c)).sort((a, b) => b.amount - b.usual - (a.amount - a.usual))[0]
  if (grown) return { kind: 'categoria', categoryId: grown.id, limit: down10(grown.usual) }
  const biggest = wants[0]
  if (biggest) return { kind: 'categoria', categoryId: biggest.id, limit: down10(biggest.amount * 0.9) }
  if (income > 0 && expense < income) return { kind: 'risparmio', amount: down10(income * 0.2) }
  return null
}

// ---------- l'anno ----------

export interface YearMonth {
  month: string
  income: number
  expense: number
  saved: number
  budget: number | null
}

export interface YearReport {
  year: string
  /** solo i mesi fino a quello in corso */
  months: YearMonth[]
  income: number
  expense: number
  saved: number
  rate: number
  categories: CatLine[]
  split: { income: number; needs: number; wants: number; saved: number }
  fixed: number
  flexible: number
  best: YearMonth | null
  worst: YearMonth | null
  top: BigSpend[]
  /** spese fisse attive, con quanto costano in un anno */
  yearlyFixed: { name: string; yearly: number }[]
  setAside: number
  pots: PotLine[]
  debts: DebtLine[]
  withFriends: number
  /** obiettivi mensili: quanti raggiunti su quanti */
  goals: { done: number; total: number }
  empty: boolean
}

export function yearReport(d: Data, year: string): YearReport {
  const now = monthOf(today())
  const months: YearMonth[] = []
  for (let i = 1; i <= 12; i++) {
    const m = `${year}-${String(i).padStart(2, '0')}`
    if (m > now) break
    const t = monthTotals(d, m)
    const plan = chosenBudget(d)
    months.push({ month: m, income: t.income, expense: t.expense, saved: t.income - t.expense, budget: plan && plan > 0 ? plan : null })
  }
  const withData = months.filter((m) => m.income > 0 || m.expense > 0)
  const income = months.reduce((s, m) => s + m.income, 0)
  const expense = months.reduce((s, m) => s + m.expense, 0)
  const inYear = (x: Transaction) => x.date.startsWith(`${year}-`)
  const spends = d.transactions.filter((x) => x.kind === 'uscita' && inYear(x))
  const fixed = spends.filter(isFixed).reduce((s, x) => s + x.amount, 0)

  const byCat = new Map<string, number>()
  for (const x of spends) byCat.set(x.categoryId ?? '', (byCat.get(x.categoryId ?? '') ?? 0) + x.amount)
  const categories = [...byCat]
    .map(([id, amount]) => ({ id, ...catInfo(d, id), amount, usual: 0 }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount)

  let needs = 0
  let wants = 0
  for (const c of categories) {
    if (c.group === 'necessita') needs += c.amount
    else wants += c.amount
  }
  const savedMonths = withData.filter((m) => m.income > 0)
  const byResult = [...savedMonths].sort((a, b) => b.saved - a.saved)
  const last = months.at(-1)?.month ?? `${year}-12`
  const end = last === now ? today() : endOfMonth(last)

  let done = 0
  let total = 0
  for (const m of months) {
    const goal = d.settings.monthPlans?.[shiftMonth(m.month, -1)]?.goal
    if (!goal || m.month === now) continue
    total++
    if (checkGoal(d, goal, m.month).done) done++
  }

  return {
    year,
    months,
    income,
    expense,
    saved: income - expense,
    rate: income > 0 ? (income - expense) / income : 0,
    categories,
    split: { income, needs, wants, saved: Math.max(0, income - needs - wants) },
    fixed,
    flexible: expense - fixed,
    best: byResult[0] ?? null,
    worst: byResult.length > 1 ? byResult[byResult.length - 1] : null,
    top: topSpends(d, spends, 5),
    yearlyFixed: d.recurring
      .filter((r) => r.kind === 'uscita' && r.active)
      .map((r) => ({ name: r.note || catInfo(d, r.categoryId ?? '').name, yearly: monthlyEquivalent(r) * 12 }))
      .sort((a, b) => b.yearly - a.yearly),
    setAside: months.reduce((s, m) => s + monthSaved(d, m.month).saved, 0),
    pots: potLines(d, end),
    debts: debtLines(d, `${year}-01-01`, end),
    withFriends: spends.filter((x) => x.id.startsWith('g-')).reduce((s, x) => s + x.amount, 0),
    goals: { done, total },
    empty: withData.length === 0,
  }
}

// ---------- le frasi: uguali nella pagina e nel PDF ----------

export const r0 = (cents: number) => eur(cents, { round: true })

export function rateLine(rep: Pick<MonthReport, 'saved' | 'rate' | 'income'>) {
  if (rep.income <= 0) return null
  if (rep.saved < 0) return 'Hai usato i risparmi per arrivare a fine mese.'
  return `Il ${Math.round(rep.rate * 100)}% di quello che è entrato${rep.rate >= 0.2 ? ': sopra il 20% consigliato.' : rep.rate > 0 ? ': il riferimento è il 20%.' : '.'}`
}

export function budgetLine(rep: Pick<MonthReport, 'budget' | 'expense' | 'current'>) {
  if (!rep.budget) return null
  const b = rep.budget.amount
  const diff = rep.expense - b
  if (rep.current) return `Budget di ${r0(b)}: finora hai speso ${r0(rep.expense)}.`
  return diff <= 0 ? `Budget di ${r0(b)} rispettato: sono avanzati ${r0(-diff)}.` : `Budget di ${r0(b)} superato di ${r0(diff)}.`
}

export function fixedLine(rep: Pick<MonthReport, 'expense' | 'fixed' | 'flexible'>) {
  if (rep.expense <= 0) return null
  if (rep.fixed <= 0) return `Nessuna spesa fissa segnata: su tutti i ${r0(rep.expense)} hai deciso tu.`
  return `Dei ${r0(rep.expense)} spesi, ${r0(rep.fixed)} erano spese fisse (affitto, bollette, rate...): su ${r0(rep.flexible)} hai deciso tu, ed è lì che si può risparmiare.`
}

export function checkLine(c: GoalCheck) {
  const how = c.goal.kind === 'risparmio' ? `hai messo da parte ${r0(Math.max(0, c.actual))}` : `hai speso ${r0(c.actual)}`
  return `${c.done ? 'Obiettivo raggiunto' : 'Obiettivo mancato'}: ${c.text.charAt(0).toLowerCase()}${c.text.slice(1)}, e ${how}.`
}

export function compareItems(rep: Pick<MonthReport, 'categories'>, n = 6) {
  return [...rep.categories]
    .sort((a, b) => Math.max(b.amount, b.usual) - Math.max(a.amount, a.usual))
    .slice(0, n)
    .map((c) => {
      const highlight = c.usual > 0 && notable(c)
      const diff = c.amount - c.usual
      return {
        key: c.id,
        label: c.name,
        emoji: c.emoji,
        value: c.amount,
        usual: c.usual,
        highlight,
        note: c.usual <= 0 ? 'nuova' : highlight ? `${diff > 0 ? '+' : '-'}${r0(Math.abs(diff))} (di solito ${r0(c.usual)})` : `di solito ${r0(c.usual)}`,
      }
    })
}

export function paceNote(rep: Pick<MonthReport, 'daily' | 'days' | 'dailyBudget'>) {
  const spent = rep.daily.at(-1) ?? 0
  if (rep.dailyBudget === null) return `Spese di tutti i giorni: ${r0(spent)}. Senza budget non c'è una linea con cui confrontarsi.`
  const where = rep.dailyBudget * (rep.daily.length / rep.days)
  return `Spese di tutti i giorni: ${r0(spent)} su ${r0(rep.dailyBudget)} di budget (tolte le spese fisse). La linea tratteggiata è dove dovresti essere: ${spent > where ? 'sei andato più veloce del budget' : 'sei rimasto sotto'}.`
}

/** salvadanai, debiti, amici e spese fisse nuove: compaiono solo se ci sono */
export function otherLines(rep: Pick<MonthReport, 'setAside' | 'pots' | 'debts' | 'withFriends' | 'newFixed'>, friends: string[]) {
  const out: { left: string; right: string; sub?: string }[] = []
  if (rep.setAside !== 0) out.push({ left: rep.setAside > 0 ? 'Messi da parte' : 'Presi dai risparmi', right: r0(Math.abs(rep.setAside)) })
  for (const p of rep.pots) out.push({ left: p.name, right: `${r0(p.balance)} su ${r0(p.target)}`, sub: p.balance >= p.target ? 'obiettivo raggiunto' : `mancano ${r0(p.target - p.balance)}` })
  for (const x of rep.debts)
    out.push({
      left: x.name,
      right: `restano ${r0(x.balance)}`,
      sub: x.paid > 0 ? `pagati ${r0(x.paid)}, di cui ${r0(x.interest)} di interessi: il debito è sceso di ${r0(Math.max(0, x.before - x.balance))}` : 'nessuna rata segnata',
    })
  if (rep.withFriends > 0) out.push({ left: 'Spese con gli amici (la tua parte)', right: r0(rep.withFriends), sub: friends.length ? friends.join('; ') : undefined })
  for (const f of rep.newFixed) out.push({ left: `Nuova spesa fissa: ${f.name}`, right: `${r0(f.monthly)} al mese` })
  return out
}

/** l'anno che si sceglie da solo: a dicembre quello in corso, nel resto dei mesi quello appena finito */
export function reviewYear() {
  const t = today()
  const year = Number(t.slice(0, 4))
  return String(t.slice(5, 7) === '12' ? year : year - 1)
}

/** a dicembre (dal 15) e a gennaio la Home ricorda il resoconto dell'anno */
export function yearReviewTime() {
  const t = today()
  return (t.slice(5, 7) === '12' && Number(t.slice(8)) >= 15) || t.slice(5, 7) === '01'
}

// ---------- la chiusura del mese in poche righe (riquadro in Home) ----------

/** il mese appena finito: quello che si guarda nei primi giorni del mese nuovo */
export function lastClosedMonth() {
  return shiftMonth(monthOf(today()), -1)
}

export interface MonthReview {
  month: string
  income: number
  expense: number
  saved: number
  rate: number
  /** differenza di spesa rispetto al mese prima */
  diff: number
  prevExpense: number
  /** categorie cresciute e calate di più (solo scostamenti veri) */
  up: { name: string; emoji: string; now: number; before: number }[]
  down: { name: string; emoji: string; now: number; before: number }[]
  empty: boolean
}

/** Tutti i numeri della chiusura: calcolati qui, così la pagina e il riquadro dicono le stesse cose. */
export function monthReview(d: Data, month: string): MonthReview {
  const now = monthTotals(d, month)
  const prev = monthTotals(d, shiftMonth(month, -1))
  const saved = now.income - now.expense
  const cats = d.categories
  const rows = cats
    .filter((c) => c.group !== 'entrata')
    .map((c) => ({ name: c.name, emoji: c.emoji, now: now.byCategory.get(c.id) ?? 0, before: prev.byCategory.get(c.id) ?? 0 }))
    .filter((x) => x.now > 0 || x.before > 0)
  // conta solo chi cambia di almeno 20 € e del 15%: il resto è rumore
  const moved = (x: { now: number; before: number }) => Math.abs(x.now - x.before) >= 2000 && (x.before === 0 || Math.abs(x.now - x.before) / x.before >= 0.15)
  return {
    month,
    income: now.income,
    expense: now.expense,
    saved,
    rate: now.income > 0 ? saved / now.income : 0,
    diff: now.expense - prev.expense,
    prevExpense: prev.expense,
    up: rows.filter((x) => x.now > x.before && moved(x)).sort((a, b) => b.now - b.before - (a.now - a.before)).slice(0, 3),
    down: rows.filter((x) => x.now < x.before && moved(x)).sort((a, b) => a.now - a.before - (b.now - b.before)).slice(0, 3),
    empty: now.count === 0,
  }
}

// ---------- il resoconto di un gruppo (un viaggio, una casa) ----------

export interface GroupReport {
  name: string
  emoji: string
  total: number
  count: number
  from: string | null
  to: string | null
  days: number
  perDay: number
  perPerson: number
  categories: { key: string; label: string; emoji: string; amount: number }[]
  people: { id: string; name: string; paid: number; share: number; balance: number }[]
  transfers: { from: string; to: string; amount: number }[]
  top: { id: string; title: string; amount: number; paidBy: string; date: string }[]
}

export function groupReport(state: GroupState, me: string): GroupReport {
  const dates = state.expenses.map((e) => e.date).sort()
  const from = dates[0] ?? null
  const to = dates.at(-1) ?? null
  const days = from && to ? daysBetween(from, to) + 1 : 0
  const byCat = new Map<string, number>()
  for (const e of state.expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount)
  const people = state.stats.map((m) => ({ id: m.id, name: m.id === me ? `${m.name} (tu)` : m.name, paid: m.paid, share: m.share, balance: m.balance }))
  return {
    name: state.info.name,
    emoji: state.info.emoji,
    total: state.total,
    count: state.expenses.length,
    from,
    to,
    days,
    perDay: days ? Math.round(state.total / days) : 0,
    perPerson: state.members.length ? Math.round(state.total / state.members.length) : 0,
    categories: [...byCat]
      .map(([key, amount]) => ({ key, label: groupCategories[key as GroupCategory]?.label ?? 'Altro', emoji: groupCategories[key as GroupCategory]?.emoji ?? '📦', amount }))
      .sort((a, b) => b.amount - a.amount),
    people,
    transfers: state.transfers.map((t) => ({ from: state.fullName(t.from), to: state.fullName(t.to), amount: t.amount })),
    top: [...state.expenses]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((e) => ({ id: e.id, title: e.title, amount: e.amount, paidBy: state.fullName(e.paidBy), date: e.date })),
  }
}

export function groupPeriod(rep: Pick<GroupReport, 'from' | 'to'>) {
  if (!rep.from || !rep.to) return ''
  return rep.from === rep.to ? fullDate(rep.from) : `dal ${fullDate(rep.from)} al ${fullDate(rep.to)}`
}

/** il riassunto da mandare nella chat del gruppo */
export function groupReportText(rep: GroupReport) {
  const lines = [`${rep.emoji} Resoconto «${rep.name}»${rep.from ? ` (${groupPeriod(rep)})` : ''}`]
  lines.push(`Spesi in tutto ${r0(rep.total)}${rep.days > 1 ? ` in ${rep.days} giorni (${r0(rep.perDay)} al giorno)` : ''}, ${r0(rep.perPerson)} a testa.`)
  lines.push('', 'Chi ha pagato:')
  for (const p of rep.people) lines.push(`- ${p.name.replace(' (tu)', '')}: ${r0(p.paid)} (la sua parte ${r0(p.share)})`)
  if (rep.categories.length > 1) {
    lines.push('', 'In cosa:')
    for (const c of rep.categories.slice(0, 5)) lines.push(`- ${c.emoji} ${c.label}: ${r0(c.amount)}`)
  }
  lines.push('', rep.transfers.length ? 'Per sistemare i conti:' : 'Tutti in pari!')
  for (const t of rep.transfers) lines.push(`- ${t.from} dà ${eur(t.amount)} a ${t.to}`)
  lines.push('', 'Fatto con Gruzzolo')
  return lines.join('\n')
}

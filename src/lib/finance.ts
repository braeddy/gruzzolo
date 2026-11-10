import {
  db,
  getSettings,
  type Account,
  type Budget,
  type Category,
  type Debt,
  type Decision,
  type GroupRow,
  type Memory,
  type Recurring,
  type Settings,
  type Transaction,
  type Verdict,
} from './db'
import { addDays, daysBetween, daysInMonth, endOfMonth, monthOf, shiftMonth, toDay, today } from './dates'
import { accountKinds, frequencyStep } from './labels'
import { eur } from './money'
import { nextOccurrence } from './ops'

// Il "cervello" dei numeri: tutti i calcoli sono qui e sono deterministici.
// L'AI riceve questi risultati e li commenta: non deve mai inventare cifre.
//
// L'app ragiona sul MESE: quanto entra, quanto esce, quanto resta. Non prova a sapere quanti soldi hai in banca:
// quel numero dipenderebbe da ogni singolo movimento registrato e prima o poi smette di tornare.

export interface Data {
  accounts: Account[]
  transactions: Transaction[]
  categories: Category[]
  budgets: Budget[]
  recurring: Recurring[]
  debts: Debt[]
  memories: Memory[]
  decisions: Decision[]
  groups: GroupRow[]
  settings: Settings
}

export async function loadData(): Promise<Data> {
  const [accounts, transactions, categories, budgets, recurring, debts, memories, decisions, groups, settings] =
    await Promise.all([
      db.accounts.orderBy('order').toArray(),
      db.transactions.orderBy('date').reverse().toArray(),
      db.categories.orderBy('order').toArray(),
      db.budgets.toArray(),
      db.recurring.toArray(),
      db.debts.toArray(),
      db.memories.orderBy('createdAt').toArray(),
      db.decisions.orderBy('createdAt').reverse().toArray(),
      db.groups.toArray(),
      getSettings(),
    ])
  return { accounts, transactions, categories, budgets, recurring, debts, memories, decisions, groups, settings }
}


// ---------- saldi ----------

export function balances(d: Data) {
  const map = new Map<string, number>()
  for (const a of d.accounts) map.set(a.id, a.initialBalance)
  const add = (id: string | undefined, v: number) => {
    if (id && map.has(id)) map.set(id, map.get(id)! + v)
  }
  for (const t of d.transactions) {
    if (t.kind === 'uscita' || t.kind === 'investimento') add(t.accountId, -t.amount)
    else if (t.kind === 'entrata' || t.kind === 'disinvestimento') add(t.accountId, t.amount)
    else if (t.kind === 'trasferimento') {
      add(t.accountId, -t.amount)
      add(t.toAccountId, t.amount)
    }
  }
  return map
}

export const isLiquid = (a: Account) => accountKinds[a.kind].liquid

export function activeAccounts(d: Data) {
  return d.accounts.filter((a) => !a.archived)
}

/** i conti che gestisci tu (esclusi quelli creati da soli per i gruppi) */
export function ownAccounts(d: Data) {
  return activeAccounts(d).filter((a) => a.kind !== 'gruppo')
}

/** saldo con gli amici dei gruppi: credit = ti devono, debt = devi */
export function friendsBalance(d: Data) {
  const bal = balances(d)
  let credit = 0
  let debt = 0
  for (const a of activeAccounts(d)) {
    if (a.kind !== 'gruppo') continue
    const v = bal.get(a.id) ?? 0
    if (v > 0) credit += v
    else debt -= v
  }
  return { credit, debt, net: credit - debt }
}

export function pots(d: Data) {
  return activeAccounts(d).filter((a) => a.kind === 'salvadanaio')
}

/** quanto c'è nei salvadanai e nei conti di risparmio: lì i soldi li sposti tu, quindi il conto torna */
export function setAside(d: Data) {
  const bal = balances(d)
  return activeAccounts(d)
    .filter((a) => a.kind === 'salvadanaio' || a.kind === 'risparmio')
    .reduce((s, a) => s + (bal.get(a.id) ?? 0), 0)
}

// ---------- debiti ----------

export function activeDebts(d: Data) {
  return d.debts.filter((x) => !x.archived)
}

/**
 * Stato di un debito. Il residuo non è un numero salvato: si ricalcola dalle rate registrate, così due
 * dispositivi sincronizzati non litigano mai. Come in un vero piano di ammortamento, ogni rata paga prima
 * gli interessi maturati dall'ultima rata e solo il resto abbassa il debito.
 */
export function debtStatus(d: Data, debt: Debt) {
  const i = debt.rate / 100 / 12
  const payments = d.transactions
    .filter((t) => t.debtId === debt.id && t.kind === 'uscita' && (!debt.balanceAt || t.date >= debt.balanceAt))
    .sort((a, b) => a.date.localeCompare(b.date))
  let balance = debt.initialBalance
  let paid = 0
  let interestPaid = 0
  let last = debt.balanceAt ?? debt.createdAt.slice(0, 10)
  for (const t of payments) {
    const interest = Math.round((balance * i * Math.max(0, daysBetween(last, t.date))) / 30.44)
    balance = Math.max(0, balance + interest - t.amount)
    interestPaid += Math.min(t.amount, interest)
    paid += t.amount
    if (t.date > last) last = t.date
  }
  const monthlyInterest = Math.round(balance * i)
  const plan = balance > 0 && debt.monthly > 0 ? payoff(balance, debt.rate, debt.monthly) : null
  return {
    /** tutto quello che è uscito per questo debito */
    paid,
    /** la parte di quello che è uscito che è servita solo a pagare interessi */
    interestPaid,
    /** di quanto è sceso davvero il debito */
    principalPaid: Math.max(0, debt.initialBalance - balance),
    balance,
    progress: debt.initialBalance > 0 ? Math.min(1, Math.max(0, (debt.initialBalance - balance) / debt.initialBalance)) : 1,
    monthlyInterest,
    monthsLeft: plan?.months ?? null,
    totalInterest: plan?.interest ?? 0,
    /** la rata non copre nemmeno gli interessi: il debito cresce */
    stuck: balance > 0 && debt.monthly > 0 && debt.monthly <= monthlyInterest,
    done: balance <= 0,
    freeAt: plan?.months != null ? shiftMonth(monthOf(today()), plan.months) : null,
  }
}

/** quanti mesi e quanti interessi per chiudere un debito con questa rata (null: la rata non basta mai) */
export function payoff(balance: number, rate: number, monthly: number): { months: number | null; interest: number } {
  const i = rate / 100 / 12
  if (balance <= 0) return { months: 0, interest: 0 }
  if (monthly <= Math.round(balance * i)) return { months: null, interest: 0 }
  let left = balance
  let interest = 0
  let months = 0
  while (left > 0 && months < 1200) {
    const due = left * i
    interest += due
    left = left + due - monthly
    months++
  }
  return { months, interest: Math.round(interest) }
}

export function debtTotals(d: Data) {
  const list = activeDebts(d).map((debt) => ({ debt, status: debtStatus(d, debt) }))
  const open = list.filter((x) => !x.status.done)
  const balance = open.reduce((s, x) => s + x.status.balance, 0)
  const monthly = open.reduce((s, x) => s + x.debt.monthly, 0)
  const interest = open.reduce((s, x) => s + x.status.monthlyInterest, 0)
  const worst = open.slice().sort((a, b) => b.debt.rate - a.debt.rate)[0] ?? null
  return { list, open, balance, monthly, interest, worst, count: open.length }
}

/** quanto pesano le rate sulle entrate: sopra il 30% le banche stesse smettono di prestare */
export function debtRatio(d: Data) {
  const income = typical(d).income
  const { monthly } = debtTotals(d)
  return income > 0 ? monthly / income : 0
}

// ---------- mesi ----------

export interface MonthTotals {
  month: string
  income: number
  expense: number
  byCategory: Map<string, number>
  count: number
}

export function monthTotals(d: Data, month: string): MonthTotals {
  const out: MonthTotals = { month, income: 0, expense: 0, byCategory: new Map(), count: 0 }
  for (const t of d.transactions) {
    if (monthOf(t.date) !== month) continue
    out.count++
    if (t.kind === 'uscita') {
      out.expense += t.amount
      const key = t.categoryId ?? ''
      out.byCategory.set(key, (out.byCategory.get(key) ?? 0) + t.amount)
    } else if (t.kind === 'entrata') {
      out.income += t.amount
    }
  }
  return out
}

/** ultimi n mesi, dal più vecchio al mese corrente compreso */
export function history(d: Data, n: number) {
  const now = monthOf(today())
  return Array.from({ length: n }, (_, i) => monthTotals(d, shiftMonth(now, i - n + 1)))
}

/** quanto vale al mese un movimento che si ripete (es. 120 € ogni 3 mesi = 40 € al mese) */
export function monthlyEquivalent(r: Pick<Recurring, 'amount' | 'frequency' | 'every' | 'unit'>) {
  const { n, unit } = frequencyStep(r)
  const perMonth = unit === 'giorni' ? 30.44 / n : unit === 'settimane' ? 52 / 12 / n : unit === 'mesi' ? 1 / n : 1 / (12 * n)
  return Math.round(r.amount * perMonth)
}

/** entrate e spese "tipiche" di un mese: dallo storico, oppure da quanto dichiarato nel profilo */
export function typical(d: Data) {
  const now = monthOf(today())
  const past = [1, 2, 3].map((i) => monthTotals(d, shiftMonth(now, -i))).filter((m) => m.count > 0)
  const active = d.recurring.filter((r) => r.active)
  const fixed = active.filter((r) => r.kind === 'uscita').reduce((s, r) => s + monthlyEquivalent(r), 0)
  const recurringIncome = active.filter((r) => r.kind === 'entrata').reduce((s, r) => s + monthlyEquivalent(r), 0)
  const { declaredIncome, declaredExpenses } = d.settings.profile

  const avg = (key: 'income' | 'expense') => past.reduce((s, m) => s + m[key], 0) / Math.max(1, past.length)
  const fallbackIncome = declaredIncome || recurringIncome
  const fallbackExpense = declaredExpenses || fixed
  let income: number
  let expense: number
  let source: 'storico' | 'misto' | 'dichiarato'
  if (past.length >= 2) {
    // i movimenti si scrivono a mano: un mese senza entrate di solito è uno stipendio non segnato, non un mese senza stipendio.
    // Solo chi ha entrate variabili può avere davvero mesi a zero, e lì conviene stare prudenti
    const paidMonths = d.settings.profile.incomeType === 'variabile' ? past : past.filter((m) => m.income > 0)
    const spentMonths = past.filter((m) => m.expense > 0)
    const known = paidMonths.reduce((s, m) => s + m.income, 0)
    income = known > 0 ? known / paidMonths.length : fallbackIncome
    expense = spentMonths.length ? spentMonths.reduce((s, m) => s + m.expense, 0) / spentMonths.length : fallbackExpense
    source = 'storico'
  } else {
    if (past.length === 1) {
      income = fallbackIncome ? (avg('income') + fallbackIncome) / 2 : avg('income')
      expense = fallbackExpense ? (avg('expense') + fallbackExpense) / 2 : avg('expense')
      source = 'misto'
    } else {
      income = fallbackIncome
      expense = fallbackExpense
      // primo mese senza nulla dichiarato: proietta le spese del mese in corso
      const cur = monthTotals(d, now)
      const day = Number(today().slice(8))
      if (!expense && cur.expense && day >= 7) expense = (cur.expense * daysInMonth(now)) / day
      if (!income && cur.income) income = cur.income
      source = 'dichiarato'
    }
  }
  income = Math.round(income)
  expense = Math.round(Math.max(expense, fixed))
  return { income, expense, fixed, variable: Math.max(0, expense - fixed), surplus: income - expense, source, monthsOfData: past.length }
}

// ---------- ricorrenti e scadenze ----------

export interface Occurrence {
  date: string
  recurring: Recurring
}

/** tutte le volte che i movimenti ricorrenti scatteranno tra from e to (compresi) */
export function occurrences(d: Data, from: string, to: string) {
  const out: Occurrence[] = []
  for (const r of d.recurring) {
    if (!r.active) continue
    let day = r.nextDate
    for (let i = 0; day <= to && i < 500; i++) {
      if (r.endDate && day > r.endDate) break
      if (day >= from) out.push({ date: day, recurring: r })
      day = nextOccurrence(r, day)
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

// ---------- il mese ----------

export interface MonthFlow {
  month: string
  /** è il mese in corso */
  current: boolean
  /** entrate già registrate */
  received: number
  /** entrate fisse che devono ancora arrivare in questo mese */
  expectedIncome: number
  /** le entrate del mese su cui ragionare */
  income: number
  /** le entrate vere non ci sono ancora: è la cifra che entra di solito */
  estimated: boolean
  /** il giorno della prossima entrata fissa di questo mese */
  expectedOn: string | null
  expense: number
  /** di cui spese fisse e rate già uscite */
  fixedPaid: number
  /** spostati nei salvadanai e nei risparmi, meno quello che ne è uscito */
  saved: number
  /**
   * soldi anticipati agli amici (+) o ricevuti da loro (−) tramite i gruppi, al netto. Non sono spese, perché la spesa è solo
   * la tua parte, ma sono soldi che escono o entrano davvero: senza, il conto del mese non torna con quello che hai in tasca
   */
  advanced: number
  /** entrate − uscite − messo da parte − con gli amici */
  left: number
  /** spese fisse ancora da pagare in questo mese */
  fixedToCome: number
  /** di cui rate di debiti senza un movimento programmato: stanno nella pagina dei debiti, non in quella delle spese fisse */
  debtsToCome: number
  /** versamenti automatici ancora da fare in questo mese */
  savedToCome: number
  /** quello che resta togliendo anche ciò che sicuramente deve ancora uscire */
  room: number
  /** quanto spendi al giorno di spese normali (senza fisse e senza spese una tantum) */
  pace: number
  /** il primo giorno del mese segnato nell'app: per chi ha cominciato a metà mese non è l'1 */
  startDay: number
  /** quanto probabilmente è uscito prima di `startDay` (spese di tutti i giorni non segnate): conta solo nelle previsioni */
  untracked: number
  /** a questo ritmo: le uscite a fine mese */
  forecastExpense: number
  /** a questo ritmo: quanto resta a fine mese */
  forecastLeft: number
  /** quanto si può spendere al giorno senza andare sotto zero */
  perDay: number
  /** uscite rispetto alle entrate (0,55 = 55%) */
  share: number
  day: number
  days: number
  /** giorni che mancano, oggi compreso */
  daysLeft: number
  count: number
  byCategory: Map<string, number>
}

/**
 * Da quando l'app è in uso: il primo conto creato (non quelli dei gruppi) o il primo movimento, se è più vecchio
 * (chi segna anche spese passate). Null se non c'è ancora niente.
 */
export function trackedFrom(d: Pick<Data, 'accounts' | 'transactions'>): string | null {
  let first: string | null = null
  for (const a of d.accounts) {
    if (a.kind === 'gruppo') continue
    const day = toDay(new Date(a.createdAt))
    if (!first || day < first) first = day
  }
  for (const x of d.transactions) if (!first || x.date < first) first = x.date
  return first
}

/**
 * Il cuore dell'app: un mese visto come entrate contro uscite, senza mai guardare i saldi dei conti.
 * Nel mese in corso conta anche quello che sta per succedere: stipendio e spese fisse già programmati.
 */
export function monthFlow(d: Data, month: string): MonthFlow {
  const t = today()
  const m = monthTotals(d, month)
  const typ = typical(d)
  const current = month === monthOf(t)
  const days = daysInMonth(month)
  const day = current ? Number(t.slice(8)) : days
  const daysLeft = current ? days - day + 1 : 0

  const byId = new Map(d.accounts.map((a) => [a.id, a]))
  const isGroup = (id?: string) => (id ? byId.get(id)?.kind === 'gruppo' : false)

  let expectedIncome = 0
  let expectedOn: string | null = null
  let fixedToCome = 0
  let debtsToCome = 0
  let savedToCome = 0
  if (current) {
    const isSaving = (id?: string) => {
      const a = id ? byId.get(id) : undefined
      return !!a && !isLiquid(a) && a.kind !== 'gruppo'
    }
    // da oggi: se è ancora in elenco con la data di oggi vuol dire che non è stato registrato
    for (const o of occurrences(d, t, endOfMonth(month))) {
      const r = o.recurring
      if (r.kind === 'entrata') {
        expectedIncome += r.amount
        expectedOn ??= o.date
      } else if (r.kind === 'uscita') fixedToCome += r.amount
      else if (r.kind === 'investimento') savedToCome += r.amount
      else if (r.kind === 'trasferimento') {
        const to = isSaving(r.toAccountId)
        const from = isSaving(r.accountId)
        if (to && !from) savedToCome += r.amount
        else if (from && !to) savedToCome -= r.amount
      }
    }
    // anche le rate dei debiti senza un movimento programmato: finché non sono segnate, questo mese devono ancora uscire
    for (const debt of d.debts) {
      if (debt.archived || debt.monthly <= 0) continue
      if (d.recurring.some((r) => r.active && r.debtId === debt.id)) continue
      if (d.transactions.some((x) => x.debtId === debt.id && monthOf(x.date) === month)) continue
      debtsToCome += Math.min(debt.monthly, Math.max(0, debtStatus(d, debt).balance))
    }
    fixedToCome += debtsToCome
  }

  // prima che arrivi lo stipendio non si può dire "hai speso 200 € su 0": si usa quanto entra di solito, e lo si dice
  const known = m.income + expectedIncome
  const estimated = current && typ.income > 0 && known < typ.income * 0.5
  const income = estimated ? typ.income : known
  const saved = monthSaved(d, month).saved

  // il ritmo: le spese fisse hanno il loro giorno e una spesa grossa una tantum non si ripete tutti i giorni
  const spends = d.transactions.filter((x) => x.kind === 'uscita' && monthOf(x.date) === month)
  const isFixed = (x: Transaction) => !!x.recurringId || !!x.debtId
  const fixedPaid = spends.filter(isFixed).reduce((s, x) => s + x.amount, 0)
  const bigOne = Math.max(5000, typ.variable * 0.25)
  const steady = spends.filter((x) => !isFixed(x) && x.amount < bigOne).reduce((s, x) => s + x.amount, 0)
  const usual = typ.variable / days
  // chi ha cominciato a usare l'app a metà mese: i giorni prima non sono giorni senza spese, solo non li ha segnati
  const from = current ? trackedFrom(d) : null
  const startDay = from && monthOf(from) === month ? Number(from.slice(8)) : 1
  const tracked = Math.max(1, day - startDay + 1)
  const own = steady / tracked
  // all'inizio del mese pesa quanto spendi di solito, verso la fine quanto hai speso davvero
  const weight = usual > 0 ? tracked / (days - startDay + 1) : 1
  const pace = Math.round(own * weight + usual * (1 - weight))
  /** quello che probabilmente è uscito prima del primo giorno segnato: conta nelle previsioni, non nello speso */
  const untracked = Math.round(usual * (startDay - 1))

  let advanced = 0
  for (const x of d.transactions) {
    if (monthOf(x.date) !== month) continue
    if (x.kind === 'uscita' && isGroup(x.accountId)) advanced -= x.amount
    else if (x.kind === 'trasferimento') advanced += (isGroup(x.toAccountId) ? x.amount : 0) - (isGroup(x.accountId) ? x.amount : 0)
  }

  const left = income - m.expense - saved - advanced
  const room = left - fixedToCome - savedToCome
  const restDays = current ? days - day : 0
  const forecastExpense = m.expense + untracked + fixedToCome + pace * restDays
  return {
    month,
    current,
    received: m.income,
    expectedIncome,
    income,
    estimated,
    expectedOn,
    expense: m.expense,
    fixedPaid,
    saved,
    advanced,
    left,
    fixedToCome,
    debtsToCome,
    savedToCome,
    room,
    pace,
    startDay,
    untracked,
    forecastExpense,
    forecastLeft: room - untracked - pace * restDays,
    perDay: current ? Math.max(0, Math.round(room / Math.max(1, daysLeft))) : 0,
    share: income > 0 ? m.expense / income : 0,
    day,
    days,
    daysLeft,
    count: m.count,
    byCategory: m.byCategory,
  }
}

// ---------- quanto puoi spendere ----------

/**
 * Quanto puoi spendere in più fino a fine mese senza andare in difficoltà. Il limite è il budget, meno quello che è già
 * uscito, le spese fisse in arrivo e le spese di tutti i giorni che farai ancora. Deve starci anche con i soldi veri del
 * mese: le entrate, meno anche quello che hai messo da parte o anticipato, con un piccolo cuscinetto.
 */
export function safeToSpend(d: Data) {
  const month = monthOf(today())
  const { flow: f, limit } = monthSpending(d, month)
  const daysLeft = Math.max(1, f.daysLeft)
  const variableRest = f.pace * daysLeft
  const cushion = Math.round(typical(d).expense * 0.1)
  const fromIncome = f.room - variableRest - cushion
  const amount = limit ? Math.min(fromIncome, limit.amount - f.expense - f.fixedToCome - variableRest) : fromIncome
  return {
    amount,
    perDay: Math.round(amount / daysLeft),
    daysLeft,
    until: endOfMonth(month),
    room: f.room,
    variableRest,
    cushion,
    flow: f,
  }
}

// ---------- fondo emergenza e obiettivi ----------

export function emergency(d: Data) {
  const bal = balances(d)
  const flagged = activeAccounts(d).filter((a) => a.isEmergency)
  const source = flagged.length ? flagged : activeAccounts(d).filter((a) => a.kind === 'risparmio')
  const fund = source.reduce((s, a) => s + (bal.get(a.id) ?? 0), 0)
  const typ = typical(d)
  const months = typ.expense > 0 ? fund / typ.expense : fund > 0 ? Infinity : 0
  // se sul salvadanaio del fondo c'è una cifra scritta dall'utente vale quella: due obiettivi diversi nella stessa pagina non tornerebbero
  const chosen = flagged.reduce((s, a) => s + (a.target ?? 0), 0)
  const usualMonths = d.settings.profile.emergencyMonths || 6
  if (chosen > 0) {
    const targetMonths = typ.expense > 0 ? Math.max(1, Math.round(chosen / typ.expense)) : usualMonths
    return { fund, months, targetMonths, target: chosen, ok: fund >= chosen, flagged: true }
  }
  return { fund, months, targetMonths: usualMonths, target: typ.expense * usualMonths, ok: months >= usualMonths, flagged: flagged.length > 0 }
}

export function goalStatus(d: Data, pot: Account) {
  const bal = balances(d).get(pot.id) ?? 0
  const t = today()
  // versamenti medi degli ultimi 3 mesi
  const from = addDays(t, -90)
  let inflow = 0
  for (const tx of d.transactions) {
    if (tx.date < from) continue
    if (tx.kind === 'trasferimento' && tx.toAccountId === pot.id) inflow += tx.amount
    if (tx.kind === 'trasferimento' && tx.accountId === pot.id) inflow -= tx.amount
  }
  const planned = d.recurring
    .filter((r) => r.active && r.kind === 'trasferimento' && r.toAccountId === pot.id)
    .reduce((s, r) => s + monthlyEquivalent(r), 0)
  const pace = Math.max(planned, Math.round(inflow / 3))
  const target = pot.target ?? 0
  const remaining = Math.max(0, target - bal)
  const progress = target > 0 ? Math.min(1, Math.max(0, bal / target)) : 0
  const monthsLeft = pot.deadline ? Math.max(0, daysBetween(t, pot.deadline) / 30.44) : null
  const required = monthsLeft !== null && remaining > 0 ? Math.ceil(remaining / Math.max(1, monthsLeft)) : 0
  const eta = remaining === 0 ? 0 : pace > 0 ? remaining / pace : null
  const onTrack = remaining === 0 || (monthsLeft === null ? pace > 0 : pace >= required * 0.95)
  return { balance: bal, target, remaining, progress, monthsLeft, required, pace, eta, onTrack }
}

export function budgetStatus(d: Data, month: string) {
  const m = monthTotals(d, month)
  return d.budgets
    .map((b) => {
      const category = d.categories.find((c) => c.id === b.categoryId)
      const spent = m.byCategory.get(b.categoryId) ?? 0
      return { budget: b, category, spent, left: b.monthly - spent, ratio: b.monthly > 0 ? spent / b.monthly : 0 }
    })
    .filter((x) => x.category && !x.category.archived)
    .sort((a, b) => b.ratio - a.ratio)
}

/**
 * il budget del mese: una sola cifra generale per tutte le spese (0 = non impostato).
 * I budget per categoria sono limiti a parte, solo per le loro voci: non fanno il totale.
 */
export function monthBudget(d: Data, month: string) {
  const categories = d.budgets.reduce((s, b) => s + b.monthly, 0)
  const total = d.settings.monthlyBudget ?? 0
  const spent = monthTotals(d, month).expense
  const days = daysInMonth(month)
  const day = month === monthOf(today()) ? Number(today().slice(8)) : days
  return {
    total,
    categories,
    spent,
    left: total - spent,
    ratio: total > 0 ? spent / total : 0,
    /** quanto avresti dovuto spendere fino a oggi andando "dritto" */
    expected: Math.round((total * day) / days),
    daysLeft: days - day + 1,
    manual: total > 0,
  }
}

// ---------- quanto si può spendere ----------

const near5 = (c: number) => Math.round(c / 500) * 500
const r = (c: number) => eur(c, { round: true })

/** entrate su cui costruire il budget: con entrate variabili si sta prudenti (90%) */
export function plannedIncome(d: Data) {
  const typ = typical(d)
  const variable = d.settings.profile.incomeType === 'variabile'
  const amount = Math.round(typ.income * (variable ? 0.9 : 1))
  return { amount, variable, raw: typ.income, source: typ.source }
}

export interface SavingTarget {
  /** quanto mettere da parte ogni mese */
  amount: number
  /** quota sulle entrate */
  share: number
  /** quota chiesta dal metodo scelto */
  methodShare: number
  /** quanto servirebbe al mese per completare il fondo emergenza */
  emergencyNeed: number
  /** quanto serve al mese per gli obiettivi con scadenza */
  goals: number
  /** limitato perché le spese che non si possono tagliare non lasciavano spazio */
  limited: boolean
  reason: string
}

/**
 * Le spese sotto cui un budget non è più credibile: le fisse non si toccano, le necessità
 * variabili si possono comprimere al massimo del 15%, ai desideri resta almeno metà del solito
 * (un budget che azzera la vita fuori casa non lo segue nessuno).
 */
export function spendingFloors(d: Data) {
  const avg = categoryAverages(d, 3)
  const fixedMap = fixedByCategory(d)
  const sum = (group: 'necessita' | 'desideri', what: 'fixed' | 'usual') =>
    d.categories
      .filter((c) => c.group === group && !c.archived)
      .reduce((s, c) => {
        const f = fixedMap.get(c.id) ?? 0
        const usual = Math.max(avg.get(c.id) ?? 0, f)
        return s + (what === 'fixed' ? f : usual)
      }, 0)
  const needsFixed = sum('necessita', 'fixed')
  const needsVar = Math.max(0, sum('necessita', 'usual') - needsFixed)
  const wantsFixed = sum('desideri', 'fixed')
  const wantsVar = Math.max(0, sum('desideri', 'usual') - wantsFixed)
  const needsFloor = needsFixed + Math.round(needsVar * 0.85)
  const wantsFloor = wantsFixed + Math.round(wantsVar * 0.5)
  return { needsFixed, needsVar, wantsFixed, wantsVar, needsFloor, wantsFloor, total: needsFloor + wantsFloor }
}

/**
 * Quanto mettere da parte ogni mese. Il punto di partenza è una percentuale delle ENTRATE
 * (20% di base, o quella del metodo scelto), alzata se manca il fondo emergenza o se ci sono
 * obiettivi con scadenza, e abbassata solo se le spese che non si possono tagliare non lasciano spazio.
 */
export function savingTarget(d: Data): SavingTarget {
  const income = plannedIncome(d).amount
  const method = d.settings.method
  // 20% è la quota del 50/30/20, usata anche come riferimento generale
  const methodShare = method === 'paga-prima-te' ? d.settings.payFirstPct / 100 : 0.2
  const goals = pots(d).reduce((s, p) => s + goalStatus(d, p).required, 0)
  const em = emergency(d)
  // fondo emergenza: se manca del tutto si corre (12 mesi per completarlo), altrimenti con calma (24)
  const gap = Math.max(0, em.target - em.fund)
  const emergencyNeed = gap > 0 ? Math.round(gap / (em.months < 1 ? 12 : 24)) : 0

  if (income <= 0)
    return { amount: Math.max(goals, emergencyNeed), share: 0, methodShare, emergencyNeed, goals, limited: false, reason: 'Non conosco le tue entrate.' }

  const ideal = Math.min(Math.max(Math.round(income * methodShare), emergencyNeed, goals), Math.round(income * 0.3))
  const room = Math.max(0, income - spendingFloors(d).total)
  const limited = ideal > room
  const amount = near5(limited ? room : ideal)

  const why: string[] = []
  if (emergencyNeed > Math.round(income * methodShare)) why.push(`per completare il fondo emergenza (mancano ${r(gap)})`)
  else why.push(`il ${Math.round(methodShare * 100)}% delle entrate`)
  if (goals > 0 && goals >= amount * 0.5) why.push(`gli obiettivi dei salvadanai chiedono ${r(goals)} al mese`)
  if (limited) why.push('ridotto a quello che resta dopo le spese che non puoi tagliare')
  return { amount, share: amount / income, methodShare, emergencyNeed, goals, limited, reason: why.join('; ') }
}

export interface SpendingLimit {
  /** quanto si può spendere in un mese */
  amount: number
  /** l'ha scelto l'utente; altrimenti è quello consigliato dall'app */
  chosen: boolean
}

/**
 * Il tetto di spesa del mese: quello scelto dall'utente o, finché non ne sceglie uno, le entrate meno la quota da mettere
 * da parte. Non sono mai le entrate: i soldi che entrano non sono tutti da spendere (l'utente lo ha detto chiaro: è assurdo).
 */
export function spendingLimit(d: Data): SpendingLimit | null {
  const chosen = d.settings.monthlyBudget ?? 0
  if (chosen > 0) return { amount: chosen, chosen: true }
  // con il metodo delle buste il piano sono le buste: la loro somma è il budget
  const envelopes = d.settings.method === 'buste' ? d.budgets.reduce((s, b) => s + b.monthly, 0) : 0
  if (envelopes > 0) return { amount: envelopes, chosen: true }
  const amount = suggestedBudget(d)
  return amount > 0 ? { amount, chosen: false } : null
}

/** il budget consigliato: le entrate meno la quota da mettere da parte, e comunque mai tutte le entrate. 0 se non si conoscono */
export function suggestedBudget(d: Data) {
  const income = plannedIncome(d).amount
  return income > 0 ? Math.max(0, near5(Math.min(income - savingTarget(d).amount, income * 0.95))) : 0
}

/**
 * Il mese misurato sul budget: è la risposta a «quanto posso ancora spendere». Speso + spese fisse da pagare + quello che
 * resta fa sempre il budget, al centesimo. I soldi messi da parte e quelli anticipati agli amici non sono spese: non c'entrano.
 */
export function monthSpending(d: Data, month: string) {
  const flow = monthFlow(d, month)
  const found = spendingLimit(d)
  // un budget consigliato oggi non valeva nei mesi passati: per quelli conta solo un budget scelto
  const limit = found && (flow.current || found.chosen) ? found : null
  const amount = limit?.amount ?? 0
  const free = amount - flow.expense - flow.fixedToCome
  const restDays = flow.current ? flow.days - flow.day : 0
  return {
    flow,
    limit,
    /** quello che resta del budget, togliendo anche le spese fisse ancora da pagare */
    free,
    /** a questo ritmo: quanto avanza del budget a fine mese (sotto zero: di quanto lo si supera) */
    forecastFree: free - flow.untracked - flow.pace * restDays,
    /** quanto al giorno per restare nel budget */
    perDay: flow.current ? Math.max(0, Math.round((free - flow.untracked) / Math.max(1, flow.daysLeft))) : 0,
    /** quello che entra oltre il budget: è la parte da mettere da parte */
    toSetAside: limit ? Math.max(0, flow.income - amount) : 0,
  }
}

/** metodo delle buste: quanto c'è in tutte le buste e quanto ne hai già usato (solo le categorie con una busta) */
export function envelopeTotals(d: Data, month: string) {
  const byCategory = monthTotals(d, month).byCategory
  const total = d.budgets.reduce((s, b) => s + b.monthly, 0)
  const spent = d.budgets.reduce((s, b) => s + (byCategory.get(b.categoryId) ?? 0), 0)
  return { total, spent, left: total - spent }
}

/** spesa mensile tipica per categoria: media degli ultimi n mesi con movimenti */
export function categoryAverages(d: Data, n = 3) {
  const now = monthOf(today())
  const months = Array.from({ length: n }, (_, i) => monthTotals(d, shiftMonth(now, -(i + 1)))).filter((m) => m.count > 0)
  const out = new Map<string, number>()
  if (!months.length) {
    // nessun mese completo: si proietta il mese in corso (dopo la prima settimana)
    const cur = monthTotals(d, now)
    const day = Number(today().slice(8))
    if (day >= 7) for (const [id, v] of cur.byCategory) out.set(id, Math.round((v * daysInMonth(now)) / day))
    return out
  }
  for (const m of months) for (const [id, v] of m.byCategory) out.set(id, (out.get(id) ?? 0) + v)
  for (const [id, v] of out) out.set(id, Math.round(v / months.length))
  return out
}

/** spese fisse mensili per categoria, dai movimenti programmati (affitto, abbonamenti...) */
export function fixedByCategory(d: Data) {
  const out = new Map<string, number>()
  for (const r of d.recurring) {
    if (!r.active || r.kind !== 'uscita' || !r.categoryId) continue
    out.set(r.categoryId, (out.get(r.categoryId) ?? 0) + monthlyEquivalent(r))
  }
  return out
}

/**
 * soldi messi da parte nel mese: versamenti verso risparmi e salvadanai + investimenti, meno i prelievi.
 * early = quanto è stato messo via entro 3 giorni dall'entrata principale ("paga prima te stesso")
 */
export function monthSaved(d: Data, month: string) {
  const byId = new Map(d.accounts.map((a) => [a.id, a]))
  const isSaving = (id?: string) => {
    const a = id ? byId.get(id) : undefined
    return !!a && !isLiquid(a) && a.kind !== 'gruppo'
  }
  const inMonth = d.transactions.filter((t) => monthOf(t.date) === month)
  const payday = inMonth.filter((t) => t.kind === 'entrata').sort((a, b) => b.amount - a.amount)[0]?.date ?? null
  let saved = 0
  let early = 0
  for (const t of inMonth) {
    let v = 0
    if (t.kind === 'investimento') v = t.amount
    else if (t.kind === 'disinvestimento') v = -t.amount
    else if (t.kind === 'trasferimento') {
      const to = isSaving(t.toAccountId)
      const from = isSaving(t.accountId)
      if (to && !from) v = t.amount
      else if (from && !to) v = -t.amount
    }
    saved += v
    if (v > 0 && payday && t.date >= payday && t.date <= addDays(payday, 3)) early += v
  }
  return { saved, early, payday, income: monthTotals(d, month).income }
}

/** metodo 50/30/20 sul mese indicato */
export function split503020(d: Data, month: string) {
  const m = monthTotals(d, month)
  const income = m.income || typical(d).income
  let needs = 0
  let wants = 0
  for (const [catId, amount] of m.byCategory) {
    const c = d.categories.find((x) => x.id === catId)
    if (c?.group === 'necessita') needs += amount
    else wants += amount
  }
  // a mese finito quello che non hai speso è risparmio. A mese in corso no: quello che non hai ANCORA speso non è risparmiato,
  // altrimenti il primo giorno del mese si leggerebbe «hai risparmiato quasi tutto». Conta quello che hai già messo da parte
  const saved = month === monthOf(today()) ? Math.max(0, monthSaved(d, month).saved) : Math.max(0, income - needs - wants)
  return { income, needs, wants, saved }
}

/**
 * Come si divide un mese tipico rispetto alle ENTRATE: sono le percentuali su cui si basano
 * le regole classiche (necessità max 50%, desideri max 30%, risparmio almeno 20%, casa max 30%).
 */
export function incomeRatios(d: Data) {
  const typ = typical(d)
  const avg = categoryAverages(d, 3)
  let needs = 0
  let wants = 0
  let housing = 0
  for (const [id, v] of avg) {
    const c = d.categories.find((x) => x.id === id)
    if (!c || c.group === 'entrata') continue
    if (c.group === 'necessita') needs += v
    else wants += v
    if (/casa|affitt|mutuo|bollett/i.test(c.name)) housing += v
  }
  const saving = typ.income - needs - wants
  const share = (v: number) => (typ.income > 0 ? v / typ.income : 0)
  return {
    income: typ.income,
    needs,
    wants,
    housing,
    saving,
    needsShare: share(needs),
    wantsShare: share(wants),
    housingShare: share(housing),
    savingShare: share(saving),
    known: typ.income > 0 && needs + wants > 0,
  }
}

// ---------- posso permettermelo? ----------

export type Need = 'necessario' | 'utile' | 'desiderio'

export interface AffordInput {
  item: string
  price: number
  /** numero di rate (1 = in un'unica soluzione) */
  months?: number
  need: Need
}

export interface AffordResult {
  verdict: Verdict
  item: string
  price: number
  need: Need
  monthly: number | null
  safe: number
  safeAfter: number
  surplus: number
  income: number
  workHours: number | null
  pctIncome: number | null
  emergencyMonths: number
  emergencyTarget: number
  monthsToSave: number | null
  monthlySave: number | null
  reasons: string[]
  dataQuality: 'storico' | 'misto' | 'dichiarato'
}

const fmt = (c: number) => `${Math.round(c / 100).toLocaleString('it-IT')} €`

export function affordability(d: Data, input: AffordInput): AffordResult {
  const typ = typical(d)
  const safe = safeToSpend(d)
  const em = emergency(d)
  const { price, need } = input
  const months = input.months && input.months > 1 ? Math.round(input.months) : 1
  const surplus = typ.surplus
  const income = typ.income
  const hourly = income > 0 ? income / 160 : 0
  const reasons: string[] = []
  let verdict: Verdict
  let monthsToSave: number | null = null
  let monthlySave: number | null = null
  let monthly: number | null = null

  if (months > 1) {
    monthly = Math.ceil(price / months)
    const ratio = surplus > 0 ? monthly / surplus : Infinity
    if (surplus <= 0) {
      verdict = 'no'
      reasons.push(`Oggi a fine mese non ti avanza niente (entrate ${fmt(income)}, spese ${fmt(typ.expense)}): una rata in più non ci sta.`)
    } else if (ratio <= 0.25 && em.months >= 1) {
      verdict = 'si'
      reasons.push(`La rata di ${fmt(monthly)} è il ${Math.round(ratio * 100)}% di quello che ti avanza ogni mese (${fmt(surplus)}).`)
    } else if (ratio <= 0.5) {
      verdict = 'si_ma'
      reasons.push(`La rata di ${fmt(monthly)} si prende il ${Math.round(ratio * 100)}% del tuo risparmio mensile (${fmt(surplus)}) per ${months} mesi.`)
    } else if (ratio <= 0.9) {
      verdict = 'aspetta'
      reasons.push(`La rata di ${fmt(monthly)} si mangerebbe quasi tutto il risparmio mensile (${fmt(surplus)}): ti resterebbe pochissimo margine.`)
    } else {
      verdict = 'no'
      reasons.push(`La rata di ${fmt(monthly)} è più di quanto ti avanza ogni mese (${fmt(surplus)}).`)
    }
    reasons.push('Controlla il TAEG del finanziamento: se non è 0%, alla fine paghi più del prezzo.')
  } else {
    // quanta parte del margine è saggio usare: tutto per una necessità, metà per un desiderio
    const share = need === 'necessario' ? 1 : need === 'utile' ? 0.75 : 0.5
    const comfortable = Math.max(0, safe.amount) * share
    // un desiderio che vale più di mezzo stipendio, senza un fondo emergenza decente, va pianificato
    const bigWish = need === 'desiderio' && income > 0 && price > income * 0.5 && em.months < 3

    if (price <= comfortable && !bigWish && (em.months >= 1 || price <= safe.amount * 0.15)) {
      verdict = 'si'
      reasons.push(`Questo mese puoi spendere ancora ${fmt(safe.amount)} oltre alle spese fisse e a quelle di tutti i giorni: dopo l'acquisto te ne resterebbero ${fmt(safe.amount - price)}.`)
    } else if (price <= safe.amount && !bigWish) {
      verdict = 'si_ma'
      reasons.push(`Ci stai dentro, ma usi il ${Math.round((price / Math.max(1, safe.amount)) * 100)}% del margine di questo mese: ti resterebbero ${fmt(safe.amount - price)} per ${safe.daysLeft} giorni.`)
    } else {
      // piano: accantonare la parte che manca usando metà del risparmio mensile (l'altra metà resta a fondo emergenza e obiettivi)
      const toSave = Math.max(price - comfortable, price * 0.25)
      const pace = need === 'necessario' ? surplus : surplus * 0.5
      if (pace > 0) {
        monthsToSave = Math.max(1, Math.ceil(toSave / pace))
        monthlySave = Math.ceil(toSave / monthsToSave)
      }
      if (price <= safe.amount) {
        reasons.push(`Questo mese ci staresti (${fmt(safe.amount)} di margine), ma costa il ${Math.round((price / income) * 100)}% delle tue entrate mensili e il fondo emergenza è ancora basso: ti lasceresti senza rete.`)
      } else {
        reasons.push(safe.amount > 0 ? `Questo mese hai ${fmt(safe.amount)} di margine: per questo acquisto non bastano.` : 'Questo mese non hai margine: tra spese fisse e spese di tutti i giorni i soldi del mese sono già impegnati.')
      }
      const limit = need === 'desiderio' ? 6 : 9
      if (monthsToSave !== null && monthsToSave <= limit) {
        verdict = 'aspetta'
        reasons.push(`Mettendo da parte ${fmt(monthlySave!)} al mese, in ${monthsToSave} ${monthsToSave === 1 ? 'mese' : 'mesi'} lo compri senza intaccare il margine di tutti i giorni.`)
      } else {
        verdict = 'no'
        if (surplus > 0) reasons.push(`Al ritmo attuale (${fmt(surplus)} risparmiati al mese) servirebbero ${monthsToSave} mesi: è troppo rispetto a quello che guadagni.`)
        else reasons.push('Oggi a fine mese non ti avanza niente: prima bisogna tagliare qualche spesa.')
      }
    }
  }

  // un debito caro cambia il conto: i soldi spesi oggi sono soldi che restano a interesse
  const dt = debtTotals(d)
  if (dt.worst && dt.worst.debt.rate >= 8 && need !== 'necessario') {
    reasons.push(
      `Hai ${dt.worst.debt.name} al ${dt.worst.debt.rate.toLocaleString('it-IT')}%: finché c'è, ogni euro speso per un desiderio è un euro che non chiude un debito che ti costa ${fmt(dt.worst.status.monthlyInterest)} al mese.`,
    )
    if (verdict === 'si') verdict = 'si_ma'
    else if (verdict === 'si_ma' && need === 'desiderio') verdict = 'aspetta'
  }

  // fondo emergenza: chi non ce l'ha deve stare più attento
  if (em.months < 1 && verdict !== 'no') {
    reasons.push(`Il fondo emergenza copre meno di un mese di spese: prima di spendere per ${need === 'necessario' ? 'altro' : 'desideri'}, conviene costruirlo.`)
    if (need === 'desiderio' && verdict === 'si') verdict = 'si_ma'
  } else if (em.months < em.targetMonths) {
    reasons.push(`Il fondo emergenza copre ${em.months.toLocaleString('it-IT', { maximumFractionDigits: 1 })} mesi su ${em.targetMonths} consigliati.`)
  }
  if (need === 'necessario' && (verdict === 'no' || verdict === 'aspetta')) {
    reasons.push('Se è davvero necessario, cerca alternative: usato, ricondizionato, modello precedente o rate a tasso zero (TAN e TAEG 0%).')
  }
  if (typ.source !== 'storico') {
    reasons.push('Hai ancora pochi mesi di movimenti: i calcoli usano anche le cifre che hai dichiarato nel profilo.')
  }

  return {
    verdict,
    item: input.item,
    price,
    need,
    monthly,
    safe: safe.amount,
    safeAfter: safe.amount - (monthly ?? price),
    surplus,
    income,
    workHours: hourly > 0 ? price / hourly : null,
    pctIncome: income > 0 ? price / income : null,
    emergencyMonths: em.months,
    emergencyTarget: em.targetMonths,
    monthsToSave,
    monthlySave,
    reasons,
    dataQuality: typ.source,
  }
}

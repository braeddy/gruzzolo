import { defaultSettings, type Account, type Category, type Debt, type Recurring, type Settings, type Transaction } from '../db'
import type { Data } from '../finance'
import { defaultCategories } from '../labels'
import { monthOf, shiftMonth, today } from '../dates'

// Dati finti per le prove automatiche: niente database, solo oggetti in memoria.
// Le date sono sempre relative a oggi, così le prove non scadono con il passare dei mesi.

export const categories: Category[] = defaultCategories.map((c, i) => ({ ...c, id: `cat-${i}-${c.name.toLowerCase().replace(/[^a-z]+/g, '-')}` }))

export const catId = (name: string) => categories.find((c) => c.name === name)!.id

export const conto: Account = { id: 'conto', name: 'Conto', kind: 'conto', emoji: '🏦', initialBalance: 100000, order: 1, createdAt: '2020-01-01T00:00:00.000Z' }
export const risparmi: Account = {
  id: 'risparmi',
  name: 'Risparmi',
  kind: 'risparmio',
  emoji: '🐷',
  initialBalance: 0,
  order: 2,
  createdAt: '2020-01-01T00:00:00.000Z',
}

/** un movimento, con il minimo indispensabile */
export function tx(p: Partial<Transaction> & Pick<Transaction, 'amount' | 'date'>): Transaction {
  return {
    id: p.id ?? `t-${p.date}-${p.amount}-${p.categoryId ?? ''}-${Math.random().toString(36).slice(2, 7)}`,
    kind: p.kind ?? 'uscita',
    accountId: p.accountId ?? 'conto',
    note: p.note ?? '',
    createdAt: '2024-01-01T00:00:00.000Z',
    ...p,
  }
}

/** lo stesso movimento negli ultimi `n` mesi chiusi (quelli che l'app usa per la media) */
export function monthly(n: number, p: Partial<Transaction> & Pick<Transaction, 'amount'>, day = '15'): Transaction[] {
  const now = monthOf(today())
  return Array.from({ length: n }, (_, i) => tx({ ...p, date: `${shiftMonth(now, -(i + 1))}-${day}` }))
}

export function recurring(p: Partial<Recurring> & Pick<Recurring, 'amount'>): Recurring {
  return {
    id: p.id ?? `r-${Math.random().toString(36).slice(2, 7)}`,
    kind: p.kind ?? 'uscita',
    accountId: p.accountId ?? 'conto',
    note: p.note ?? '',
    frequency: p.frequency ?? 'mensile',
    nextDate: p.nextDate ?? today(),
    active: p.active ?? true,
    createdAt: '2024-01-01T00:00:00.000Z',
    ...p,
  }
}

export function debt(p: Partial<Debt> & Pick<Debt, 'initialBalance'>): Debt {
  return {
    id: p.id ?? 'debito',
    name: p.name ?? 'Prestito',
    kind: p.kind ?? 'prestito',
    rate: p.rate ?? 0,
    monthly: p.monthly ?? 0,
    createdAt: '2024-01-01T00:00:00.000Z',
    ...p,
  }
}

export function data(p: Partial<Data> = {}): Data {
  const settings: Settings = { ...defaultSettings, ...p.settings, profile: { ...defaultSettings.profile, ...p.settings?.profile } }
  return {
    accounts: [conto, risparmi],
    transactions: [],
    categories,
    budgets: [],
    recurring: [],
    holdings: [],
    debts: [],
    valuations: [],
    memories: [],
    decisions: [],
    groups: [],
    ...p,
    settings,
  }
}

import { db, newId, nowIso, type Account, type Debt, type Holding, type Recurring, type Transaction } from './db'
import { addDays, addMonths, daysInMonth, today } from './dates'
import { defaultCategories, frequencyStep } from './labels'

// Tutte le scritture che toccano più tabelle passano da qui, così i conti tornano sempre.

/** effetto di un movimento sul valore di un investimento: comprare lo fa salire, vendere scendere */
function holdingDelta(tx: Pick<Transaction, 'kind' | 'amount' | 'holdingId'> | undefined, holdingId: string) {
  if (!tx || tx.holdingId !== holdingId) return 0
  if (tx.kind === 'investimento') return tx.amount
  if (tx.kind === 'disinvestimento') return -tx.amount
  return 0
}

function quantityDelta(tx: Pick<Transaction, 'kind' | 'quantity' | 'holdingId'> | undefined, holdingId: string) {
  if (!tx || tx.holdingId !== holdingId || !tx.quantity) return 0
  return tx.kind === 'investimento' ? tx.quantity : tx.kind === 'disinvestimento' ? -tx.quantity : 0
}

/** un solo valore al giorno per investimento (l'id fisso evita doppioni anche tra dispositivi sincronizzati) */
export async function putValuation(holdingId: string, value: number, date = today()) {
  await db.valuations.put({ id: `${holdingId}-${date}`, holdingId, date, value })
}

async function adjustHoldings(before: Transaction | undefined, after: Transaction | undefined) {
  const ids = new Set([before?.holdingId, after?.holdingId].filter(Boolean) as string[])
  for (const id of ids) {
    const delta = holdingDelta(after, id) - holdingDelta(before, id)
    if (!delta && !quantityDelta(after, id) && !quantityDelta(before, id)) continue
    const h = await db.holdings.get(id)
    if (!h) continue
    const quantity = h.quantity !== undefined ? Math.max(0, h.quantity + quantityDelta(after, id) - quantityDelta(before, id)) : undefined
    // con prezzo automatico il valore segue le quote; altrimenti si somma quanto speso
    const value = quantity !== undefined && h.price ? Math.round(quantity * h.price * 100) : Math.max(0, h.currentValue + delta)
    await db.holdings.update(id, { currentValue: value, quantity })
    await putValuation(id, value)
  }
}

export type TxInput = Omit<Transaction, 'id' | 'createdAt'> & { id?: string }

export async function saveTransaction(input: TxInput) {
  return db.transaction('rw', db.transactions, db.holdings, db.valuations, async () => {
    const before = input.id ? await db.transactions.get(input.id) : undefined
    const tx: Transaction = {
      ...input,
      id: input.id ?? newId(),
      createdAt: before?.createdAt ?? nowIso(),
    }
    await db.transactions.put(tx)
    await adjustHoldings(before, tx)
    return tx
  })
}

export async function deleteTransaction(id: string) {
  await db.transaction('rw', db.transactions, db.holdings, db.valuations, async () => {
    const before = await db.transactions.get(id)
    await db.transactions.delete(id)
    await adjustHoldings(before, undefined)
  })
}

export function nextOccurrence(r: Pick<Recurring, 'frequency' | 'every' | 'unit' | 'anchorDay'>, day: string) {
  const { n, unit } = frequencyStep(r)
  if (unit === 'giorni') return addDays(day, n)
  if (unit === 'settimane') return addDays(day, 7 * n)
  const next = addMonths(day, unit === 'anni' ? 12 * n : n)
  if (!r.anchorDay) return next
  // torna al giorno scelto quando il mese lo permette (31 → 28 febbraio → 31 marzo)
  const month = next.slice(0, 7)
  return `${month}-${String(Math.min(r.anchorDay, daysInMonth(month))).padStart(2, '0')}`
}

/** registra i movimenti ricorrenti arrivati a scadenza (stipendio, affitto, PAC...). Ritorna quanti ne ha creati */
export async function runRecurring() {
  const t = today()
  const due = await db.recurring.where('nextDate').belowOrEqual(t).toArray()
  let created = 0
  for (const r of due) {
    if (!r.active) continue
    let next = r.nextDate
    // al massimo un anno di arretrati, per sicurezza
    for (let i = 0; next <= t && i < 400; i++) {
      if (r.endDate && next > r.endDate) break
      await saveTransaction({
        // id fisso: se anche l'altro dispositivo lo registra, la sincronizzazione non crea doppioni
        id: `r-${r.id}-${next}`,
        kind: r.kind,
        amount: r.amount,
        accountId: r.accountId,
        toAccountId: r.toAccountId,
        holdingId: r.holdingId,
        categoryId: r.categoryId,
        debtId: r.debtId,
        date: next,
        note: r.note,
        recurringId: r.id,
      })
      created++
      next = nextOccurrence(r, next)
    }
    await db.recurring.update(r.id, { nextDate: next, active: !(r.endDate && next > r.endDate) })
  }
  return created
}

/** passaggio al budget unico: la somma dei budget per categoria diventa il budget del mese, se copre quasi tutte le spese */
export async function migrateMonthlyBudget(typicalExpense: number) {
  if (await db.local.get('budget-unico')) return
  const current = (await db.settings.get('monthlyBudget'))?.value as number | null | undefined
  if (current == null) {
    const sum = (await db.budgets.toArray()).reduce((s, b) => s + b.monthly, 0)
    if (sum > 0 && typicalExpense > 0 && sum >= typicalExpense * 0.5) await db.settings.put({ key: 'monthlyBudget', value: sum })
  }
  await db.local.put({ key: 'budget-unico', value: true })
}

export async function ensureCategories() {
  if ((await db.categories.count()) > 0) return
  await db.categories.bulkAdd(defaultCategories.map((c) => ({ ...c, id: `cat-${c.name.toLowerCase().replace(/[^a-z]+/g, '-')}` })))
}

export async function createAccount(a: Omit<Account, 'id' | 'createdAt' | 'order'>) {
  const order = (await db.accounts.count()) + 1
  const account: Account = { ...a, id: newId(), order, createdAt: nowIso() }
  await db.accounts.add(account)
  return account
}

export async function createHolding(h: Omit<Holding, 'id' | 'createdAt' | 'valueUpdatedAt'>) {
  const holding: Holding = { ...h, id: newId(), createdAt: nowIso(), valueUpdatedAt: today() }
  await db.holdings.add(holding)
  await putValuation(holding.id, holding.currentValue)
  return holding
}

export async function updateHoldingValue(id: string, value: number) {
  await db.holdings.update(id, { currentValue: value, valueUpdatedAt: today() })
  // un solo valore al giorno: l'ultimo vince
  const same = await db.valuations.where('holdingId').equals(id).filter((v) => v.date === today() && v.id !== `${id}-${today()}`).toArray()
  await db.valuations.bulkDelete(same.map((v) => v.id))
  await putValuation(id, value)
}

/** elimina un conto solo se non ha movimenti; altrimenti lo archivia */
export async function removeAccount(id: string) {
  const used =
    (await db.transactions.where('accountId').equals(id).count()) +
    (await db.transactions.where('toAccountId').equals(id).count())
  if (used > 0) await db.accounts.update(id, { archived: true })
  else await db.accounts.delete(id)
  await db.recurring.filter((r) => r.accountId === id || r.toAccountId === id).modify({ active: false })
}

export async function removeHolding(id: string) {
  const used = await db.transactions.where('holdingId').equals(id).count()
  if (used > 0) await db.holdings.update(id, { archived: true })
  else {
    await db.holdings.delete(id)
    await db.valuations.where('holdingId').equals(id).delete()
  }
  await db.recurring.filter((r) => r.holdingId === id).modify({ active: false })
}

// ---------- debiti ----------

/** la categoria delle rate: la crea se non c'è (chi usa l'app da prima non ce l'ha) */
export async function rateCategory() {
  const id = 'cat-rate-e-debiti'
  if (!(await db.categories.get(id))) await db.categories.put({ id, name: 'Rate e debiti', emoji: '🏦', group: 'necessita', order: 9.5 })
  return id
}

export type DebtInput = Omit<Debt, 'id' | 'createdAt'> & { id?: string }

/** salva un debito e, se vuoi, crea anche la rata come movimento programmato */
export async function saveDebt(input: DebtInput, auto?: { accountId: string; nextDate: string }) {
  const before = input.id ? await db.debts.get(input.id) : undefined
  const debt: Debt = { ...input, id: input.id ?? newId(), createdAt: before?.createdAt ?? nowIso() }
  await db.debts.put(debt)
  if (auto && debt.monthly > 0) {
    const categoryId = await rateCategory()
    const existing = (await db.recurring.toArray()).find((r) => r.debtId === debt.id)
    await db.recurring.put({
      id: existing?.id ?? newId(),
      kind: 'uscita',
      amount: debt.monthly,
      accountId: auto.accountId,
      categoryId,
      debtId: debt.id,
      note: `Rata ${debt.name}`,
      frequency: 'mensile',
      anchorDay: Number(auto.nextDate.slice(8)),
      nextDate: auto.nextDate,
      endDate: debt.endDate,
      active: true,
      createdAt: existing?.createdAt ?? nowIso(),
    })
  }
  return debt
}

/** registra una rata pagata: è un'uscita come le altre, ma collegata al debito */
export async function payDebt(debtId: string, amount: number, accountId: string, date = today()) {
  const debt = await db.debts.get(debtId)
  return saveTransaction({
    kind: 'uscita',
    amount,
    accountId,
    categoryId: await rateCategory(),
    debtId,
    date,
    note: debt ? `Rata ${debt.name}` : 'Rata',
  })
}

/** toglie il debito: le rate già registrate restano (sono soldi usciti davvero) ma si scollegano */
export async function removeDebt(id: string) {
  await db.transaction('rw', db.debts, db.transactions, db.recurring, async () => {
    const linked = await db.transactions.where('debtId').equals(id).toArray()
    for (const t of linked) await db.transactions.update(t.id, { debtId: undefined })
    for (const r of (await db.recurring.toArray()).filter((r) => r.debtId === id)) await db.recurring.delete(r.id)
    await db.debts.delete(id)
  })
}

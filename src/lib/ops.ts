import { db, setSetting, newId, nowIso, type Account, type CategoryGroup, type Holding, type InvestTargets, type Recurring, type Trade, type Transaction, type Valuation } from './db'
import { addDays, addMonths, daysInMonth, today } from './dates'
import { defaultCategories, frequencyStep } from './labels'
import { offerUndo } from './undo'

// Tutte le scritture che toccano più tabelle passano da qui, così i conti tornano sempre.

export type TxInput = Omit<Transaction, 'id' | 'createdAt'> & { id?: string }

export async function saveTransaction(input: TxInput) {
  const before = input.id ? await db.transactions.get(input.id) : undefined
  const tx: Transaction = { ...input, id: input.id ?? newId(), createdAt: before?.createdAt ?? nowIso() }
  await db.transactions.put(tx)
  return tx
}

export async function deleteTransaction(id: string) {
  await db.transactions.delete(id)
}

/** elimina subito e lascia qualche secondo per tornare indietro. Rimetterlo è una modifica più recente dell'eliminazione: la sincronizzazione lo tiene */
export async function removeTransaction(tx: Transaction) {
  await deleteTransaction(tx.id)
  offerUndo('Movimento eliminato', () => db.transactions.put(tx))
}

export async function removeRecurring(r: Recurring) {
  await db.recurring.delete(r.id)
  offerUndo('Eliminato. I movimenti già registrati restano', () => db.recurring.put(r))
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

/** registra i movimenti ricorrenti arrivati a scadenza (stipendio, affitto...). Ritorna quanti ne ha creati */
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

/** quando la Home cambia del tutto si riparte da quella essenziale (una volta sola) */
export async function migrateHome() {
  if (await db.local.get('home-3')) return
  await db.settings.delete('homeWidgets')
  await db.local.put({ key: 'home-3', value: true })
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

/** elimina un conto solo se non ha movimenti; altrimenti lo archivia */
export async function removeAccount(id: string) {
  const used =
    (await db.transactions.where('accountId').equals(id).count()) +
    (await db.transactions.where('toAccountId').equals(id).count())
  if (used > 0) await db.accounts.update(id, { archived: true })
  else await db.accounts.delete(id)
  await db.recurring.filter((r) => r.accountId === id || r.toAccountId === id).modify({ active: false })
}

// ---------- categorie ----------

/**
 * una categoria nuova, creata anche al volo mentre scrivi una spesa. Se ce n'è già una con lo stesso nome si usa quella
 * (se era archiviata torna in uso): due «Palestra» sarebbero due voci da sommare a mano
 */
export async function createCategory(input: { name: string; emoji: string; group: CategoryGroup }) {
  const name = input.name.trim()
  const same = (await db.categories.toArray()).find((c) => c.name.trim().toLowerCase() === name.toLowerCase() && (c.group === 'entrata') === (input.group === 'entrata'))
  if (same) {
    if (same.archived) await db.categories.update(same.id, { archived: false })
    return same.id
  }
  const order = Math.max(0, ...(await db.categories.toArray()).map((c) => c.order)) + 1
  const id = newId()
  await db.categories.add({ id, name, emoji: input.emoji || '🔸', group: input.group, order })
  return id
}

/** nome, icona e (per le uscite) necessità o desiderio di una categoria personale, con «Annulla» */
export async function updateCategory(id: string, v: { name: string; emoji: string; group?: CategoryGroup }) {
  const before = await db.categories.get(id)
  if (!before) return
  const name = v.name.trim() || before.name
  const clash = (await db.categories.toArray()).find((c) => c.id !== id && !c.archived && c.name.trim().toLowerCase() === name.toLowerCase() && (c.group === 'entrata') === (before.group === 'entrata'))
  if (clash) throw new Error(`C’è già una categoria «${clash.name}».`)
  await db.categories.update(id, { name, emoji: v.emoji || before.emoji, group: v.group ?? before.group })
  offerUndo(`«${name}» cambiata`, () => db.categories.put(before))
}

/**
 * nasconde una categoria dalle scelte: i movimenti che la usano la tengono, il suo limite di budget si toglie.
 * Niente conferma: si fa subito, con «Annulla» per qualche secondo
 */
export async function hideCategory(id: string) {
  const before = await db.categories.get(id)
  if (!before) return
  const budget = await db.budgets.get(id)
  await db.transaction('rw', db.categories, db.budgets, async () => {
    await db.categories.update(id, { archived: true })
    await db.budgets.delete(id)
  })
  offerUndo(`«${before.name}» nascosta`, async () => {
    await db.categories.update(id, { archived: false })
    if (budget) await db.budgets.put(budget)
  })
}

/** rimette tra le scelte una categoria nascosta */
export async function showCategory(id: string) {
  await db.categories.update(id, { archived: false })
}

// ---------- budget ----------

/**
 * il budget del mese scritto a mano. 0 vuol dire «nessun budget»: chi lo cancella non vuole che torni quello consigliato
 * (prima, con la cifra vuota, ricompariva il budget calcolato dalle entrate)
 */
export async function saveMonthlyBudget(cents: number) {
  await db.transaction('rw', db.settings, async () => {
    await setSetting('monthlyBudget', cents > 0 ? cents : null)
    await setSetting('budgetMode', cents > 0 ? 'scelto' : 'nessuno')
  })
}

// ---------- investimenti: tabelle loro, mai `transactions` ----------

export type HoldingInput = Pick<Holding, 'name' | 'kind' | 'byQuantity' | 'symbol' | 'note'>

/** `first`: il primo acquisto, scritto nello stesso modulo */
export async function createHolding(input: HoldingInput, first?: Pick<Trade, 'date' | 'amount' | 'quantity' | 'fee'>) {
  const h: Holding = { ...input, id: newId(), initialInvested: 0, currentValue: 0, valueUpdatedAt: nowIso(), createdAt: nowIso() }
  await db.transaction('rw', db.holdings, db.trades, async () => {
    await db.holdings.add(h)
    if (first) await db.trades.add({ ...first, id: newId(), holdingId: h.id, kind: 'acquisto', createdAt: nowIso() })
  })
  return h
}

/** via l'investimento con le sue operazioni e i valori scritti a mano; «Annulla» rimette tutto */
export async function removeHolding(h: Holding) {
  const trades = await db.trades.where('holdingId').equals(h.id).toArray()
  const valuations = await db.valuations.where('holdingId').equals(h.id).toArray()
  await db.transaction('rw', db.holdings, db.trades, db.valuations, async () => {
    await db.trades.bulkDelete(trades.map((t) => t.id))
    await db.valuations.bulkDelete(valuations.map((v) => v.id))
    await db.holdings.delete(h.id)
  })
  offerUndo(`${h.name}: eliminato`, () =>
    db.transaction('rw', db.holdings, db.trades, db.valuations, async () => {
      await db.holdings.put(h)
      await db.trades.bulkPut(trades)
      await db.valuations.bulkPut(valuations)
    }),
  )
}

export async function saveTrade(input: Omit<Trade, 'id' | 'createdAt'> & { id?: string }) {
  const before = input.id ? await db.trades.get(input.id) : undefined
  await db.trades.put({ ...input, id: input.id ?? newId(), createdAt: before?.createdAt ?? nowIso() })
}

export async function removeTrade(t: Trade) {
  await db.trades.delete(t.id)
  offerUndo('Operazione eliminata', () => db.trades.put(t))
}

/** quanto vale tutto in un certo giorno, scritto a mano: uno al giorno, l'ultimo vince */
export async function saveValuation(holdingId: string, date: string, value: number) {
  await db.valuations.put({ id: `v-${holdingId}-${date}`, holdingId, date, value, at: nowIso() })
}

export async function removeValuation(v: Valuation) {
  await db.valuations.delete(v.id)
  offerUndo('Valore eliminato', () => db.valuations.put(v))
}

export async function saveInvestTargets(targets: InvestTargets) {
  await setSetting('investTargets', targets)
}

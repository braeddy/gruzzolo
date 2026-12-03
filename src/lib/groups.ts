import type { ImportedGroup } from './groupImport'
import { safePhoto } from './photo'
import { useEffect, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  db,
  getSettings,
  newId,
  nowIso,
  type GroupCategory,
  type GroupExpense,
  type GroupInfo,
  type GroupMember,
  type GroupPayment,
  type GroupRecord,
  type GroupRecordRow,
  type GroupRow,
  type PayInfo,
  type SplitMode,
  type Transaction,
} from './db'
import { decryptJson, deriveKeys, encryptJson, newCode, normalizeCode, type Keys } from './crypto'
import { toDay, today } from './dates'
import { accountKinds } from './labels'
import { offerUndo } from './undo'

// Spese condivise tra amici (stile Splitwise), senza account.
//
// Ogni gruppo ha un codice segreto di 24 caratteri: da lui si ricavano indirizzo, password e chiave di cifratura,
// come per la sincronizzazione personale. Sul server ogni spesa, pagamento o persona è un record cifrato separato;
// chi ha il gruppo aperto chiede le novità ogni 3 secondi, così vede le modifiche degli altri quasi subito.
//
// La tua parte di ogni spesa diventa da sola un tuo movimento (mirrorGroup), su un conto "gruppo" creato apposta
// il cui saldo è sempre uguale a quanto ti devono (+) o devi (−) nel gruppo.

const api = '/api/group'
const salt = 'gruzzolo-gruppo'
export const groupCodeLength = 24

export const groupCategories: Record<GroupCategory, { label: string; emoji: string; personal: string }> = {
  spesa: { label: 'Spesa', emoji: '🛒', personal: 'Spesa' },
  ristoranti: { label: 'Ristoranti', emoji: '🍕', personal: 'Ristoranti' },
  casa: { label: 'Casa', emoji: '🏠', personal: 'Casa e affitto' },
  bollette: { label: 'Bollette', emoji: '💡', personal: 'Bollette' },
  trasporti: { label: 'Trasporti', emoji: '🚗', personal: 'Trasporti' },
  viaggi: { label: 'Viaggi', emoji: '✈️', personal: 'Viaggi' },
  svago: { label: 'Svago', emoji: '🎉', personal: 'Svago e uscite' },
  altro: { label: 'Altro', emoji: '📦', personal: 'Altro' },
}

export const groupEmojis = ['🏠', '🏖️', '🍕', '✈️', '🎉', '👨‍👩‍👧', '⚽', '💼', '🎓', '🚗']

const categoryWords: [RegExp, GroupCategory][] = [
  [/supermerc|spesa|conad|coop|esselunga|lidl|carrefour|eurospin|aldi|alimentari/, 'spesa'],
  [/pizza|ristorante|sushi|cena|pranzo|kebab|burger|trattoria|osteria|aperitivo|spritz|bar\b|caff[eè]|colazione|birra/, 'ristoranti'],
  [/affitto|condominio|mobili|ikea|pulizie|casa/, 'casa'],
  [/luce|gas|bolletta|acqua|internet|wifi|fibra|tari/, 'bollette'],
  [/benzina|diesel|autostrada|treno|bus|metro|taxi|uber|parcheggio|noleggio|traghetto/, 'trasporti'],
  [/volo|hotel|airbnb|vacanza|viaggio|booking|ostello|campeggio/, 'viaggi'],
  [/cinema|concerto|discoteca|serata|teatro|museo|regalo|festa|biglietti/, 'svago'],
]

export interface GroupCategoryView {
  /** per raggruppare: una categoria fissa, o `c:` più il nome scritto */
  key: string
  label: string
  emoji: string
}

const customKey = (name: string) => `c:${name.trim().toLowerCase()}`

type FixedInfo = Pick<GroupInfo, 'fixed'>

/** una categoria fissa come la vede il gruppo: con il nome e l'icona scelti nelle impostazioni, se cambiati */
export function fixedView(info: FixedInfo | undefined, key: GroupCategory) {
  const base = groupCategories[key] ?? groupCategories.altro
  const own = info?.fixed && typeof info.fixed === 'object' ? info.fixed[key] : undefined
  const name = typeof own?.name === 'string' ? own.name.trim() : ''
  const emoji = typeof own?.emoji === 'string' ? own.emoji : ''
  return { label: name || base.label, emoji: emoji || base.emoji, hidden: key !== 'altro' && own?.hidden === true, changed: !!(name || emoji) }
}

/** la categoria di una spesa come si mostra: quella scritta da voi, se c'è, altrimenti una delle fisse */
export function expenseCategory(e: Pick<GroupExpense, 'category' | 'custom'>, info?: FixedInfo): GroupCategoryView {
  // arriva dai telefoni degli altri: se non è un nome vero si usa la categoria fissa
  const name = typeof e.custom?.name === 'string' ? e.custom.name.trim() : ''
  if (name) return { key: customKey(name), label: name, emoji: typeof e.custom?.emoji === 'string' && e.custom.emoji ? e.custom.emoji : '🔸' }
  const key: GroupCategory = e.category in groupCategories ? e.category : 'altro'
  const c = fixedView(info, key)
  return { key, label: c.label, emoji: c.emoji }
}

/** le categorie scritte da voi già usate nel gruppo, dalla più recente: si riscelgono con un tocco */
export function customCategories(expenses: GroupExpense[]): { name: string; emoji: string }[] {
  const seen = new Map<string, { name: string; emoji: string }>()
  for (const e of [...expenses].sort((a, b) => b.at - a.at)) {
    if (!e.custom) continue
    const { key, label: name, emoji } = expenseCategory(e)
    if (key.startsWith('c:') && !seen.has(key)) seen.set(key, { name, emoji })
  }
  return [...seen.values()]
}

export interface GroupLabel {
  name: string
  emoji: string
}

/** una delle categorie fisse con questo nome («Viaggi», o il nome che le avete dato): scriverla a mano non crea un doppione */
export function fixedCategoryNamed(name: string, info?: FixedInfo): GroupCategory | undefined {
  const n = name.trim().toLowerCase()
  const keys = Object.keys(groupCategories) as GroupCategory[]
  return (
    keys.find((k) => fixedView(info, k).label.toLowerCase() === n) ??
    keys.find((k) => !fixedView(info, k).changed && (groupCategories[k].label.toLowerCase() === n || groupCategories[k].personal.toLowerCase() === n))
  )
}

/** le otto categorie fisse come le vede il gruppo, con quante spese le usano: per cambiarle dalle impostazioni */
export function groupFixedCategories(info: FixedInfo, expenses: GroupExpense[]) {
  return (Object.keys(groupCategories) as GroupCategory[]).map((key) => ({
    key,
    ...fixedView(info, key),
    count: expenses.filter((e) => expenseCategory(e).key === key).length,
  }))
}

/**
 * Le categorie scritte da voi in un gruppo, con quante spese le usano: prima quelle salvate dalle impostazioni
 * (GroupInfo.categories), poi le altre già usate nelle spese.
 */
export function groupLabels(info: Pick<GroupInfo, 'categories'>, expenses: GroupExpense[]): (GroupLabel & { count: number })[] {
  const out = new Map<string, GroupLabel & { count: number }>()
  for (const c of Array.isArray(info.categories) ? info.categories : []) {
    const v = expenseCategory({ category: 'altro', custom: c })
    if (v.key.startsWith('c:') && !out.has(v.key)) out.set(v.key, { name: v.label, emoji: v.emoji, count: 0 })
  }
  for (const c of customCategories(expenses)) if (!out.has(customKey(c.name))) out.set(customKey(c.name), { ...c, count: 0 })
  for (const e of expenses) {
    const found = out.get(expenseCategory(e).key)
    if (found) found.count++
  }
  return [...out.values()]
}

/**
 * Le spese con la categoria `from`, riscritte con `to` (null = tolta: torna quella fissa che si indovina dal titolo).
 * Riscriverle cambia l'ultima modifica (`at`): per quelle di prima della 3.10.1, che usano `at` per decidere se vanno
 * nel mese (beforeJoin), si scrive il giorno in cui erano state scritte, così per nessuno cambia niente.
 */
export function relabelExpenses(expenses: GroupExpense[], payments: GroupPayment[], from: string, to: GroupLabel | null, info?: FixedInfo): Draft<GroupExpense>[] {
  const key = customKey(from)
  const batches = importBatches([...expenses, ...payments])
  const fixed = to ? fixedCategoryNamed(to.name, info) : undefined
  return expenses
    .filter((e) => expenseCategory(e).key === key)
    .map((e) => {
      const { at, by: _by, custom: _custom, ...rest } = e
      const added = e.added ?? (batches.has(at) ? e.date : toDay(new Date(at)))
      if (!to) return { ...rest, added, category: guessGroupCategory(e.title) ?? 'altro' }
      if (fixed) return { ...rest, added, category: fixed }
      return { ...rest, added, category: 'altro', custom: { name: to.name.trim(), emoji: to.emoji || '🔸' } }
    })
}

const draftOf = <T extends GroupRecord>(r: T) => {
  const { at: _at, by: _by, ...rest } = r
  return rest as unknown as Draft<T>
}

/**
 * aggiunge (from = null) o cambia una categoria del gruppo, per tutti: se cambia il nome, cambia anche nelle spese.
 * Con «Annulla» per qualche secondo, come le altre azioni rapide.
 */
export async function saveGroupLabel(id: string, state: GroupState, from: string | null, to: GroupLabel) {
  const name = to.name.trim()
  if (!name) throw new Error('Scrivi un nome per la categoria.')
  const fixed = fixedCategoryNamed(name, state.info)
  if (!from && fixed) throw new Error(`«${fixedView(state.info, fixed).label}» c’è già tra le categorie del gruppo.`)
  const list = (Array.isArray(state.info.categories) ? state.info.categories : []).filter((c) => customKey(c.name) !== customKey(name) && (!from || customKey(c.name) !== customKey(from)))
  const next = fixed ? list : [...list, { name, emoji: to.emoji || '🔸' }]
  const { categories: _old, ...info } = draftOf(state.info)
  const moved = from ? relabelExpenses(state.expenses, state.payments, from, { name, emoji: to.emoji }, state.info) : []
  const undo = [draftOf(state.info), ...state.expenses.filter((e) => moved.some((m) => m.id === e.id)).map(draftOf)]
  await saveRecords(id, [next.length ? { ...info, categories: next } : info, ...moved])
  if (from) offerUndo(moved.length ? `Categoria cambiata in ${moved.length === 1 ? 'una spesa' : `${moved.length} spese`}` : 'Categoria cambiata', () => saveRecords(id, undo))
}

/**
 * cambia nome e icona di una categoria fissa per tutto il gruppo, o la nasconde dalle scelte: le spese non si
 * riscrivono (dicono solo quale fissa è), quindi chi ha una versione vecchia vede i nomi di sempre.
 */
export async function saveFixedCategory(id: string, state: GroupState, key: GroupCategory, to: { name?: string; emoji?: string; hidden?: boolean }) {
  const base = groupCategories[key]
  const now = fixedView(state.info, key)
  const name = (to.name ?? now.label).trim()
  if (!name) throw new Error('Scrivi un nome per la categoria.')
  const other = fixedCategoryNamed(name, state.info)
  if ((other && other !== key) || groupLabels(state.info, state.expenses).some((c) => customKey(c.name) === customKey(name)))
    throw new Error(`C’è già una categoria «${name}» in questo gruppo.`)
  if (key === 'altro' && to.hidden) throw new Error('«Altro» resta sempre: è dove finisce una spesa quando non c’è niente di meglio.')
  const emoji = to.emoji ?? now.emoji
  const hidden = to.hidden ?? now.hidden
  const own = {
    ...(name !== base.label ? { name } : {}),
    ...(emoji && emoji !== base.emoji ? { emoji } : {}),
    ...(hidden ? { hidden: true } : {}),
  }
  const { fixed: old, ...info } = draftOf(state.info)
  const fixed = { ...(old && typeof old === 'object' ? old : {}) }
  if (Object.keys(own).length) fixed[key] = own
  else delete fixed[key]
  await saveRecords(id, [Object.keys(fixed).length ? { ...info, fixed } : info])
  const undo = draftOf(state.info)
  offerUndo(to.hidden === true ? `«${now.label}» nascosta` : to.hidden === false ? `«${now.label}» rimessa` : 'Categoria cambiata', () => saveRecords(id, [undo]))
}

/** toglie una categoria del gruppo, per tutti: le sue spese tornano a una categoria fissa (si indovina dal titolo) */
export async function removeGroupLabel(id: string, state: GroupState, name: string) {
  const { categories: _old, ...info } = draftOf(state.info)
  const list = (Array.isArray(state.info.categories) ? state.info.categories : []).filter((c) => customKey(c.name) !== customKey(name))
  const moved = relabelExpenses(state.expenses, state.payments, name, null, state.info)
  const undo = [draftOf(state.info), ...state.expenses.filter((e) => moved.some((m) => m.id === e.id)).map(draftOf)]
  await saveRecords(id, [list.length ? { ...info, categories: list } : info, ...moved])
  offerUndo(`«${name.trim()}» tolta${moved.length ? `: ${moved.length === 1 ? 'la sua spesa torna' : `le sue ${moved.length} spese tornano`} a una categoria fissa` : ''}`, () => saveRecords(id, undo))
}

/** dal titolo di una spesa indovina il tipo: se non è sicuro non dice niente */
export function guessGroupCategory(title: string): GroupCategory | null {
  const t = title.toLowerCase()
  return categoryWords.find(([re]) => re.test(t))?.[1] ?? null
}

const prefixOf = (groupId: string) => `g-${groupId.slice(0, 12)}-`
export const groupAccountId = (groupId: string) => `grp-${groupId.slice(0, 16)}`
const recIdOf = (r: GroupRecord) => (r.type === 'info' ? 'info' : r.id)

/** il gruppo da cui arriva un movimento creato da solo (id che inizia con g-) */
export function groupOfTransaction(groups: GroupRow[], txId: string) {
  return txId.startsWith('g-') ? groups.find((g) => txId.startsWith(prefixOf(g.id))) : undefined
}

// ---------- stato del gruppo: saldi e "chi deve a chi" ----------

export interface Transfer {
  from: string
  to: string
  amount: number
}

export interface MemberStat {
  id: string
  name: string
  /** quanto ha tirato fuori lui per le spese del gruppo */
  paid: number
  /** quanto gli toccava davvero */
  share: number
  /** quanto gli devono (+) o deve (−), contando anche i soldi già restituiti */
  balance: number
}

export interface GroupState {
  info: GroupInfo
  /** le persone che si possono scegliere (senza quelle tolte dal gruppo) */
  members: GroupMember[]
  /** tutte, anche quelle tolte */
  allMembers: GroupMember[]
  /** nome di ogni persona (anche se il record non è ancora arrivato) */
  name: (id: string) => string
  /** il nome vero, anche per te (name scrive "Tu") */
  fullName: (id: string) => string
  /** il colore della persona (0-5): segue l'ordine in cui si è entrati, quindi è lo stesso su tutti i telefoni */
  tone: (id: string) => number
  /** la foto profilo della persona, se l'ha messa */
  photo: (id: string) => string | undefined
  expenses: GroupExpense[]
  payments: GroupPayment[]
  balances: Map<string, number>
  transfers: Transfer[]
  myBalance: number
  /** tutto quello che il gruppo ha speso */
  total: number
  /** la tua parte di tutte le spese */
  myShare: number
  /** persona per persona: quanto ha pagato, quanto le toccava, a che punto è */
  stats: MemberStat[]
  lastActivity: number
}

export function groupState(records: GroupRecord[], me: string): GroupState {
  let info: GroupInfo = { type: 'info', name: 'Gruppo', emoji: '👥', createdAt: '', at: 0, by: '' }
  const members: GroupMember[] = []
  const expenses: GroupExpense[] = []
  const payments: GroupPayment[] = []
  let lastActivity = 0
  for (const r of records) {
    lastActivity = Math.max(lastActivity, r.at)
    if (r.type === 'info') info = r
    else if (r.type === 'member') members.push(r)
    else if (r.type === 'expense' && !r.deleted) expenses.push(r)
    else if (r.type === 'payment' && !r.deleted) payments.push(r)
  }
  members.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.name.localeCompare(b.name))
  const names = new Map(members.map((m) => [m.id, m.name]))
  const balances = new Map<string, number>(members.map((m) => [m.id, 0]))
  const paid = new Map<string, number>()
  const owed = new Map<string, number>()
  const add = (id: string, v: number) => balances.set(id, (balances.get(id) ?? 0) + v)
  for (const e of expenses) {
    add(e.paidBy, e.amount)
    paid.set(e.paidBy, (paid.get(e.paidBy) ?? 0) + e.amount)
    for (const [id, share] of Object.entries(e.shares)) {
      add(id, -share)
      owed.set(id, (owed.get(id) ?? 0) + share)
    }
  }
  // chi dà soldi a un altro riduce il suo debito (o aumenta il suo credito)
  for (const p of payments) {
    add(p.from, p.amount)
    add(p.to, -p.amount)
  }
  const newest = (a: { date: string; at: number }, b: { date: string; at: number }) => b.date.localeCompare(a.date) || b.at - a.at
  expenses.sort(newest)
  payments.sort(newest)
  const active = members.filter((m) => !m.left)
  const fullName = (id: string) => names.get(id) ?? 'Qualcuno'
  return {
    info,
    members: active,
    allMembers: members,
    name: (id) => (id === me ? 'Tu' : fullName(id)),
    fullName,
    tone: (id) => Math.max(0, members.findIndex((m) => m.id === id)) % 6,
    photo: (id) => safePhoto(members.find((m) => m.id === id)?.photo),
    expenses,
    payments,
    balances,
    transfers: settle(balances),
    myBalance: balances.get(me) ?? 0,
    total: expenses.reduce((s, e) => s + e.amount, 0),
    myShare: owed.get(me) ?? 0,
    stats: members
      // chi è stato tolto dal gruppo resta in elenco solo se c'è ancora qualcosa da sistemare
      .filter((m) => !m.left || (balances.get(m.id) ?? 0) !== 0)
      .map((m) => ({ id: m.id, name: m.name, paid: paid.get(m.id) ?? 0, share: owed.get(m.id) ?? 0, balance: balances.get(m.id) ?? 0 })),
    lastActivity,
  }
}

/** il minor numero di passaggi di soldi per pareggiare tutti */
export function settle(balances: Map<string, number>): Transfer[] {
  const creditors = [...balances].filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }))
  const debtors = [...balances].filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }))
  creditors.sort((a, b) => b.v - a.v)
  debtors.sort((a, b) => b.v - a.v)
  const out: Transfer[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v)
    if (amount > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount })
    debtors[i].v -= amount
    creditors[j].v -= amount
    if (debtors[i].v === 0) i++
    if (creditors[j].v === 0) j++
  }
  return out
}

/** divide in parti uguali; i centesimi che avanzano vanno ai primi della lista */
export function splitEqually(amount: number, ids: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  if (!ids.length) return out
  const base = Math.floor(amount / ids.length)
  let rest = amount - base * ids.length
  for (const id of ids) {
    out[id] = base + (rest > 0 ? 1 : 0)
    if (rest > 0) rest--
  }
  return out
}

/** divide in proporzione (percentuali o quote): i centesimi che avanzano vanno a chi ha perso di più arrotondando, così il totale torna sempre */
export function splitByWeights(amount: number, weights: Record<string, number>): Record<string, number> {
  const ids = Object.keys(weights).filter((id) => weights[id] > 0)
  const total = ids.reduce((s, id) => s + weights[id], 0)
  const out: Record<string, number> = {}
  if (!ids.length || total <= 0) return out
  const exact = ids.map((id) => ({ id, value: (amount * weights[id]) / total }))
  for (const x of exact) out[x.id] = Math.floor(x.value)
  let rest = amount - ids.reduce((s, id) => s + out[id], 0)
  for (const x of [...exact].sort((a, b) => b.value - Math.floor(b.value) - (a.value - Math.floor(a.value)))) {
    if (rest <= 0) break
    out[x.id]++
    rest--
  }
  return out
}

export interface SplitResult {
  shares: Record<string, number>
  /** cosa non torna, detto in italiano (null se è tutto a posto) */
  problem: string | null
}

const euro = (c: number) => `${(c / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

/**
 * Da quello che l'utente ha scritto a quanto tocca a ciascuno.
 * values: con "cifre" i centesimi di ognuno, con "percentuali" i punti percentuali, con "quote" il numero di quote.
 */
export function computeSplit(amount: number, mode: SplitMode, ids: string[], values: Record<string, number>): SplitResult {
  if (!ids.length) return { shares: {}, problem: 'Scegli tra chi va divisa la spesa.' }
  if (mode === 'uguale') return { shares: splitEqually(amount, ids), problem: null }
  const picked = Object.fromEntries(ids.map((id) => [id, Math.max(0, values[id] ?? 0)]))
  const total = ids.reduce((s, id) => s + picked[id], 0)
  if (mode === 'cifre') {
    if (total < amount) return { shares: picked, problem: `Mancano ${euro(amount - total)}: le cifre devono fare in tutto ${euro(amount)}.` }
    if (total > amount) return { shares: picked, problem: `Le cifre superano il totale di ${euro(total - amount)}.` }
    return { shares: picked, problem: null }
  }
  if (mode === 'percentuali') {
    const left = Math.round((100 - total) * 100) / 100
    if (Math.abs(left) >= 0.01) {
      const text = Math.abs(left).toLocaleString('it-IT', { maximumFractionDigits: 2 })
      return { shares: splitByWeights(amount, picked), problem: left > 0 ? `Manca il ${text}%: le percentuali devono fare 100.` : `Le percentuali superano 100 del ${text}%.` }
    }
    return { shares: splitByWeights(amount, picked), problem: null }
  }
  if (total <= 0) return { shares: {}, problem: 'Dai almeno una quota a qualcuno.' }
  return { shares: splitByWeights(amount, picked), problem: null }
}

// ---------- stato della connessione (pallino "in tempo reale") ----------

export type LiveStatus = 'carico' | 'ok' | 'offline' | 'errore' | 'eliminato'
const statuses = new Map<string, LiveStatus>()
const listeners = new Set<() => void>()

function setStatus(id: string, s: LiveStatus) {
  if (statuses.get(id) === s) return
  statuses.set(id, s)
  listeners.forEach((l) => l())
}

export function useGroupStatus(id: string) {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => statuses.get(id) ?? 'carico',
  )
}

// ---------- server ----------

class GroupError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const keyCache = new Map<string, Promise<Keys>>()
/** id sul server, chiave per entrare e chiave per cifrare, ricavati dal codice del gruppo (anche per gli allegati) */
export function groupKeys(code: string) {
  let k = keyCache.get(code)
  if (!k) {
    k = deriveKeys(code, salt)
    keyCache.set(code, k)
  }
  return k
}

interface ServerRecord {
  seq: number
  id: string
  data: string
}

async function call<T>(keys: Keys, method: 'GET' | 'POST' | 'DELETE', body?: unknown, query = ''): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${api}/${keys.id}${query}`, {
      method,
      headers: { Authorization: `Bearer ${keys.auth}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new GroupError('Sei offline: le modifiche partiranno appena torna internet.', 0)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg =
      res.status === 404
        ? 'Gruppo non trovato: controlla il codice.'
        : res.status === 403
          ? 'Il codice non è valido.'
          : res.status === 413
            ? 'Il gruppo ha troppe spese.'
            : 'Il server dei gruppi non risponde. Riprovo tra poco.'
    throw new GroupError(msg, res.status)
  }
  return data as T
}

async function seal(keys: Keys, records: GroupRecord[]) {
  return Promise.all(records.map(async (r) => ({ id: recIdOf(r), data: await encryptJson(keys.key, r, false) })))
}

async function fetchAll(keys: Keys, since: number) {
  const out: { seq: number; id: string; record: GroupRecord }[] = []
  for (;;) {
    const res = await call<{ records: ServerRecord[]; more: boolean }>(keys, 'GET', undefined, `?since=${since}`)
    for (const r of res.records) {
      since = Math.max(since, r.seq)
      try {
        out.push({ seq: r.seq, id: r.id, record: await decryptJson<GroupRecord>(keys.key, r.data, false) })
      } catch {
        // record illeggibile (scritto con un altro codice): si salta
      }
    }
    if (!res.more) return { records: out, last: since }
  }
}

const seqKey = (id: string) => `gseq:${id}`
const seenKey = (id: string) => `gseen:${id}`

// ---------- scaricare e inviare ----------

/** manda al server le modifiche fatte qui e non ancora partite */
async function pushPending(g: GroupRow, keys: Keys) {
  const pending = await db.groupRecords
    .where('groupId')
    .equals(g.id)
    .filter((r) => !!r.pending)
    .toArray()
  for (let i = 0; i < pending.length; i += 50) {
    const chunk = pending.slice(i, i + 50)
    await call(keys, 'POST', { records: await seal(keys, chunk.map((r) => r.data)) })
    for (const r of chunk) {
      // se nel frattempo è stato modificato di nuovo, resta in attesa del prossimo giro
      const now = await db.groupRecords.get([g.id, r.recId])
      if (now?.data.at === r.data.at) await db.groupRecords.put({ groupId: g.id, recId: r.recId, data: r.data })
    }
  }
}

async function pullOnce(id: string) {
  const g = await db.groups.get(id)
  if (!g) return
  if (!navigator.onLine) return setStatus(id, 'offline')
  try {
    const keys = await groupKeys(g.code)
    await pushPending(g, keys)
    const since = ((await db.local.get(seqKey(id)))?.value as number | undefined) ?? 0
    const { records, last } = await fetchAll(keys, since)
    const rows: GroupRecordRow[] = []
    for (const r of records) {
      const local = await db.groupRecords.get([id, r.id])
      // una modifica fatta qui e non ancora partita vince se è più recente
      if (local?.pending && local.data.at >= r.record.at) continue
      rows.push({ groupId: id, recId: r.id, data: r.record })
    }
    if (rows.length) await db.groupRecords.bulkPut(rows)
    if (last !== since) await db.local.put({ key: seqKey(id), value: last })
    setStatus(id, 'ok')
    if (rows.length) await mirrorGroup(id)
  } catch (e) {
    const err = e as GroupError
    setStatus(id, err.status === 0 ? 'offline' : err.status === 404 ? 'eliminato' : 'errore')
  }
}

const running = new Map<string, Promise<void>>()
const again = new Set<string>()

/** scarica le novità del gruppo (e invia le modifiche in attesa). Se è già in corso, ripete una volta alla fine */
export function pullGroup(id: string): Promise<void> {
  const current = running.get(id)
  if (current) {
    again.add(id)
    return current
  }
  const p = (async () => {
    try {
      do {
        again.delete(id)
        await pullOnce(id)
      } while (again.has(id))
    } finally {
      running.delete(id)
    }
  })()
  running.set(id, p)
  return p
}

/** mentre la pagina del gruppo è aperta: novità ogni 3 secondi (ogni 15 se non tocchi niente da 3 minuti) */
export function useGroupLive(id: string | undefined) {
  useEffect(() => {
    if (!id) return
    let stop = false
    let busy = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let lastTouch = Date.now()
    const touch = () => {
      lastTouch = Date.now()
    }
    const schedule = (delay: number) => {
      clearTimeout(timer)
      if (!stop) timer = setTimeout(run, delay)
    }
    const run = async () => {
      if (stop || busy) return
      busy = true
      if (document.visibilityState === 'visible') await pullGroup(id).catch(() => {})
      busy = false
      schedule(Date.now() - lastTouch > 180_000 ? 15_000 : 3_000)
    }
    const wake = () => {
      if (document.visibilityState === 'visible') schedule(0)
    }
    window.addEventListener('pointerdown', touch)
    window.addEventListener('keydown', touch)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    run()
    return () => {
      stop = true
      clearTimeout(timer)
      window.removeEventListener('pointerdown', touch)
      window.removeEventListener('keydown', touch)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [id])
}

/** all'avvio, al ritorno nell'app e ogni minuto: novità di tutti i gruppi (per saldi e avvisi in Home) */
export function startGroupSync() {
  const run = async () => {
    if (document.visibilityState !== 'visible') return
    await cleanupOrphans().catch(() => {})
    for (const g of await db.groups.toArray()) await pullGroup(g.id).catch(() => {})
  }
  // all'avvio i movimenti si riallineano anche senza novità dal server: se la regola di mirrorGroup cambia
  // con una versione nuova, vale subito anche per le spese già scritte (scrive solo quello che è diverso)
  db.groups.toArray().then(async (gs) => {
    for (const g of gs) await mirrorGroup(g.id).catch(() => {})
  }).finally(run)
  document.addEventListener('visibilitychange', run)
  window.addEventListener('online', run)
  setInterval(run, 60_000)
}

// ---------- scrivere ----------

type Draft<T> = T extends GroupRecord ? Omit<T, 'at' | 'by'> : never

/**
 * Il giorno in cui una spesa o un pagamento sono stati scritti (`added`, vedi beforeJoin): oggi se sono nuovi,
 * quello di prima se si modificano (i moduli rifanno il record da capo). Chi non l'aveva, perché scritto
 * prima della 3.10.1, resta senza: vale la regola di allora.
 */
export function keepAdded(data: GroupRecord, old: GroupRecord | undefined, day: string): GroupRecord {
  if (data.type !== 'expense' && data.type !== 'payment') return data
  const prev = old?.type === data.type ? old : undefined
  const added = data.added ?? (old ? prev?.added : day)
  const { added: _a, ...rest } = data
  return added ? { ...rest, added } : rest
}

/** salva subito qui (la pagina si aggiorna all'istante) e poi invia al server */
export async function saveRecords(id: string, drafts: Draft<GroupRecord>[]) {
  const g = await db.groups.get(id)
  if (!g) throw new Error('Gruppo non trovato.')
  const at = Date.now()
  const before = await db.groupRecords.bulkGet(drafts.map((d) => [id, recIdOf(d as GroupRecord)]))
  const rows: GroupRecordRow[] = drafts.map((d, i) => {
    const data = keepAdded({ ...d, at, by: g.memberId } as GroupRecord, before[i]?.data, today())
    return { groupId: id, recId: recIdOf(data), data, pending: 1 }
  })
  await db.groupRecords.bulkPut(rows)
  await mirrorGroup(id)
  pullGroup(id).catch(() => {})
}

/**
 * le spese e i rimborsi portati da un'altra app (groupImport.ts), nel gruppo appena creato con le stesse persone.
 * I nomi diventano le persone del gruppo; la categoria si indovina dal titolo, come quando si scrive una spesa.
 * Le spese con una data passata non diventano tuoi movimenti dei mesi scorsi: contano nel saldo iniziale (mirrorGroup).
 */
export async function addImported(id: string, imported: ImportedGroup) {
  const st = groupState((await db.groupRecords.where('groupId').equals(id).toArray()).map((r) => r.data), '')
  const idOf = new Map(st.members.map((m) => [m.name.trim(), m.id]))
  const who = (name: string) => {
    const found = idOf.get(name.trim())
    if (!found) throw new Error(`Nel gruppo manca ${name}.`)
    return found
  }
  const drafts: Draft<GroupRecord>[] = [
    ...imported.expenses.map((e): Draft<GroupExpense> => ({
      type: 'expense',
      id: newId(),
      title: e.title,
      amount: e.amount,
      paidBy: who(e.paidBy),
      shares: Object.fromEntries(Object.entries(e.shares).map(([n, v]) => [who(n), v])),
      date: e.date,
      // la storia portata da un'altra app: come se fosse stata scritta quel giorno
      added: e.date,
      category: guessGroupCategory(e.title) ?? 'altro',
    })),
    ...imported.payments.map((p): Draft<GroupPayment> => ({ type: 'payment', id: newId(), from: who(p.from), to: who(p.to), amount: p.amount, date: p.date, added: p.date })),
  ]
  await saveRecords(id, drafts)
}

/** toglie una spesa o un pagamento per tutto il gruppo, con qualche secondo per tornare indietro */
export async function removeGroupEntry(id: string, entry: GroupExpense | GroupPayment) {
  const { at: _at, by: _by, deleted: _deleted, ...draft } = entry
  await saveRecords(id, [{ ...draft, deleted: true }])
  offerUndo(entry.type === 'expense' ? 'Spesa eliminata per tutto il gruppo' : 'Pagamento eliminato', () => saveRecords(id, [draft]))
}

/**
 * la spesa o il pagamento del gruppo da cui nasce un tuo movimento (id `g-<gruppo>-<record>-q|a|p`).
 * Serve a eliminarlo trascinando la riga in Movimenti: si elimina nel gruppo, per tutti, con «Annulla».
 */
export async function groupEntryOfTransaction(txId: string): Promise<{ groupId: string; entry: GroupExpense | GroupPayment } | null> {
  const g = groupOfTransaction(await db.groups.toArray(), txId)
  if (!g) return null
  const recId = txId.slice(prefixOf(g.id).length).replace(/-[qap]$/, '')
  const row = await db.groupRecords.get([g.id, recId])
  const entry = row?.data
  if (!entry || (entry.type !== 'expense' && entry.type !== 'payment') || entry.deleted) return null
  return { groupId: g.id, entry }
}

/** elimina nel gruppo la spesa o il pagamento da cui nasce un movimento */
export async function removeGroupMovement(txId: string) {
  const found = await groupEntryOfTransaction(txId)
  if (found) await removeGroupEntry(found.groupId, found.entry)
}

export async function createGroup(opts:{ name: string; emoji: string; myName: string; others: string[]; accountId?: string }) {
  const code = newCode(15)
  const keys = await groupKeys(code)
  const at = Date.now()
  const me = newId()
  const info: GroupInfo = { type: 'info', name: opts.name, emoji: opts.emoji, createdAt: nowIso(), at, by: me }
  const { payment: pay, groupPhoto: photo } = await getSettings()
  const members: GroupMember[] = [opts.myName, ...opts.others].map((name, i) => ({
    type: 'member',
    id: i === 0 ? me : newId(),
    name,
    ...(i === 0 && pay ? { pay } : {}),
    ...(i === 0 && photo ? { photo } : {}),
    joinedAt: new Date(at + i).toISOString(),
    at,
    by: me,
  }))
  const records: GroupRecord[] = [info, ...members]
  await call(keys, 'POST', { create: true, records: await seal(keys, records) })
  const g: GroupRow = {
    id: keys.id,
    code,
    memberId: me,
    name: opts.name,
    emoji: opts.emoji,
    mirror: !!opts.accountId,
    accountId: opts.accountId,
    since: today(),
    joinedAt: nowIso(),
  }
  await db.groupRecords.bulkPut(records.map((data) => ({ groupId: g.id, recId: recIdOf(data), data })))
  await db.local.put({ key: seenKey(g.id), value: Date.now() })
  await db.groups.put(g)
  await mirrorGroup(g.id)
  return g
}

export interface GroupPreview {
  code: string
  id: string
  records: { seq: number; id: string; record: GroupRecord }[]
  last: number
  state: GroupState
}

/** primo passo per entrare: legge il gruppo dal codice (nome e persone) */
export async function previewGroup(input: string): Promise<GroupPreview> {
  const code = normalizeCode(input)
  if (code.length === 32) throw new Error('Questo è un codice di sincronizzazione personale, non di un gruppo.')
  if (code.length !== groupCodeLength) throw new Error('Il codice di un gruppo ha 24 caratteri: controlla di averlo copiato tutto.')
  const keys = await groupKeys(code)
  if (await db.groups.get(keys.id)) throw new Error('Fai già parte di questo gruppo.')
  const { records, last } = await fetchAll(keys, 0)
  if (!records.length) throw new Error('Il codice non è valido.')
  return { code, id: keys.id, records, last, state: groupState(records.map((r) => r.record), '') }
}

/** entra nel gruppo: come una persona già elencata (memberId) oppure come persona nuova (newName) */
export async function joinGroup(p: GroupPreview, who: { memberId?: string; newName?: string }, accountId?: string) {
  const memberId = who.memberId ?? newId()
  const g: GroupRow = {
    id: p.id,
    code: p.code,
    memberId,
    name: p.state.info.name,
    emoji: p.state.info.emoji,
    mirror: !!accountId,
    accountId,
    since: today(),
    joinedAt: nowIso(),
  }
  await db.groupRecords.bulkPut(p.records.map((r) => ({ groupId: p.id, recId: r.id, data: r.record })))
  await db.local.put({ key: seqKey(p.id), value: p.last })
  await db.local.put({ key: seenKey(p.id), value: Date.now() })
  await db.groups.put(g)
  const { payment: pay, groupPhoto: photo } = await getSettings()
  if (who.newName) await saveRecords(p.id, [{ type: 'member', id: memberId, name: who.newName, joinedAt: nowIso(), ...(pay ? { pay } : {}), ...(photo ? { photo } : {}) }])
  else {
    await mirrorGroup(p.id)
    if (pay) await shareMyPayment(pay, p.id)
    if (photo) await shareMyPhoto(photo, p.id)
  }
  return g
}

/** esci dal gruppo su tutti i tuoi dispositivi (il gruppo resta per gli altri) */
export async function leaveGroup(id: string) {
  await db.groups.delete(id)
  await cleanupOrphans()
  await db.local.bulkDelete([seqKey(id), seenKey(id)])
}

/** cancella il gruppo dal server per tutti */
export async function deleteGroupForEveryone(id: string) {
  const g = await db.groups.get(id)
  if (g) await call(await groupKeys(g.code), 'DELETE')
  await leaveGroup(id)
}

export async function markSeen(id: string) {
  await db.local.put({ key: seenKey(id), value: Date.now() })
}

// ---------- la tua parte diventa un tuo movimento ----------

async function defaultPayAccount() {
  return (await db.accounts.orderBy('order').toArray()).find((a) => !a.archived && accountKinds[a.kind].liquid)
}

const sameTx = (a: Transaction, b: Transaction) =>
  a.kind === b.kind &&
  a.amount === b.amount &&
  a.accountId === b.accountId &&
  a.toAccountId === b.toAccountId &&
  a.categoryId === b.categoryId &&
  a.date === b.date &&
  a.note === b.note

/**
 * Una spesa o un pagamento c'erano già quando sei entrato nel gruppo? Allora sono storia: contano solo nel saldo
 * iniziale del conto "gruppo". Non basta la data: una spesa di ieri segnata oggi, in un gruppo creato oggi, è tua
 * e va nel mese. Conta anche quando è stata scritta (`added`; quelle importate hanno la loro data).
 * Le spese scritte prima che esistesse `added` usano l'ultima modifica (`at`); le importazioni di allora si
 * riconoscono perché sono state salvate tutte nello stesso istante (`batchAts`).
 */
export function beforeJoin(r: GroupExpense | GroupPayment, g: Pick<GroupRow, 'since' | 'joinedAt'>, batchAts: Set<number>) {
  if (r.date >= g.since) return false
  if (r.added) return r.added < g.since
  return r.at < Date.parse(g.joinedAt) || batchAts.has(r.at)
}

/** gli istanti in cui sono state salvate più spese o pagamenti insieme: le importazioni da un'altra app */
export function importBatches(records: (GroupExpense | GroupPayment)[]) {
  const seen = new Set<number>()
  const batch = new Set<number>()
  for (const r of records) {
    if (r.added) continue
    if (seen.has(r.at)) batch.add(r.at)
    seen.add(r.at)
  }
  return batch
}

/**
 * Tiene allineati i tuoi movimenti con il gruppo:
 *  - spesa pagata da te: la tua parte è un'uscita dal tuo conto, il resto un trasferimento verso il conto "gruppo" (soldi che ti devono)
 *  - spesa pagata da altri: la tua parte è un'uscita dal conto "gruppo" (soldi che devi)
 *  - soldi dati o ricevuti per pareggiare: trasferimenti tra il tuo conto e il conto "gruppo"
 * Le spese che c'erano già quando sei entrato contano solo come saldo iniziale del conto "gruppo" (beforeJoin).
 */
export async function mirrorGroup(id: string) {
  const g = await db.groups.get(id)
  if (!g) return
  const prefix = prefixOf(id)
  const accId = groupAccountId(id)
  const existing = await db.transactions.where('id').startsWith(prefix).toArray()
  const want = new Map<string, Transaction>()
  const chosen = g.accountId ? await db.accounts.get(g.accountId) : undefined
  const pay = chosen && !chosen.archived ? chosen.id : (await defaultPayAccount())?.id

  if (g.mirror && pay) {
    const st = groupState((await db.groupRecords.where('groupId').equals(id).toArray()).map((r) => r.data), g.memberId)
    const cats = await db.categories.toArray()
    const live = cats.filter((x) => !x.archived && x.group !== 'entrata')
    // una categoria scritta nel gruppo va nella tua con lo stesso nome; se non ce l'hai, nella fissa (cioè Altro)
    const catId = (e: GroupExpense) => {
      const c = expenseCategory(e)
      const own = c.key.startsWith('c:') ? live.find((x) => x.name.trim().toLowerCase() === c.label.toLowerCase()) : undefined
      return (own ?? live.find((x) => x.name === groupCategories[e.category]?.personal) ?? live.find((x) => x.name === 'Altro'))?.id
    }
    const me = g.memberId
    const where = st.info.name
    let opening = 0
    const add = (t: Omit<Transaction, 'createdAt'>, at: number) => want.set(t.id, { ...t, createdAt: new Date(at).toISOString() })
    const batches = importBatches([...st.expenses, ...st.payments])

    for (const e of st.expenses) {
      const share = e.shares[me] ?? 0
      const paid = e.paidBy === me ? e.amount : 0
      if (!share && !paid) continue
      if (beforeJoin(e, g, batches)) {
        opening += paid - share
        continue
      }
      if (share > 0)
        add({ id: `${prefix}${e.id}-q`, kind: 'uscita', amount: share, accountId: paid ? pay : accId, categoryId: catId(e), date: e.date, note: `${e.title} (${where})` }, e.at)
      if (paid - share > 0)
        add({ id: `${prefix}${e.id}-a`, kind: 'trasferimento', amount: paid - share, accountId: pay, toAccountId: accId, date: e.date, note: `Anticipato per ${where}: ${e.title}` }, e.at)
    }
    for (const p of st.payments) {
      if (p.from !== me && p.to !== me) continue
      if (beforeJoin(p, g, batches)) {
        opening += p.from === me ? p.amount : -p.amount
        continue
      }
      if (p.from === me)
        add({ id: `${prefix}${p.id}-p`, kind: 'trasferimento', amount: p.amount, accountId: pay, toAccountId: accId, date: p.date, note: `Dato a ${st.name(p.to)} (${where})` }, p.at)
      else
        add({ id: `${prefix}${p.id}-p`, kind: 'trasferimento', amount: p.amount, accountId: accId, toAccountId: pay, date: p.date, note: `Ricevuto da ${st.name(p.from)} (${where})` }, p.at)
    }

    const acc = await db.accounts.get(accId)
    const fields = { name: st.info.name, emoji: st.info.emoji, initialBalance: opening, archived: false }
    if (!acc) await db.accounts.put({ id: accId, kind: 'gruppo', order: 900, createdAt: g.joinedAt, ...fields })
    else if (acc.name !== fields.name || acc.emoji !== fields.emoji || acc.initialBalance !== opening || acc.archived)
      await db.accounts.update(accId, fields)
    if (g.name !== st.info.name || g.emoji !== st.info.emoji) await db.groups.update(id, { name: st.info.name, emoji: st.info.emoji })
  }

  const toPut = [...want.values()].filter((t) => {
    const old = existing.find((x) => x.id === t.id)
    return !old || !sameTx(old, t)
  })
  const toDelete = existing.filter((x) => !want.has(x.id)).map((x) => x.id)
  if (toPut.length || toDelete.length)
    await db.transaction('rw', db.transactions, async () => {
      if (toDelete.length) await db.transactions.bulkDelete(toDelete)
      if (toPut.length) await db.transactions.bulkPut(toPut)
    })
  if (!g.mirror && (await db.accounts.get(accId))) await db.accounts.delete(accId)
}

/** cambia le tue preferenze sul gruppo e riallinea i movimenti */
export async function updateGroupPrefs(id: string, prefs: Partial<Pick<GroupRow, 'mirror' | 'accountId'>>) {
  await db.groups.update(id, prefs)
  await mirrorGroup(id)
}

/** toglie movimenti, conti e copie locali di gruppi da cui sei uscito (anche da un altro dispositivo) */
async function cleanupOrphans() {
  const groups = await db.groups.toArray()
  const prefixes = new Set(groups.map((g) => prefixOf(g.id)))
  const orphanTx = (await db.transactions.where('id').startsWith('g-').primaryKeys()).filter((k) => !prefixes.has(String(k).slice(0, 15)))
  if (orphanTx.length) await db.transactions.bulkDelete(orphanTx)
  const accIds = new Set(groups.map((g) => groupAccountId(g.id)))
  const orphanAcc = (await db.accounts.where('kind').equals('gruppo').toArray()).filter((a) => !accIds.has(a.id))
  if (orphanAcc.length) await db.accounts.bulkDelete(orphanAcc.map((a) => a.id))
  const ids = new Set(groups.map((g) => g.id))
  await db.groupRecords.filter((r) => !ids.has(r.groupId)).delete()
  await db.groupFiles.filter((r) => !ids.has(r.groupId)).delete()
}

// ---------- per il consulente ----------

/** un gruppo riassunto per l'AI: solo nomi e cifre, mai il codice segreto */
export interface GroupBrief {
  id: string
  name: string
  emoji: string
  me: string
  members: { id: string; name: string }[]
  myBalance: number
  total: number
  myShare: number
  /** chi deve a chi, già con i nomi */
  transfers: { from: string; to: string; amount: number; mine: boolean }[]
  /** le ultime spese */
  recent: { title: string; amount: number; paidBy: string; myShare: number; date: string }[]
}

export function briefOf(id: string, state: GroupState, me: string): GroupBrief {
  return {
    id,
    name: state.info.name,
    emoji: state.info.emoji,
    me,
    members: state.members.map((m) => ({ id: m.id, name: m.name })),
    myBalance: state.myBalance,
    total: state.total,
    myShare: state.myShare,
    transfers: state.transfers.map((t) => ({ from: state.name(t.from), to: state.name(t.to), amount: t.amount, mine: t.from === me || t.to === me })),
    recent: state.expenses.slice(0, 5).map((e) => ({ title: e.title, amount: e.amount, paidBy: state.name(e.paidBy), myShare: e.shares[me] ?? 0, date: e.date })),
  }
}

export async function groupBriefs(): Promise<GroupBrief[]> {
  const groups = await db.groups.toArray()
  return Promise.all(
    groups.map(async (g) => {
      const rows = await db.groupRecords.where('groupId').equals(g.id).toArray()
      return briefOf(g.id, groupState(rows.map((r) => r.data), g.memberId), g.memberId)
    }),
  )
}

// ---------- per le pagine ----------

export interface GroupView {
  group: GroupRow
  state: GroupState
  /** novità scritte da altri dall'ultima volta che hai aperto il gruppo */
  unread: number
  /** quando hai aperto il gruppo l'ultima volta (millisecondi) */
  seen: number
  /** modifiche fatte qui non ancora arrivate al server */
  pending: number
  loaded: boolean
}

async function loadView(g: GroupRow): Promise<GroupView> {
  const rows = await db.groupRecords.where('groupId').equals(g.id).toArray()
  const seen = ((await db.local.get(seenKey(g.id)))?.value as number | undefined) ?? 0
  const records = rows.map((r) => r.data)
  return {
    group: g,
    state: groupState(records, g.memberId),
    unread: records.filter((r) => r.type !== 'info' && r.by !== g.memberId && r.at > seen).length,
    seen,
    pending: rows.filter((r) => r.pending).length,
    loaded: rows.length > 0,
  }
}

export function useGroupList() {
  return useLiveQuery(async () => {
    const views = await Promise.all((await db.groups.toArray()).map(loadView))
    return views.sort((a, b) => b.state.lastActivity - a.state.lastActivity)
  })
}

/** undefined mentre carica, null se il gruppo non c'è (più) */
export function useGroup(id: string | undefined) {
  return useLiveQuery(async () => {
    const g = id ? await db.groups.get(id) : undefined
    return g ? loadView(g) : null
  }, [id])
}

/** l'indirizzo che porta dritto nel gruppo: il codice sta dopo il #, quindi non arriva nemmeno al server */
export function inviteLink(formatted: string) {
  return `${location.origin}/gruppi/entra#${formatted}`
}

/** testo pronto da mandare su WhatsApp per invitare qualcuno */
export function inviteText(g: Pick<GroupRow, 'code' | 'name' | 'emoji'>, formatted: string) {
  return `Ti invito nel gruppo «${g.emoji} ${g.name}» su AuraGruzzolo, per dividere le spese.

Entra da qui: ${inviteLink(formatted)}

Se hai già AuraGruzzolo installato sul telefono, aprilo, vai su Gruppi → «Ho un codice» e scrivi: ${formatted}`
}

/** testo pronto per ricordare a qualcuno che ti deve dei soldi */
export function reminderText(who: string, amount: number, g: Pick<GroupRow, 'name' | 'emoji'>, pay?: PayInfo) {
  const how = payLines(pay, amount)
  const text = `Ciao ${who}! Nel gruppo «${g.emoji} ${g.name}» su AuraGruzzolo mi devi ${euro(amount)}. Quando riesci me li passi? Grazie!`
  return how.length ? [text, '', ...how].join('\n') : text
}

// ---------- ricevere i soldi: PayPal.me e IBAN ----------

/** «paypal.me/Mario», «https://www.paypal.me/Mario» o «Mario» → «Mario»; null se non sembra un nome PayPal.me */
export function paypalName(input: string): string | null {
  const v = input
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.)?paypal\.me\//i, '')
    .replace(/[/?#].*$/, '')
  return /^[A-Za-z0-9]{1,20}$/.test(v) ? v : null
}

/** il link PayPal.me con la cifra già scritta */
export function paypalLink(name: string, cents?: number) {
  return `https://paypal.me/${name}${cents ? `/${(cents / 100).toFixed(2)}EUR` : ''}`
}

export const cleanIban = (input: string) => input.replace(/[\s-]+/g, '').toUpperCase()

/** il controllo vero dell'IBAN (resto della divisione per 97): un numero sbagliato si accorge subito */
export function validIban(input: string) {
  const v = cleanIban(input)
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v)) return false
  let rest = 0
  for (const ch of v.slice(4) + v.slice(0, 4)) {
    const digits = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch
    for (const d of digits) rest = (rest * 10 + Number(d)) % 97
  }
  return rest === 1
}

export const formatIban = (iban: string) => cleanIban(iban).replace(/(.{4})/g, '$1 ').trim()

/** le righe da aggiungere a un messaggio per dire come pagarti */
export function payLines(pay: PayInfo | undefined, cents: number) {
  const out: string[] = []
  if (pay?.paypal) out.push(`Con PayPal: ${paypalLink(pay.paypal, cents)}`)
  if (pay?.iban) out.push(`Con un bonifico, IBAN ${formatIban(pay.iban)}`)
  return out
}

/** i tuoi dati per ricevere i soldi vanno nella tua scheda di ogni gruppo (o di uno solo): li vede solo chi è nel gruppo */
export async function shareMyPayment(pay: PayInfo | null, only?: string) {
  const groups = only ? [await db.groups.get(only)] : await db.groups.toArray()
  for (const g of groups) {
    if (!g) continue
    const rows = await db.groupRecords.where('groupId').equals(g.id).toArray()
    const mine = rows.map((r) => r.data).find((r): r is GroupMember => r.type === 'member' && r.id === g.memberId)
    if (!mine || JSON.stringify(mine.pay ?? null) === JSON.stringify(pay)) continue
    const { pay: _old, ...rest } = mine
    await saveRecords(g.id, [pay ? { ...rest, pay } : rest])
  }
}

/** la tua foto profilo nella tua scheda di ogni gruppo (null = la togli): come i dati per ricevere i soldi */
export async function shareMyPhoto(photo: string | null, only?: string) {
  const groups = only ? [await db.groups.get(only)] : await db.groups.toArray()
  for (const g of groups) {
    if (!g) continue
    const rows = await db.groupRecords.where('groupId').equals(g.id).toArray()
    const mine = rows.map((r) => r.data).find((r): r is GroupMember => r.type === 'member' && r.id === g.memberId)
    if (!mine || (mine.photo ?? null) === photo) continue
    const { photo: _old, ...rest } = mine
    await saveRecords(g.id, [photo ? { ...rest, photo } : rest])
  }
}

// ---------- scontrino diviso voce per voce ----------

export interface ReceiptItem {
  name: string
  /** centesimi; gli sconti sono negativi */
  price: number
  /** chi l'ha presa (se nessuno, la sua cifra si divide come il resto) */
  who: string[]
}

/**
 * Ognuno paga le voci che ha preso (divise in parti uguali se le hanno prese in più); quello che le voci non spiegano
 * (sconti, servizio, arrotondamenti dello scontrino) si divide in proporzione. Il totale torna sempre al centesimo.
 */
export function splitByItems(total: number, items: ReceiptItem[]): Record<string, number> {
  const raw: Record<string, number> = {}
  for (const it of items) {
    if (it.price <= 0 || !it.who.length) continue
    for (const [id, v] of Object.entries(splitEqually(it.price, it.who))) raw[id] = (raw[id] ?? 0) + v
  }
  return splitByWeights(total, raw)
}

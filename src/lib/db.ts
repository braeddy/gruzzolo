import Dexie, { type EntityTable } from 'dexie'

// Tutti i dati restano sul telefono (IndexedDB). Gli importi sono sempre in CENTESIMI interi,
// le date sono stringhe 'AAAA-MM-GG' (giorno locale, niente fusi orari).

/** salvadanaio = obiettivo di risparmio (vacanza, auto, fondo emergenza...) con traguardo e scadenza */
export type AccountKind = 'conto' | 'contanti' | 'carta' | 'risparmio' | 'salvadanaio'

export interface Account {
  id: string
  name: string
  kind: AccountKind
  emoji: string
  initialBalance: number
  /** solo salvadanai: traguardo da raggiungere */
  target?: number
  /** solo salvadanai: entro quando */
  deadline?: string
  /** il salvadanaio è il fondo emergenza */
  isEmergency?: boolean
  archived?: boolean
  order: number
  createdAt: string
}

/**
 * uscita/entrata: soldi che escono o entrano da un conto.
 * trasferimento: da un conto a un altro (anche verso un salvadanaio), non è una spesa.
 * investimento: da un conto verso un investimento; disinvestimento: da un investimento verso un conto.
 */
export type TxKind = 'uscita' | 'entrata' | 'trasferimento' | 'investimento' | 'disinvestimento'

export interface Transaction {
  id: string
  kind: TxKind
  /** sempre positivo */
  amount: number
  accountId: string
  toAccountId?: string
  holdingId?: string
  categoryId?: string
  date: string
  note: string
  recurringId?: string
  createdAt: string
}

export type CategoryGroup = 'necessita' | 'desideri' | 'entrata'

export interface Category {
  id: string
  name: string
  emoji: string
  group: CategoryGroup
  order: number
  archived?: boolean
}

export interface Budget {
  categoryId: string
  monthly: number
}

export type Frequency = 'settimanale' | 'mensile' | 'annuale'

export interface Recurring {
  id: string
  kind: TxKind
  amount: number
  accountId: string
  toAccountId?: string
  holdingId?: string
  categoryId?: string
  note: string
  frequency: Frequency
  /** prossima data in cui il movimento verrà registrato da solo */
  nextDate: string
  endDate?: string
  active: boolean
  createdAt: string
}

export type HoldingKind = 'etf' | 'azioni' | 'obbligazioni' | 'titoli_stato' | 'fondi' | 'crypto' | 'deposito' | 'oro' | 'previdenza' | 'altro'

export interface Holding {
  id: string
  name: string
  ticker?: string
  kind: HoldingKind
  /** quanto avevi già messo prima di usare l'app */
  initialInvested: number
  /** valore attuale, aggiornato a mano */
  currentValue: number
  valueUpdatedAt: string
  note?: string
  archived?: boolean
  createdAt: string
}

export interface Valuation {
  id: string
  holdingId: string
  date: string
  value: number
}

export interface Memory {
  id: string
  text: string
  source: 'ai' | 'utente'
  createdAt: string
}

export type Verdict = 'si' | 'si_ma' | 'aspetta' | 'no'

/** ogni "Posso permettermelo?": serve all'AI per ricordare le decisioni passate */
export interface Decision {
  id: string
  item: string
  price: number
  months?: number
  verdict: Verdict
  advice: string
  outcome?: 'comprato' | 'rinunciato'
  createdAt: string
}

export type ChatCard =
  | { type: 'movimento'; transactionId: string; label: string; undone?: boolean }
  | { type: 'memoria'; text: string }
  | { type: 'verdetto'; verdict: Verdict; item: string; price: number }
  | { type: 'info'; text: string }

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** foto allegata (scontrino), ridotta */
  image?: string
  cards?: ChatCard[]
  error?: boolean
  createdAt: string
}

export interface Setting {
  key: string
  value: unknown
}

class GruzzoloDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>
  transactions!: EntityTable<Transaction, 'id'>
  categories!: EntityTable<Category, 'id'>
  budgets!: EntityTable<Budget, 'categoryId'>
  recurring!: EntityTable<Recurring, 'id'>
  holdings!: EntityTable<Holding, 'id'>
  valuations!: EntityTable<Valuation, 'id'>
  memories!: EntityTable<Memory, 'id'>
  decisions!: EntityTable<Decision, 'id'>
  chat!: EntityTable<ChatMessage, 'id'>
  settings!: EntityTable<Setting, 'key'>

  constructor() {
    super('gruzzolo')
    this.version(1).stores({
      accounts: 'id, kind, order',
      transactions: 'id, date, kind, accountId, toAccountId, holdingId, categoryId, recurringId',
      categories: 'id, group, order',
      budgets: 'categoryId',
      recurring: 'id, nextDate',
      holdings: 'id, kind',
      valuations: 'id, holdingId, date',
      memories: 'id, createdAt',
      decisions: 'id, createdAt',
      chat: 'id, createdAt',
      settings: 'key',
    })
  }
}

export const db = new GruzzoloDB()

export const tableNames = [
  'accounts',
  'transactions',
  'categories',
  'budgets',
  'recurring',
  'holdings',
  'valuations',
  'memories',
  'decisions',
  'chat',
  'settings',
] as const

export function newId() {
  return crypto.randomUUID()
}

export function nowIso() {
  return new Date().toISOString()
}

// ---------- impostazioni ----------

export type IncomeType = 'fisso' | 'variabile' | 'studente' | 'pensione' | 'nessuno'
export type Risk = 'bassa' | 'media' | 'alta'
export type SavingMethod = 'nessuno' | '50-30-20' | 'buste' | 'paga-prima-te'

export interface Profile {
  name: string
  age?: number
  job?: string
  incomeType: IncomeType
  /** entrate nette mensili dichiarate: servono finché non c'è abbastanza storico */
  declaredIncome: number
  /** spese mensili stimate, idem */
  declaredExpenses: number
  dependents: number
  risk: Risk
  /** mesi di spese che il fondo emergenza dovrebbe coprire */
  emergencyMonths: number
  goals: string
  notes: string
}

export const defaultProfile: Profile = {
  name: '',
  incomeType: 'fisso',
  declaredIncome: 0,
  declaredExpenses: 0,
  dependents: 0,
  risk: 'media',
  emergencyMonths: 6,
  goals: '',
  notes: '',
}

export type AiProviderId = 'gemini' | 'groq'

export interface AiSettings {
  provider: AiProviderId
  apiKey: string
  model: string
}

export interface Settings {
  onboarded: boolean
  profile: Profile
  method: SavingMethod
  ai: AiSettings | null
  /** id della passkey usata per il blocco con Face ID */
  lockCredential: string | null
  lastBackup: string | null
}

export const defaultSettings: Settings = {
  onboarded: false,
  profile: defaultProfile,
  method: 'nessuno',
  ai: null,
  lockCredential: null,
  lastBackup: null,
}

export async function getSettings(): Promise<Settings> {
  const rows = await db.settings.toArray()
  const out: Record<string, unknown> = { ...defaultSettings }
  for (const row of rows) out[row.key] = row.value
  const s = out as unknown as Settings
  return { ...s, profile: { ...defaultProfile, ...s.profile } }
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await db.settings.put({ key, value })
}

import Dexie, { type EntityTable, type Table } from 'dexie'

// Tutti i dati restano sul telefono (IndexedDB). Gli importi sono sempre in CENTESIMI interi,
// le date sono stringhe 'AAAA-MM-GG' (giorno locale, niente fusi orari).

/**
 * salvadanaio = obiettivo di risparmio (vacanza, auto, fondo emergenza...) con traguardo e scadenza.
 * gruppo = conto creato da solo per ogni gruppo di spese condivise: il saldo è quanto ti devono (+) o quanto devi (−)
 */
export type AccountKind = 'conto' | 'contanti' | 'carta' | 'risparmio' | 'salvadanaio' | 'gruppo'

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
  /** se è la rata di un debito: quale debito sta ripagando */
  debtId?: string
  date: string
  note: string
  recurringId?: string
  /** solo investimenti con prezzo automatico: quante quote/azioni comprate o vendute */
  quantity?: number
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

/** quanto spesso si ripete un movimento programmato ("personalizzata" = ogni `every` `unit`) */
export type Frequency =
  | 'giornaliera'
  | 'settimanale'
  | 'bisettimanale'
  | 'mensile'
  | 'bimestrale'
  | 'trimestrale'
  | 'semestrale'
  | 'annuale'
  | 'personalizzata'

export type FrequencyUnit = 'giorni' | 'settimane' | 'mesi' | 'anni'

export interface Recurring {
  id: string
  kind: TxKind
  amount: number
  accountId: string
  toAccountId?: string
  holdingId?: string
  categoryId?: string
  /** rata di un debito: ogni volta che parte, il debito scende */
  debtId?: string
  note: string
  frequency: Frequency
  /** solo per "personalizzata": ogni quante unità (es. ogni 10 giorni) */
  every?: number
  unit?: FrequencyUnit
  /** giorno del mese da rispettare: chi paga il 31 torna al 31 anche dopo febbraio */
  anchorDay?: number
  /** prossima data in cui il movimento verrà registrato da solo */
  nextDate: string
  endDate?: string
  active: boolean
  createdAt: string
}

// Investimenti: una sezione a parte (portfolio.ts), del tutto fuori dal mese, dal budget e da quello che riceve l'AI.
// Le operazioni stanno in `trades`, mai in `transactions`. I vecchi movimenti «investimento» restano dov'erano.
export type HoldingKind = 'etf' | 'azioni' | 'obbligazioni' | 'titoli_stato' | 'fondi' | 'crypto' | 'deposito' | 'oro' | 'previdenza' | 'altro'

export interface Holding {
  id: string
  name: string
  ticker?: string
  kind: HoldingKind
  /** solo chi arriva dalla vecchia sezione: quanto aveva già messo prima di usare l'app (adesso ci sono le operazioni) */
  initialInvested: number
  /** come sopra: l'ultimo valore scritto nella vecchia sezione (adesso ci sono `valuations` e i prezzi) */
  currentValue: number
  valueUpdatedAt: string
  /** si conta in quote (ETF, azioni, crypto) invece che solo in euro (conto deposito, fondo pensione) */
  byQuantity?: boolean
  /** codice della quotazione su Yahoo Finance (es. VWCE.DE): se c'è, il prezzo si aggiorna da solo */
  symbol?: string
  /** vecchia sezione: quante quote possedeva */
  quantity?: number
  /** tasso annuo lordo in percentuale (conti deposito, obbligazioni, titoli di Stato): 3.5 = 3,5% */
  rate?: number
  /** ultimo prezzo di una quota, in euro */
  price?: number
  /** variazione di oggi, 0.012 = +1,2% */
  priceChange?: number
  priceAt?: string
  note?: string
  archived?: boolean
  createdAt: string
}

/**
 * un debito da restituire, della vecchia funzione Debiti (tolta a novembre 2026): nessuna schermata e nessun calcolo lo usa,
 * ma la tabella resta nel database, nella sincronizzazione e nei backup, così chi li aveva segnati non perde dati
 */
export type DebtKind = 'prestito' | 'finanziamento' | 'mutuo' | 'carta' | 'persona' | 'altro'

export interface Debt {
  id: string
  name: string
  kind: DebtKind
  /** quanto mancava da restituire il giorno in cui l'hai inserito o corretto (centesimi) */
  initialBalance: number
  /** il giorno a cui si riferisce quella cifra, se l'hai corretta guardando l'estratto della banca */
  balanceAt?: string
  /** tasso annuo (TAEG) in percentuale: 7.5 = 7,5% */
  rate: number
  /** rata mensile concordata (0 = lo restituisci quando puoi) */
  monthly: number
  /** a chi lo devi */
  lender?: string
  /** ultima rata prevista */
  endDate?: string
  note?: string
  archived?: boolean
  createdAt: string
}

export interface Valuation {
  id: string
  holdingId: string
  date: string
  /** quanto valeva tutto, in centesimi */
  value: number
  /** quando è stato scritto: un acquisto dello stesso giorno, segnato dopo, si aggiunge */
  at?: string
}

export type TradeKind = 'acquisto' | 'vendita' | 'dividendo' | 'cedola' | 'commissione'

/** un'operazione su un investimento: non è un movimento e non tocca il mese */
export interface Trade {
  id: string
  holdingId: string
  kind: TradeKind
  date: string
  /** centesimi, senza le commissioni dell'operazione */
  amount: number
  /** quante quote comprate o vendute, se si conta in quote */
  quantity?: number
  /** commissioni e tasse pagate con l'operazione (centesimi) */
  fee?: number
  /** vendita di un investimento contato solo in euro: ho venduto tutto */
  all?: boolean
  note?: string
  createdAt: string
}

// Ricordi, decisioni e conversazioni del vecchio Consulente (tolto a novembre 2026): nessuna schermata li mostra
// e nessun calcolo li usa, ma restano nel database, nella sincronizzazione e nei backup, così non si perdono dati.
export interface Memory {
  id: string
  text: string
  source: 'ai' | 'utente'
  createdAt: string
}

export type Verdict = 'si' | 'si_ma' | 'aspetta' | 'no'

/** ogni "Posso permettermelo?" del vecchio Consulente */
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

type ChatCard =
  | { type: 'movimento'; transactionId: string; label: string; undone?: boolean }
  | { type: 'gruppo'; groupId: string; recordId: string; label: string; undone?: boolean }
  | { type: 'memoria'; text: string }
  | { type: 'verdetto'; verdict: Verdict; item: string; price: number }
  | { type: 'info'; text: string }

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** foto allegata (scontrino), ridotta */
  image?: string
  cards?: ChatCard[]
  error?: boolean
  /** i calcoli usati per questa risposta: restano all'AI per capire le domande dopo (non si mostrano) */
  notes?: string
  /** domande pronte da toccare dopo questa risposta */
  followUps?: string[]
  /** risposta preparata dall'app da sola, perché l'AI non era raggiungibile */
  offline?: boolean
  createdAt: string
}

export interface Setting {
  key: string
  value: unknown
}

/** chi elimina cosa e quando: serve alla sincronizzazione per cancellare anche sugli altri dispositivi */
export interface Tombstone {
  table: string
  key: string
  at: number
}

/** cose che riguardano solo questo dispositivo e non si sincronizzano (es. il codice di sincronizzazione) */
export interface LocalRow {
  key: string
  value: unknown
}

// ---------- gruppi di spese condivise ----------

export type GroupCategory = 'spesa' | 'ristoranti' | 'casa' | 'bollette' | 'trasporti' | 'viaggi' | 'svago' | 'altro'

/** campi comuni a ogni record di un gruppo */
interface GroupRecordBase {
  /** ultima modifica (millisecondi) */
  at: number
  /** chi l'ha scritto (id della persona nel gruppo) */
  by: string
}

export interface GroupInfo extends GroupRecordBase {
  type: 'info'
  name: string
  emoji: string
  createdAt: string
  /** categorie scritte da voi, aggiunte o cambiate dalle impostazioni del gruppo (quelle usate nelle spese ci sono comunque) */
  categories?: { name: string; emoji: string }[]
  /** le categorie fisse con un altro nome o un'altra icona, o nascoste dalle scelte (le spese restano com'erano) */
  fixed?: Partial<Record<GroupCategory, { name?: string; emoji?: string; hidden?: boolean }>>
  /** foto del gruppo, piccola (data URL JPEG, vedi photo.ts): se c'è prende il posto del simbolo */
  photo?: string
}

/** come una persona vuole ricevere i soldi nei gruppi: lo vedono solo le persone dei suoi gruppi */
export interface PayInfo {
  /** nome PayPal.me, senza indirizzo */
  paypal?: string
  /** IBAN senza spazi */
  iban?: string
}

export interface GroupMember extends GroupRecordBase {
  type: 'member'
  id: string
  name: string
  joinedAt: string
  pay?: PayInfo
  /** foto profilo, piccola (data URL JPEG, vedi photo.ts): se c'è prende il posto dell'iniziale */
  photo?: string
  /** tolta dal gruppo: non si può più scegliere, ma il nome resta sulle spese vecchie */
  left?: boolean
}

/** come è stata divisa una spesa: serve a riaprirla nello stesso modo */
export type SplitMode = 'uguale' | 'cifre' | 'percentuali' | 'quote'

export interface GroupExpense extends GroupRecordBase {
  type: 'expense'
  id: string
  title: string
  amount: number
  paidBy: string
  /** quanto tocca a ciascuno (centesimi): la somma è sempre uguale ad amount */
  shares: Record<string, number>
  /** percentuali o quote scritte da chi l'ha inserita (assente: parti uguali o cifre) */
  split?: { mode: SplitMode; values: Record<string, number> }
  date: string
  /** giorno in cui è stata scritta la prima volta (resta uguale nelle modifiche); per quelle importate è la loro data */
  added?: string
  category: GroupCategory
  /**
   * categoria scritta da voi (es. «Palestra»): vince su category, che resta 'altro' perché le versioni
   * prima della 3.11 conoscono solo le categorie fisse e mostrano «Altro»
   */
  custom?: { name: string; emoji: string }
  /** allegati che giustificano la spesa (foto dello scontrino, bolletta): il file cifrato sta sul server, vedi attachments.ts */
  files?: GroupFile[]
  deleted?: boolean
}

/** un allegato di una spesa del gruppo: qui solo come si chiama e cosa è, il contenuto si scarica a richiesta */
export interface GroupFile {
  id: string
  name: string
  type: 'image/jpeg' | 'application/pdf'
  /** byte, prima della cifratura */
  size: number
}

/** un allegato già scaricato o caricato da questo dispositivo: non si sincronizza, si riscarica se manca */
export interface GroupFileRow {
  groupId: string
  id: string
  blob: Blob
}

/** soldi dati da una persona all'altra per pareggiare i conti */
export interface GroupPayment extends GroupRecordBase {
  type: 'payment'
  id: string
  from: string
  to: string
  amount: number
  date: string
  /** giorno in cui è stato scritto la prima volta, come per le spese */
  added?: string
  deleted?: boolean
}

export type GroupRecord = GroupInfo | GroupMember | GroupExpense | GroupPayment

/** un gruppo di cui fai parte: si sincronizza tra i tuoi dispositivi (con il codice dentro, cifrato) */
export interface GroupRow {
  /** indirizzo del gruppo sul server, ricavato dal codice */
  id: string
  /** codice segreto: chi lo ha può entrare nel gruppo */
  code: string
  /** chi sei tu nel gruppo */
  memberId: string
  name: string
  emoji: string
  /** la tua parte delle spese diventa da sola un tuo movimento */
  mirror: boolean
  /** conto da cui escono i soldi quando paghi tu */
  accountId?: string
  /** giorno in cui sei entrato: le spese con una data precedente, se erano già scritte, contano solo nel saldo iniziale (beforeJoin in groups.ts) */
  since: string
  joinedAt: string
}

/** copia locale e decifrata dei record di un gruppo: non si sincronizza, ogni dispositivo la scarica dal server */
export interface GroupRecordRow {
  groupId: string
  recId: string
  data: GroupRecord
  /** scritto su questo dispositivo ma non ancora arrivato al server */
  pending?: 1
}

class GruzzoloDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>
  transactions!: EntityTable<Transaction, 'id'>
  categories!: EntityTable<Category, 'id'>
  budgets!: EntityTable<Budget, 'categoryId'>
  recurring!: EntityTable<Recurring, 'id'>
  holdings!: EntityTable<Holding, 'id'>
  debts!: EntityTable<Debt, 'id'>
  valuations!: EntityTable<Valuation, 'id'>
  trades!: EntityTable<Trade, 'id'>
  memories!: EntityTable<Memory, 'id'>
  decisions!: EntityTable<Decision, 'id'>
  chat!: EntityTable<ChatMessage, 'id'>
  settings!: EntityTable<Setting, 'key'>
  tombstones!: Table<Tombstone, [string, string]>
  local!: EntityTable<LocalRow, 'key'>
  groups!: EntityTable<GroupRow, 'id'>
  groupRecords!: Table<GroupRecordRow, [string, string]>
  groupFiles!: Table<GroupFileRow, [string, string]>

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
    this.version(2).stores({
      holdings: 'id, kind, symbol',
      tombstones: '[table+key], at',
      local: 'key',
    })
    this.version(3).stores({
      groups: 'id',
      groupRecords: '[groupId+recId], groupId',
    })
    this.version(4).stores({
      debts: 'id, kind',
      transactions: 'id, date, kind, accountId, toAccountId, holdingId, categoryId, recurringId, debtId',
    })
    this.version(5).stores({
      groupFiles: '[groupId+id], groupId',
    })
    this.version(6).stores({
      trades: 'id, holdingId, date',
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
  'debts',
  'valuations',
  'trades',
  'memories',
  'decisions',
  'chat',
  'settings',
  'groups',
] as const

export function newId() {
  return crypto.randomUUID()
}

export function nowIso() {
  return new Date().toISOString()
}

// ---------- impostazioni ----------

export type BudgetMode = 'nessuno' | 'consigliato' | 'scelto'

export type IncomeType = 'fisso' | 'variabile' | 'studente' | 'pensione' | 'nessuno'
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
  goals: string
  notes: string
}

export const defaultProfile: Profile = {
  name: '',
  incomeType: 'fisso',
  declaredIncome: 0,
  declaredExpenses: 0,
  dependents: 0,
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
  /** widget della Home, nell'ordine scelto (quelli assenti sono nascosti) */
  homeWidgets: WidgetId[] | null
  /** i pulsanti in fondo al riquadro del mese sul telefono, nell'ordine scelto (null = quelli di partenza) */
  heroButtons: HeroButtonId[] | null
  /** commento dell'AI sulla chiusura di un mese */
  monthReview: { month: string; text: string; createdAt: string } | null
  /** quanto vuoi spendere al massimo ogni mese, scritto da te: conta solo se `budgetMode` è «scelto» */
  monthlyBudget: number | null
  /**
   * che budget usare: nessuno (si guardano solo le spese), quello consigliato dalle entrate o quello scritto a mano.
   * null = chi usava l'app prima che si potesse scegliere: «scelto» se aveva scritto una cifra, altrimenti «consigliato» (finance.ts: budgetMode)
   */
  budgetMode: BudgetMode | null
  /** metodo "paga prima te stesso": percentuale delle entrate da mettere da parte subito */
  payFirstPct: number
  /** i tuoi dati per ricevere i soldi, messi nella tua scheda di ogni gruppo */
  payment: PayInfo | null
  /** la tua foto profilo nei gruppi (data URL piccolo), messa nella tua scheda di ogni gruppo */
  groupPhoto: string | null
  /** per ogni mese (AAAA-MM): la tua nota e l'obiettivo che ti sei dato per il mese dopo */
  monthPlans: Record<string, MonthPlan>
  /** le percentuali che vorresti negli investimenti, per tipo e per titolo (id): 60 = 60% */
  investTargets: InvestTargets
}

export interface InvestTargets {
  tipo: Record<string, number>
  titolo: Record<string, number>
}

/** l'obiettivo per il mese dopo: un limite su una categoria o una cifra da mettere da parte */
export type MonthGoal = { kind: 'categoria'; categoryId: string; limit: number } | { kind: 'risparmio'; amount: number }

export interface MonthPlan {
  note?: string
  goal?: MonthGoal
}

/** i riquadri sotto a quello del mese, che in cima c'è sempre */
export type WidgetId =
  | 'chiusura'
  | 'movimenti'
  | 'categorie'
  | 'andamento'
  | 'gruppi'
  | 'segnali'
  | 'scadenze'
  | 'mossa'
  | 'salvadanai'
  | 'metodo'
  | 'conti'

export const allWidgets: WidgetId[] = ['chiusura', 'movimenti', 'categorie', 'gruppi', 'scadenze', 'segnali', 'andamento', 'mossa', 'salvadanai', 'metodo', 'conti']

/** Home essenziale: il resto si accende in Profilo → Cosa vedere. Quello che sta già in un'altra sezione qui non si ripete */
export const defaultWidgets: WidgetId[] = ['chiusura', 'movimenti', 'categorie', 'gruppi']

/** i pulsanti in fondo al riquadro del mese (solo sul telefono: sul computer stanno nella barra laterale) */
export type HeroButtonId = 'budget' | 'fisse' | 'salvadanai' | 'resoconto' | 'categorie' | 'metodo' | 'investimenti'

export const allHeroButtons: HeroButtonId[] = ['budget', 'fisse', 'salvadanai', 'resoconto', 'categorie', 'metodo', 'investimenti']

/** i tre di sempre: le cose che si regolano per il mese. Gli altri si aggiungono da Profilo → Cosa vedere */
export const defaultHeroButtons: HeroButtonId[] = ['budget', 'fisse', 'salvadanai']

export const defaultSettings: Settings = {
  onboarded: false,
  profile: defaultProfile,
  method: 'nessuno',
  ai: null,
  lockCredential: null,
  lastBackup: null,
  homeWidgets: null,
  heroButtons: null,
  monthReview: null,
  monthlyBudget: null,
  budgetMode: null,
  payFirstPct: 20,
  payment: null,
  groupPhoto: null,
  monthPlans: {},
  investTargets: { tipo: {}, titolo: {} },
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

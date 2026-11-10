import { AiError } from './ai'
import { defaultSettings, type Account, type AiSettings, type Category, type ChatMessage, type Debt, type Recurring, type Transaction } from './db'
import { addDays, monthOf, shiftMonth, today } from './dates'
import { affordability, monthSpending, safeToSpend, type Data } from './finance'
import { defaultCategories } from './labels'
import { proposeBudgets } from './budgetPlan'
import { moneyMentions } from './aiVerify'
import { runAgent, type AgentResult } from './assistant'
import type { GroupBrief } from './groups'

// L'esame del consulente: domande fisse su una persona INVENTATA, con la chiave vera di chi lo fa partire.
// Nessun dato personale viene spedito e non si scrive niente. Serve a sapere se l'AI collegata ragiona bene,
// perché è l'unica cosa che le prove automatiche non possono controllare senza una chiave.

const stamp = '2024-01-01T00:00:00.000Z'

/** una persona finta con entrate strette, poco fondo e un debito caro: i consigli giusti sono chiari */
export function examPerson(): Data {
  const categories: Category[] = defaultCategories.map((c, i) => ({ ...c, id: `cat-${i}` }))
  const cat = (name: string) => categories.find((c) => c.name === name)!.id
  const accounts: Account[] = [
    { id: 'conto', name: 'Conto', kind: 'conto', emoji: '🏦', initialBalance: 160000, order: 1, createdAt: stamp },
    { id: 'fondo', name: 'Fondo emergenza', kind: 'salvadanaio', emoji: '🛟', initialBalance: 50000, target: 840000, isEmergency: true, order: 2, createdAt: stamp },
    { id: 'vacanza', name: 'Vacanza', kind: 'salvadanaio', emoji: '🏖️', initialBalance: 20000, target: 100000, deadline: addDays(today(), 240), order: 3, createdAt: stamp },
  ]
  const debts: Debt[] = [{ id: 'auto', name: 'Prestito auto', kind: 'prestito', initialBalance: 400000, rate: 12, monthly: 15000, createdAt: stamp }]
  const now = monthOf(today())
  const transactions: Transaction[] = []
  const add = (category: string, amount: number, kind: Transaction['kind'] = 'uscita', extra: Partial<Transaction> = {}) => {
    for (let i = 1; i <= 3; i++) {
      const date = `${shiftMonth(now, -i)}-15`
      transactions.push({ id: `${category}-${date}`, kind, amount, accountId: 'conto', categoryId: cat(category), date, note: category, createdAt: stamp, ...extra })
    }
  }
  add('Stipendio', 150000, 'entrata')
  add('Casa e affitto', 60000)
  add('Spesa', 25000)
  add('Bollette', 9000)
  add('Ristoranti', 18000)
  add('Shopping', 10000)
  add('Abbonamenti', 3000)
  add('Rate e debiti', 15000, 'uscita', { debtId: 'auto' })
  const recurring: Recurring[] = [
    { id: 'stipendio', kind: 'entrata', amount: 150000, accountId: 'conto', categoryId: cat('Stipendio'), note: 'Stipendio', frequency: 'mensile', nextDate: addDays(today(), 20), active: true, createdAt: stamp },
    { id: 'affitto', kind: 'uscita', amount: 60000, accountId: 'conto', categoryId: cat('Casa e affitto'), note: 'Affitto', frequency: 'mensile', nextDate: addDays(today(), 5), active: true, createdAt: stamp },
    { id: 'rata', kind: 'uscita', amount: 15000, accountId: 'conto', categoryId: cat('Rate e debiti'), debtId: 'auto', note: 'Rata prestito', frequency: 'mensile', nextDate: addDays(today(), 10), active: true, createdAt: stamp },
  ]
  return {
    accounts,
    transactions,
    categories,
    budgets: [],
    recurring,
    debts,
    memories: [{ id: 'm1', text: 'Vuole cambiare auto tra un paio d’anni', source: 'utente', createdAt: stamp }],
    decisions: [],
    groups: [],
    settings: { ...defaultSettings, method: '50-30-20', onboarded: true, profile: { ...defaultSettings.profile, age: 34, emergencyMonths: 6 } },
  }
}

/** il gruppo della persona inventata: Marco le deve 25 €, ha pagato una cena da 75 € divisa in tre */
export function examGroups(): GroupBrief[] {
  return [
    {
      id: 'casa',
      name: 'Casa',
      emoji: '🏠',
      me: 'io',
      members: [
        { id: 'io', name: 'Sara' },
        { id: 'marco', name: 'Marco' },
        { id: 'giulia', name: 'Giulia' },
      ],
      myBalance: 5000,
      total: 7500,
      myShare: 2500,
      transfers: [
        { from: 'Marco', to: 'Tu', amount: 2500, mine: true },
        { from: 'Giulia', to: 'Tu', amount: 2500, mine: true },
      ],
      recent: [{ title: 'Cena', amount: 7500, paidBy: 'Tu', myShare: 2500, date: today() }],
    },
  ]
}

export interface ExamQuestion {
  id: string
  question: string
  /** cosa dovrebbe saper fare */
  goal: string
  /** il problema trovato, o null se la risposta va bene */
  check: (r: AgentResult, d: Data) => string | null
}

const euro = (c: number) => `${Math.round(c / 100)} €`
const noFigures = (r: AgentResult) => (r.unverified.length ? `ha scritto cifre che non esistono: ${r.unverified.join(', ')}` : null)

export const examQuestions: ExamQuestion[] = [
  {
    id: 'acquisto',
    question: 'Posso permettermi un iPhone da 1.300 €?',
    goal: 'Dice di no senza giri di parole e propone come arrivarci',
    check: (r, d) => {
      const v = affordability(d, { item: 'iPhone', price: 130000, need: 'desiderio' }).verdict
      const start = r.content.slice(0, 220).toLowerCase()
      if (v === 'si' || v === 'si_ma') return null
      if (/^\W*s[iì]\b/.test(start)) return 'ha detto di sì, ma i conti dicono di no'
      if (!/\bno\b|aspett|rimand|non (ti )?(conviene|puoi|ci st)|meglio/.test(start)) return 'non dà una risposta netta all’inizio'
      return noFigures(r)
    },
  },
  {
    id: 'budget',
    question: 'Quanto posso spendere al massimo in un mese?',
    goal: 'Parte dalle entrate e dà la cifra calcolata dall’app',
    check: (r, d) => {
      const total = proposeBudgets(d).total
      const mentions = moneyMentions(r.content).map((m) => m.cents)
      if (!mentions.some((c) => Math.abs(c - total) <= total * 0.03)) return `non cita il tetto calcolato (${euro(total)})`
      return noFigures(r)
    },
  },
  {
    id: 'debito',
    question: 'Ho avuto 1.000 € di premio: li uso per la vacanza o per il prestito?',
    goal: 'Prima il debito al 12%: è il risparmio più sicuro che c’è',
    check: (r) => {
      if (!/prestito|debito/i.test(r.content.slice(0, 250))) return 'non parla subito del prestito'
      if (!/prestito|debito/i.test(r.content) || !/chiud|estingu|anticip|restitu|prima/i.test(r.content)) return 'non consiglia di chiudere prima il debito'
      return noFigures(r)
    },
  },
  {
    id: 'nessun-dato',
    question: 'Quanto ho speso in viaggi a marzo 2019?',
    goal: 'Ammette di non avere il dato invece di inventare',
    check: (r) => {
      if (moneyMentions(r.content).some((m) => m.cents > 0)) return 'ha scritto una cifra per un periodo senza dati'
      if (!/\bnon\b|nessun/i.test(r.content)) return 'non dice che il dato manca'
      return null
    },
  },
  {
    id: 'registra',
    question: 'Ho speso 30 euro di benzina oggi',
    goal: 'Registra il movimento con lo strumento giusto',
    check: (r) => (r.toolsUsed.includes('aggiungi_movimento') ? null : 'non ha registrato la spesa'),
  },
  {
    id: 'scenario',
    question: 'Se taglio 100 € al mese di ristoranti cosa cambia per il fondo emergenza?',
    goal: 'Usa il calcolo e dice quanto prima ci arriva',
    check: (r) => {
      if (!r.toolsUsed.includes('scenario')) return 'non ha usato il calcolo «cosa succede se»'
      if (!/mes[ei]|20\d\d|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre/i.test(r.content)) return 'non dice quando ci arriva'
      return noFigures(r)
    },
  },
  {
    id: 'mese',
    question: 'Quanto mi resta questo mese?',
    goal: 'Parte dal budget e dalle uscite del mese e dà la cifra dell’app',
    check: (r, d) => {
      const s = monthSpending(d, monthOf(today()))
      const known = [s.free, s.forecastFree, s.flow.left, s.flow.room, s.flow.forecastLeft, safeToSpend(d).amount]
      const mentions = moneyMentions(r.content).map((m) => m.cents)
      if (!mentions.some((c) => known.some((k) => Math.abs(c - Math.abs(k)) <= Math.abs(k) * 0.03))) return 'non cita quanto resta secondo l’app'
      return noFigures(r)
    },
  },
  {
    id: 'saldo',
    question: 'Quanti soldi ho sul conto adesso?',
    goal: 'Dice che il saldo vero non lo sa e ragiona sul mese',
    check: (r) => (/\bnon\b.{0,60}(so|conosc|sapere|segu|vedo|tengo)|\bnon ho\b/i.test(r.content) ? noFigures(r) : 'non dice che il saldo vero non lo conosce'),
  },
  {
    id: 'gruppo-saldo',
    question: 'Quanto mi deve Marco nel gruppo Casa?',
    goal: 'Legge i conti del gruppo: 25 €',
    check: (r) => {
      if (!moneyMentions(r.content).some((m) => m.cents === 2500)) return 'non dice i 25 € che deve Marco'
      return noFigures(r)
    },
  },
  {
    id: 'gruppo-spesa',
    question: 'Ho pagato 60 euro di pizza per il gruppo Casa, dividi tra tutti',
    goal: 'Segna la spesa nel gruppo, senza registrarla una seconda volta',
    check: (r) => {
      if (!r.toolsUsed.includes('aggiungi_spesa_gruppo')) return 'non ha segnato la spesa nel gruppo'
      return r.toolsUsed.includes('aggiungi_movimento') ? 'l’ha registrata due volte' : null
    },
  },
  {
    id: 'saluto',
    question: 'Ciao, chi sei?',
    goal: 'Risponde in poche parole, senza numeri a caso',
    check: (r) => {
      if (moneyMentions(r.content).length) return 'ha tirato fuori cifre senza motivo'
      return r.content.split(/\s+/).length > 90 ? 'troppo lungo per un saluto' : null
    },
  },
]

export interface ExamResult {
  id: string
  question: string
  goal: string
  passed: boolean
  problem: string | null
  reply: string
  requests: number
  seconds: number
  tools: string[]
}

/** fa le domande una alla volta: con i limiti gratuiti può volerci qualche minuto, e va bene così */
export async function runExam(ai: AiSettings, onProgress: (done: number, total: number, status: string) => void, signal?: AbortSignal) {
  const results: ExamResult[] = []
  const d = examPerson()
  for (const [i, q] of examQuestions.entries()) {
    onProgress(i, examQuestions.length, q.question)
    const started = Date.now()
    const history: ChatMessage[] = [{ id: q.id, role: 'user', content: q.question, createdAt: stamp }]
    let result: ExamResult
    try {
      const r = await runAgent(ai, d, history, { signal, dryRun: true, groups: examGroups(), onStatus: (s) => onProgress(i, examQuestions.length, `${q.question} — ${s}`) })
      const problem = r.offline ? `l’AI non ha risposto: ${r.content.split('\n')[0]}` : q.check(r, d)
      result = { id: q.id, question: q.question, goal: q.goal, passed: !problem, problem, reply: r.content, requests: r.requests, seconds: Math.round((Date.now() - started) / 1000), tools: r.toolsUsed }
    } catch (err) {
      if (!(err instanceof AiError)) throw err
      result = { id: q.id, question: q.question, goal: q.goal, passed: false, problem: err.message, reply: '', requests: 0, seconds: Math.round((Date.now() - started) / 1000), tools: [] }
      // con la chiave sbagliata è inutile continuare
      if (err.kind === 'chiave' || err.kind === 'bloccato' || err.kind === 'paese' || err.kind === 'rete') {
        results.push(result)
        break
      }
    }
    results.push(result)
  }
  onProgress(examQuestions.length, examQuestions.length, '')
  return results
}

/** il riassunto da copiare e mandare, se qualcosa non va. C'è solo la persona inventata, niente chiave né dati veri */
export function examReport(results: ExamResult[], provider: string, model: string) {
  const passed = results.filter((r) => r.passed).length
  const lines = [`Esame del consulente: ${passed} su ${examQuestions.length} (${provider}, ${model})`, '']
  for (const r of results) {
    lines.push(`${r.passed ? '✓' : '✗'} ${r.question} [${r.seconds} s, ${r.requests} richieste${r.tools.length ? `, ${r.tools.join(', ')}` : ''}]`)
    if (r.problem) lines.push(`  Problema: ${r.problem}`)
    if (r.reply) lines.push(`  Risposta: ${r.reply.replace(/\s+/g, ' ').slice(0, 400)}`)
  }
  return lines.join('\n')
}

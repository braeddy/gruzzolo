import { AiError, chatCompletion, parseJsonLoose, providers, type ApiMessage, type ChatOptions, type ContentPart } from './ai'
import { setSetting, type AiSettings, type ChatCard, type ChatMessage } from './db'
import { monthLabel, monthOf, shiftMonth, today } from './dates'
import { loadData, monthTotals, type AffordResult, type Data } from './finance'
import { savingMethods, verdicts } from './labels'
import { txContext } from './insights'
import { capLines, evaluatePlan, plannedIncome, proposeBudgets, savingTarget, type BudgetLine, type BudgetPlan } from './budgetPlan'
import { buildSystem, overviewFacts, routeQuestion, type Fact, type Route, type Section } from './aiContext'
import { affordForAi, pickTools, runTool, saveDecision, toolLabels } from './aiTools'
import { estimateTokens, unknownFigures } from './aiVerify'
import { groupBriefs, type GroupBrief } from './groups'
import { euroNumber, type ReceiptSource } from './receipt'

export { affordForAi, findCategory, mainAccount, saveDecision } from './aiTools'

// Il consulente. Come lavora, in ordine:
//  1. capisce che tipo di domanda è e fa PRIMA i calcoli che servono (aiContext.ts: routeQuestion);
//  2. chiede all'AI di ragionarci, con solo le informazioni utili (il piano gratuito concede poco spazio);
//  3. se all'AI serve altro può chiedere degli strumenti (aiTools.ts), che sono calcoli dell'app;
//  4. controlla che le cifre della risposta esistano davvero (aiVerify.ts);
//  5. se l'AI non è raggiungibile, risponde lo stesso con i calcoli già fatti.

const e = (c: number) => `${(c / 100).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`

export interface ChatResult {
  content: string
  cards: ChatCard[]
  notes?: string
  followUps?: string[]
  /** risposta preparata dall'app da sola: l'AI non era raggiungibile */
  offline?: boolean
}

export interface AgentResult extends ChatResult {
  toolsUsed: string[]
  requests: number
  /** cifre che non si è riusciti a ritrovare nei dati */
  unverified: string[]
}

export interface AgentOptions {
  signal?: AbortSignal
  onStatus?: (text: string) => void
  /** prova: l'AI lavora su dati finti e non si scrive niente (esame del consulente) */
  dryRun?: boolean
  /** i gruppi di cui fa parte: letti a parte, non servono a nessun altro calcolo */
  groups?: GroupBrief[]
}

/** se il modello scelto non esiste più, ci si ricorda di quello che ha risposto al suo posto */
async function chat(ai: AiSettings, messages: ApiMessage[], opts: ChatOptions & { dryRun?: boolean }) {
  const reply = await chatCompletion(ai, messages, opts)
  if (reply.modelGone && !opts.dryRun) setSetting('ai', { ...ai, model: reply.model }).catch(() => {})
  return reply
}

function cardText(c: ChatCard) {
  if (c.type === 'movimento') return c.undone ? '' : `registrato: ${c.label}`
  if (c.type === 'gruppo') return c.undone ? '' : `segnato nel gruppo: ${c.label}`
  if (c.type === 'memoria') return `memoria salvata: ${c.text}`
  if (c.type === 'verdetto') return `verdetto: ${verdicts[c.verdict].label}`
  return c.text
}

/** la conversazione recente che ci sta nello spazio rimasto: si parte dalle ultime battute e si torna indietro */
function fitHistory(history: ChatMessage[], room: number): ApiMessage[] {
  const out: ApiMessage[] = []
  let left = room
  let notes = 2
  const last = history[history.length - 1]
  for (let i = history.length - 1; i >= 0 && out.length < 16; i--) {
    const m = history[i]
    let message: ApiMessage
    let cost: number
    if (m.role === 'user') {
      if (m.image && m === last) {
        const parts: ContentPart[] = [{ type: 'text', text: m.content || 'Leggi questo scontrino e registra la spesa.' }, { type: 'image_url', image_url: { url: m.image } }]
        message = { role: 'user', content: parts }
        cost = estimateTokens(m.content) + 400
      } else {
        const content = m.image ? `${m.content} [foto allegata]` : m.content
        message = { role: 'user', content }
        cost = estimateTokens(content)
      }
    } else {
      const extras = (m.cards ?? []).map(cardText).filter(Boolean)
      // i calcoli delle ultime risposte restano: servono a capire "e se invece...?"
      if (m.notes && notes-- > 0) extras.push(`calcoli usati: ${m.notes}`)
      const text = m.content.length > 700 ? `${m.content.slice(0, 700)}…` : m.content
      const content = extras.length ? `${text}\n(${extras.join('; ')})` : text
      message = { role: 'assistant', content }
      cost = estimateTokens(content)
    }
    if (m !== last && cost > left) break
    left -= cost
    out.unshift(message)
  }
  while (out.length && out[0].role !== 'user') out.shift()
  return out
}

const messageText = (m: ApiMessage) => (typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.map((p) => (p.type === 'text' ? p.text : '')).join(' ') : '')

/** riscrittura se ci sono cifre che non risultano; se restano, lo si dice apertamente */
async function checkFigures(ai: AiSettings, messages: ApiMessage[], draft: string, sources: string[], opts: AgentOptions, state?: { requests: number }) {
  let text = draft
  let unknown = unknownFigures(text, sources)
  if (unknown.length) {
    opts.onStatus?.('Ricontrollo le cifre…')
    try {
      const again = await chat(ai, [...messages, { role: 'assistant', content: text }, { role: 'user', content: `Controllo automatico: queste cifre non risultano né dai dati né dagli strumenti: ${unknown.join(', ')}. Riscrivi la risposta usando solo cifre presenti nei dati, senza citare questo controllo.` }], { signal: opts.signal, onStatus: opts.onStatus, dryRun: opts.dryRun })
      if (state) state.requests++
      const second = unknownFigures(again.content, sources)
      if (second.length < unknown.length) {
        text = again.content
        unknown = second
      }
    } catch (err) {
      if (!(err instanceof AiError)) throw err
      // niente seconda risposta: resta la prima, con l'avviso qui sotto
    }
  }
  const content = unknown.length ? `${text}\n\n⚠ Da ricontrollare: non trovo nei tuoi dati ${unknown.length === 1 ? 'questa cifra' : 'queste cifre'}: ${unknown.join(', ')}.` : text
  return { content, unverified: unknown }
}

interface AgentState {
  requests: number
  toolsUsed: string[]
  notes: string[]
  cards: ChatCard[]
}

/** un giro completo con l'AI, con un certo spazio a disposizione */
async function conversation(ai: AiSettings, d: Data, history: ChatMessage[], route: Route, budget: number, useTools: boolean, opts: AgentOptions, state: AgentState) {
  const p = providers[ai.provider]
  const lastUser = history[history.length - 1]
  const question = lastUser?.content ?? ''
  const defs = useTools ? pickTools(route.tools) : []
  const toolCost = defs.length ? estimateTokens(JSON.stringify(defs)) : 0
  const system = buildSystem(d, { question, facts: route.facts, sections: route.sections, small: route.small, budget: budget - toolCost - 300 })
  const messages: ApiMessage[] = [{ role: 'system', content: system }, ...fitHistory(history, Math.max(200, budget - toolCost - estimateTokens(system)))]
  const sources = messages.map(messageText)
  const maxChars = Math.round(p.contextTokens * 0.6)
  const rounds = defs.length ? p.toolRounds : 0
  let data = d
  let groups = opts.groups

  for (let round = 0; ; round++) {
    const closing = round >= rounds
    const reply = await chat(ai, messages, { tools: defs, toolChoice: defs.length && closing ? 'none' : undefined, signal: opts.signal, onStatus: opts.onStatus, dryRun: opts.dryRun })
    state.requests++
    if (!reply.toolCalls.length || (closing && reply.content)) {
      const checked = await checkFigures(ai, messages, reply.content, sources, opts, state)
      return { ...checked, content: reply.truncated ? `${checked.content}\n\n(La risposta è stata tagliata: scrivimi «continua».)` : checked.content }
    }
    // il modello insiste a voler usare strumenti: si riparte senza
    if (closing) throw new AiError('L’AI non è riuscita a usare i suoi strumenti.', undefined, 'strumento')

    // il messaggio va rimandato così com'è (Gemini ci mette dentro dati che servono al giro dopo)
    messages.push({ role: 'assistant', content: reply.content || null, tool_calls: reply.toolCalls })
    let wrote = false
    for (const call of reply.toolCalls) {
      const name = call.function.name.split(/[<\s]/)[0]
      opts.onStatus?.(toolLabels[name] ?? 'Faccio i conti…')
      let args: Record<string, unknown> = {}
      try {
        args = JSON.parse(call.function.arguments || '{}')
      } catch {
        // argomenti illeggibili: lo strumento risponderà con un errore
      }
      let result: unknown
      try {
        const outcome = await runTool(name, args, { d: data, question, hasImage: !!lastUser?.image, dryRun: opts.dryRun, maxItems: p.contextTokens < 4000 ? 12 : 40, groups })
        result = outcome.result
        if (outcome.card) {
          state.cards.push(outcome.card)
          wrote = true
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') throw err
        result = { errore: (err as Error).message }
      }
      state.toolsUsed.push(name)
      const text = JSON.stringify(result).slice(0, maxChars)
      messages.push({ role: 'tool', tool_call_id: call.id, content: text })
      sources.push(text)
      state.notes.push(`${name}: ${text.slice(0, 260)}`)
    }
    if (wrote && !opts.dryRun) {
      data = await loadData()
      if (groups?.length) groups = await groupBriefs()
    }
  }
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** quando l'AI non risponde, i calcoli dell'app restano validi: meglio darli che mostrare un errore e basta */
function offlineAnswer(facts: Fact[], err: AiError) {
  const body = facts.map((f) => [`**${capitalize(f.title)}**`, ...f.lines.map((l) => `- ${l}`)].join('\n')).join('\n\n')
  return `${err.message}\n\nI calcoli però li faccio anche da solo:\n\n${body}`
}

/** una risposta della chat. `d` si passa da fuori così l'esame può usare una persona finta */
export async function runAgent(ai: AiSettings, d: Data, chatHistory: ChatMessage[], opts: AgentOptions = {}): Promise<AgentResult> {
  const p = providers[ai.provider]
  const history = chatHistory.filter((m) => !m.error && !m.offline)
  const lastUser = [...history].reverse().find((m) => m.role === 'user')
  const route = routeQuestion(d, lastUser?.content ?? '', { hasImage: !!lastUser?.image, groups: opts.groups })
  const state: AgentState = { requests: 0, toolsUsed: [], notes: [], cards: [] }
  if (route.decision) {
    state.cards.push({ type: 'verdetto', verdict: route.decision.verdict, item: route.decision.item, price: route.decision.price })
    if (!opts.dryRun) await saveDecision(route.decision, 'valutato in chat')
  }
  const factNotes = route.facts.map((f) => `${f.title}: ${f.lines.slice(0, 3).join(' ')}`.slice(0, 320))
  opts.onStatus?.(route.facts.length ? 'Guardo i tuoi numeri…' : 'Ci penso…')

  const finish = (r: { content: string; unverified: string[] }): AgentResult => ({
    content: r.content,
    cards: state.cards,
    notes: [...factNotes, ...state.notes].join(' | ').slice(0, 900) || undefined,
    followUps: route.followUps,
    toolsUsed: state.toolsUsed,
    requests: state.requests,
    unverified: r.unverified,
  })

  try {
    try {
      return finish(await conversation(ai, d, history, route, p.contextTokens, true, opts, state))
    } catch (err) {
      if (!(err instanceof AiError)) throw err
      if (err.kind === 'troppo-grande') {
        // ci si ristringe e si riprova: meno sezioni, meno conversazione, strumenti solo se non ci sono già i calcoli
        return finish(await conversation(ai, d, history, { ...route, sections: [] }, Math.round(p.contextTokens * 0.6), !route.facts.length, opts, state))
      }
      // nessun modello riesce a usare gli strumenti: risponde lo stesso, con quello che sa
      if (err.kind === 'strumento') return finish(await conversation(ai, d, history, route, p.contextTokens, false, opts, state))
      throw err
    }
  } catch (err) {
    if (!(err instanceof AiError) || !route.facts.length) throw err
    return { ...finish({ content: offlineAnswer(route.facts, err), unverified: [] }), offline: true }
  }
}

export async function askAssistant(ai: AiSettings, history: ChatMessage[], opts: AgentOptions = {}): Promise<AgentResult> {
  return runAgent(ai, await loadData(), history, { ...opts, groups: await groupBriefs() })
}

// ---------- risposte su una cosa sola (senza conversazione) ----------

interface AdviseOptions extends AgentOptions {
  question: string
  facts?: Fact[]
  sections?: Section[]
  maxTokens?: number
}

async function advise(ai: AiSettings, d: Data, prompt: string, o: AdviseOptions) {
  const p = providers[ai.provider]
  const ask = async (budget: number, sections: Section[]) => {
    const system = buildSystem(d, { question: o.question, facts: o.facts, sections, budget: budget - estimateTokens(prompt) })
    const messages: ApiMessage[] = [
      { role: 'system', content: system },
      { role: 'user', content: prompt },
    ]
    const reply = await chat(ai, messages, { signal: o.signal, onStatus: o.onStatus, maxTokens: o.maxTokens, dryRun: o.dryRun })
    return (await checkFigures(ai, messages, reply.content, messages.map(messageText), o)).content
  }
  try {
    return await ask(p.contextTokens, o.sections ?? [])
  } catch (err) {
    if (err instanceof AiError && err.kind === 'troppo-grande') return ask(Math.round(p.contextTokens * 0.6), [])
    throw err
  }
}

export async function adviseOnPurchase(ai: AiSettings, r: AffordResult, extra: string) {
  const d = await loadData()
  const prompt = `Posso permettermi "${r.item}" a ${e(r.price)}${r.monthly ? ` in rate da ${e(r.monthly)}` : ''}? Per me è: ${r.need}.${extra ? ` Dettagli: ${extra}.` : ''}

Il calcolo dell'app ha dato questo risultato (non contraddire i numeri):
${JSON.stringify(affordForAi(r))}

In massimo 120 parole:
1) prima frase netta con il verdetto;
2) il perché con 1-3 numeri chiave, collegandoti a obiettivi, memorie, scadenze e decisioni passate se c'entrano;
3) un consiglio pratico: l'alternativa migliore o il piano per arrivarci senza danni.`
  return advise(ai, d, prompt, { question: `${r.item} ${extra}`, sections: ['decisioni', 'scadenze'] })
}

/** analisi complessiva dei conti: cosa va bene, cosa sistemare, azioni concrete */
export async function checkup(ai: AiSettings) {
  const d = await loadData()
  const prompt = `Fammi un check-up oggettivo delle mie finanze, basato SOLO sui dati. Ragiona prima in percentuali sulle entrate e poi in euro.
Struttura (titoli in grassetto, frasi brevi, massimo 220 parole):
**In una frase** – il giudizio complessivo, franco.
**Cosa va bene** – 1-3 punti con numeri.
**Cosa sistemare** – 1-4 punti in ordine di quanto valgono, con numeri.
**Da fare questo mese** – 3 azioni concrete e misurabili, la prima è la prossima mossa del piano.
Se ci sono pochi dati dillo e suggerisci cosa registrare.`
  return advise(ai, d, prompt, { question: 'check-up finanze obiettivi', facts: overviewFacts(d), sections: ['segnali', 'storico', 'decisioni'] })
}

/** parere breve e oggettivo su un singolo movimento già registrato */
export async function adviseOnTransaction(ai: AiSettings, txId: string) {
  const d = await loadData()
  const tx = d.transactions.find((t) => t.id === txId)
  if (!tx) throw new Error('Movimento non trovato.')
  const cat = d.categories.find((c) => c.id === tx.categoryId)
  const facts = txContext(d, tx).map((l) => `- ${l.text}`).join('\n')
  const prompt = `Dammi un parere oggettivo su questo movimento: ${tx.kind} di ${e(tx.amount)} il ${tx.date}, categoria ${cat?.name ?? 'nessuna'} (${cat?.group ?? ''}), nota "${tx.note}".
Fatti calcolati dall'app:
${facts || '- nessun confronto disponibile'}
In massimo 80 parole: è stata una spesa sensata rispetto alla mia situazione? Se si ripete, quanto pesa in un anno? Un consiglio pratico per la prossima volta. Franco ma senza prediche.`
  return advise(ai, d, prompt, { question: `${cat?.name ?? ''} ${tx.note}` })
}

/** commento sulla chiusura di un mese: cosa è andato bene, cosa cambiare in quello nuovo */
export async function reviewMonth(ai: AiSettings, month: string) {
  const d = await loadData()
  const now = monthTotals(d, month)
  const prev = monthTotals(d, shiftMonth(month, -1))
  const cat = (id: string) => d.categories.find((c) => c.id === id)
  const rows = [...now.byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id, v]) => `- ${cat(id)?.name ?? 'senza categoria'}: ${e(v)} (mese prima ${e(prev.byCategory.get(id) ?? 0)})`)
    .join('\n')
  const left = now.income - now.expense
  const spent = now.income > 0 ? Math.round((now.expense / now.income) * 100) : 0
  const prompt = `È finito ${monthLabel(month)}: commentalo in massimo 130 parole, come un amico che guarda i numeri con me.
Entrate ${e(now.income)}, uscite ${e(now.expense)} (${spent}% delle entrate), differenza ${e(left)}.
Mese prima: entrate ${e(prev.income)}, uscite ${e(prev.expense)}.
Spese per categoria:
${rows || '- nessuna'}

Struttura, senza titoli in grassetto:
1) una frase su com'è andato davvero, franca;
2) la cosa andata meglio e quella andata peggio, con una cifra ciascuna;
3) una sola cosa concreta da fare nel mese appena iniziato, misurabile.
Non ripetere tutti i numeri che ti ho dato.`
  return advise(ai, d, prompt, { question: `chiusura mese ${rows}` })
}

// ---------- budget mensile proposto dall'AI ----------

/**
 * Proposta dell'AI. Parte dalle ENTRATE e dai limiti calcolati dall'app (50/30/20, fondo emergenza,
 * obiettivi): l'AI può spostare i soldi tra le categorie e spiegare, ma non può alzare il tetto di spesa
 * oltre quello che le entrate permettono né scendere sotto le spese fisse. Tutto viene ricontrollato qui.
 */
export async function proposeBudgetsWithAi(ai: AiSettings): Promise<BudgetPlan> {
  const d = await loadData()
  const auto = proposeBudgets(d)
  if (auto.needsIncome) return auto
  const target = savingTarget(d)
  const inc = plannedIncome(d)
  const cats = d.categories.filter((c) => !c.archived && c.group !== 'entrata')
  const byId = new Map(auto.lines.map((l) => [l.categoryId, l]))
  // solo le categorie che usa: mandarle tutte costa spazio e non aggiunge niente
  const table = cats
    .filter((c) => byId.has(c.id))
    .map((c) => {
      const l = byId.get(c.id)!
      return `- ${c.name} (${c.group === 'necessita' ? 'necessità' : 'desiderio'}): di solito ${e(l.usual)}, fissa ${e(l.fixed)}, proposta dell'app ${e(l.amount)}`
    })
    .join('\n')
  // il tetto massimo assoluto: anche la proposta più generosa deve lasciare almeno il 10% da parte
  const hardCap = Math.max(auto.total, Math.round(auto.income * 0.9))
  const prompt = `Preparami il budget mensile partendo dalle mie ENTRATE, come farebbe un consulente, non copiando quanto spendo di solito.

ENTRATE NETTE: ${e(auto.income)}${inc.variable ? ' (entrate variabili: già tolto il 10% per prudenza)' : ''}.
RISPARMIO DA LASCIARE: ${e(target.amount)} al mese (${target.reason}). Metodo: ${savingMethods[d.settings.method].label}.
TETTO DI SPESA CALCOLATO: ${e(auto.total)}. MAI oltre ${e(hardCap)}.
CONTROLLI DELL'APP:
${auto.rules.map((x) => `- ${x.label}: ${x.detail}`).join('\n')}

CATEGORIE:
${table}

Regole: la parte fissa non si taglia; necessità al massimo 50% delle entrate, desideri 30%; taglia prima i desideri più grossi e le spese ripetute; tieni conto di memorie e obiettivi.
Rispondi SOLO con JSON: {"budget":[{"categoria":"nome esatto","importo":euro interi,"motivo":"massimo 12 parole"}],"commento":"massimo 3 frasi franche: parti dalle entrate e di' quanto resta da parte e perché"}`
  const p = providers[ai.provider]
  const system = buildSystem(d, { question: 'budget del mese', budget: p.contextTokens - estimateTokens(prompt) })
  const reply = await chat(
    ai,
    [
      { role: 'system', content: system },
      { role: 'user', content: prompt },
    ],
    { json: true },
  )
  const parsed = parseJsonLoose<{ budget?: { categoria?: string; importo?: number; motivo?: string }[]; commento?: string }>(reply.content)
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
  const lines: BudgetLine[] = []
  for (const x of parsed?.budget ?? []) {
    const c = cats.find((k) => norm(k.name) === norm(String(x.categoria ?? '')))
    if (!c || lines.some((l) => l.categoryId === c.id)) continue
    const base = byId.get(c.id)
    const fixed = base?.fixed ?? 0
    const amount = Math.max(fixed, Math.round(Number(x.importo) || 0) * 100)
    if (!amount) continue
    lines.push({ categoryId: c.id, amount, usual: base?.usual ?? 0, fixed, reason: String(x.motivo ?? '').slice(0, 140) || base?.reason || '' })
  }
  if (!lines.length) throw new Error('L’AI non ha dato una proposta valida: ti mostro quella automatica.')
  // le spese fisse che l'AI ha dimenticato restano comunque nel budget
  for (const l of auto.lines) if (l.fixed > 0 && !lines.some((x) => x.categoryId === l.categoryId)) lines.push(l)

  // se l'AI ha sforato il tetto, si riporta sotto partendo dai desideri
  const trimmed = capLines(d, lines, hardCap)
  const total = lines.reduce((s, l) => s + l.amount, 0)
  lines.sort((a, b) => b.amount - a.amount)

  const commento = String(parsed?.commento ?? '').slice(0, 400)
  const note = `${commento || auto.note}${trimmed ? ' (Ho abbassato la proposta dell’AI: superava quello che le tue entrate permettono.)' : ''}`
  // i controlli si rifanno sulle cifre dell'AI, altrimenti racconterebbero la proposta automatica
  return { ...auto, ...evaluatePlan(d, lines, inc, target), lines, total, margin: 0, note, source: 'ai' }
}

// ---------- inserimento rapido con l'AI ----------

export interface ParsedTx {
  tipo: 'uscita' | 'entrata'
  importo: number
  categoria?: string
  conto?: string
  data?: string
  nota?: string
}

/** il pezzo del messaggio con lo scontrino: la foto, o il testo di un PDF digitale */
function withReceipt(prompt: string, source?: ReceiptSource): string | ContentPart[] {
  if (source?.image) return [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: source.image } }]
  if (source?.text) return `${prompt}\n\nTESTO DELLO SCONTRINO (da un PDF, riga per riga):\n${source.text}`
  return prompt
}

/** come si leggono gli scontrini italiani: le parole che ingannano di più */
const receiptHints = `- Le cifre sono scritte all'italiana (12,50 = 12.5): nel JSON scrivile come numeri con il punto.
- Il totale è quello pagato: "TOTALE", "TOTALE COMPLESSIVO", "IMPORTO PAGATO", "TOTALE EURO". Non è il subtotale, non è l'IVA ("DI CUI IVA"), non è il resto né il contante dato.`

export async function parseWithAi(ai: AiSettings, text: string, source?: ReceiptSource): Promise<ParsedTx | null> {
  const d = await loadData()
  const out = d.categories.filter((c) => c.group !== 'entrata' && !c.archived).map((c) => c.name)
  const inc = d.categories.filter((c) => c.group === 'entrata' && !c.archived).map((c) => c.name)
  const accounts = d.accounts.filter((a) => !a.archived && a.kind !== 'gruppo').map((a) => a.name)
  const from = source?.image ? 'dalla foto dello scontrino' : source?.text ? 'dallo scontrino qui sotto' : 'dal testo'
  const instructions = `Estrai UN movimento ${from}. Oggi è ${today()} (${monthLabel(monthOf(today()))}; il mese scorso è ${shiftMonth(monthOf(today()), -1)}).
Categorie uscita: ${out.join(', ')}.
Categorie entrata: ${inc.join(', ')}.
Conti: ${accounts.join(', ')}.
${source ? `${receiptHints}\n` : ''}Rispondi SOLO con JSON: {"tipo":"uscita"|"entrata","importo":numero in euro,"categoria":"una delle categorie","conto":"uno dei conti o null","data":"AAAA-MM-GG","nota":"descrizione breve con il negozio o la cosa"}. Se non c'è nessun importo rispondi {"importo":0}.`
  const content = withReceipt(`${instructions}\n\nTesto: ${text || (source ? '(vedi scontrino)' : '')}`, source)
  const read = async (think: boolean) => {
    const reply = await chat(ai, [{ role: 'user', content }], { json: true, maxTokens: think ? 2400 : 800, think })
    const parsed = parseJsonLoose<ParsedTx>(reply.content)
    const importo = euroNumber(parsed?.importo)
    return parsed && importo > 0 ? { ...parsed, importo } : null
  }
  const first = await read(false)
  // uno scontrino non letto si riprova una volta con calma (il modello ci ragiona sopra): più lento, ma capita di rado
  if (first || !source) return first
  return read(true).catch(() => null)
}

// ---------- scontrino letto voce per voce (spese dei gruppi) ----------

export interface ReceiptRead {
  negozio?: string
  data?: string
  /** euro */
  totale: number
  voci: { nome: string; prezzo: number }[]
}

/** in centesimi, quanto la somma delle voci si allontana dal totale (0 se non ci sono voci) */
export function receiptGap(r: ReceiptRead) {
  if (!r.voci.length) return 0
  const sum = r.voci.reduce((s, v) => s + Math.round(v.prezzo * 100), 0)
  return sum - Math.round(r.totale * 100)
}

/** le voci tornano con il totale? Si lascia un margine per gli arrotondamenti */
export const receiptAddsUp = (r: ReceiptRead) => Math.abs(receiptGap(r)) <= Math.max(10, Math.round(r.totale)) // 10 centesimi o l'1%

/** mette in ordine quello che risponde l'AI: cifre come numeri, righe vuote o a zero tolte */
export function cleanReceipt(parsed: Partial<Record<keyof ReceiptRead, unknown>> | null): ReceiptRead | null {
  const total = euroNumber(parsed?.totale)
  if (!parsed || !(total > 0)) return null
  const voci = (Array.isArray(parsed.voci) ? (parsed.voci as { nome?: unknown; prezzo?: unknown }[]) : [])
    .map((v) => ({ nome: String(v?.nome ?? '').trim(), prezzo: euroNumber(v?.prezzo) }))
    .filter((v) => v.nome && Number.isFinite(v.prezzo) && v.prezzo !== 0)
  const data = typeof parsed.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.data) ? parsed.data : undefined
  return { negozio: parsed.negozio ? String(parsed.negozio).trim() || undefined : undefined, data, totale: total, voci }
}

/**
 * legge totale, negozio, giorno e le singole righe di uno scontrino: serve a dividerlo voce per voce.
 * Prima una lettura veloce, senza ragionamento. Se il totale manca o le voci non tornano con il totale,
 * una seconda lettura con calma, che sa cosa non tornava; si tiene la lettura più coerente.
 */
export async function readReceipt(ai: AiSettings, source: ReceiptSource): Promise<ReceiptRead | null> {
  const prompt = `Leggi lo scontrino ${source.image ? 'nella foto' : 'qui sotto'}. Oggi è ${today()}.
Rispondi SOLO con JSON: {"negozio":"nome del negozio o del locale","data":"AAAA-MM-GG","totale":numero in euro,"voci":[{"nome":"cosa","prezzo":numero in euro}]}.
${receiptHints}
- "voci": una riga per ogni cosa comprata (anche il coperto e il servizio), con il prezzo della riga: se c'è una quantità ("2 x 1,50"), il prezzo già moltiplicato. Gli sconti sono voci con prezzo negativo.
- Non sono voci: totale, subtotale, IVA, resto, contanti, carta, bancomat, punti, codici.
- La somma delle voci deve fare il totale: se non torna, rileggi le righe.
- Se non riesci a leggere il totale rispondi {"totale":0}.`
  const read = async (think: boolean, note = '') => {
    const reply = await chat(ai, [{ role: 'user', content: withReceipt(prompt + note, source) }], { json: true, maxTokens: think ? 4096 : 1800, think })
    return cleanReceipt(parseJsonLoose(reply.content))
  }
  const first = await read(false)
  if (first && receiptAddsUp(first)) return first
  const note = first
    ? `\n\nUna prima lettura ha trovato totale ${first.totale} e voci che sommano ${(first.voci.reduce((s, v) => s + Math.round(v.prezzo * 100), 0) / 100).toFixed(2)}: non tornano. Rileggi con attenzione ogni riga e il totale.`
    : ''
  const second = await read(true, note).catch(() => null)
  if (!second) return first
  if (!first || receiptAddsUp(second)) return second
  return Math.abs(receiptGap(second)) < Math.abs(receiptGap(first)) ? second : first
}

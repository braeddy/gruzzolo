import { AiError, chatCompletion, parseJsonLoose, type ApiMessage, type ChatOptions, type ContentPart } from './ai'
import { setSetting, type AiSettings } from './db'
import { monthLabel, monthOf, shiftMonth, today } from './dates'
import { loadData, monthTotals, type Data } from './finance'
import { savingMethods } from './labels'
import { txContext } from './insights'
import { capLines, evaluatePlan, plannedIncome, proposeBudgets, savingTarget, type BudgetLine, type BudgetPlan } from './budgetPlan'
import { buildSystem } from './aiContext'
import { unknownFigures } from './aiVerify'
import { euroNumber, type ReceiptSource } from './receipt'

// L'AI per le cose su cui serve: il parere su un movimento, il commento alla chiusura del mese, la proposta di budget,
// le frasi e gli scontrini da trasformare in movimento. I calcoli li fa sempre l'app (finance.ts, budgetPlan.ts):
// l'AI riceve i risultati e li spiega, e le cifre della risposta si ricontrollano (aiVerify.ts).

const e = (c: number) => `${(c / 100).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`

interface AskOptions {
  signal?: AbortSignal
  onStatus?: (text: string) => void
}

/** se il modello scelto non esiste più, ci si ricorda di quello che ha risposto al suo posto */
async function chat(ai: AiSettings, messages: ApiMessage[], opts: ChatOptions) {
  const reply = await chatCompletion(ai, messages, opts)
  if (reply.modelGone) setSetting('ai', { ...ai, model: reply.model }).catch(() => {})
  return reply
}

const messageText = (m: ApiMessage) => (typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.map((p) => (p.type === 'text' ? p.text : '')).join(' ') : '')

/** riscrittura se ci sono cifre che non risultano; se restano, lo si dice apertamente */
async function checkFigures(ai: AiSettings, messages: ApiMessage[], draft: string, sources: string[], opts: AskOptions) {
  let text = draft
  let unknown = unknownFigures(text, sources)
  if (unknown.length) {
    opts.onStatus?.('Ricontrollo le cifre…')
    try {
      const again = await chat(ai, [...messages, { role: 'assistant', content: text }, { role: 'user', content: `Controllo automatico: queste cifre non risultano dai dati: ${unknown.join(', ')}. Riscrivi la risposta usando solo cifre presenti nei dati, senza citare questo controllo.` }], { signal: opts.signal, onStatus: opts.onStatus })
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
  return unknown.length ? `${text}\n\n⚠ Da ricontrollare: non trovo nei tuoi dati ${unknown.length === 1 ? 'questa cifra' : 'queste cifre'}: ${unknown.join(', ')}.` : text
}

// ---------- risposte su una cosa sola (senza conversazione) ----------

/** una domanda sola all'AI, con le regole e il riassunto del mese; le cifre della risposta si ricontrollano */
async function advise(ai: AiSettings, d: Data, prompt: string, o: AskOptions = {}) {
  const messages: ApiMessage[] = [
    { role: 'system', content: buildSystem(d) },
    { role: 'user', content: prompt },
  ]
  const reply = await chat(ai, messages, { signal: o.signal, onStatus: o.onStatus })
  return checkFigures(ai, messages, reply.content, messages.map(messageText), o)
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
  return advise(ai, d, prompt)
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
  return advise(ai, d, prompt)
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

Regole: la parte fissa non si taglia; necessità al massimo 50% delle entrate, desideri 30%; taglia prima i desideri più grossi e le spese ripetute; tieni conto degli obiettivi.
Rispondi SOLO con JSON: {"budget":[{"categoria":"nome esatto","importo":euro interi,"motivo":"massimo 12 parole"}],"commento":"massimo 3 frasi franche: parti dalle entrate e di' quanto resta da parte e perché"}`
  const system = buildSystem(d)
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

interface ParsedTx {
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

/** chi aspetta la lettura di uno scontrino vede a che punto è («Ricontrollo le righe…», «riprendo tra 12 secondi») */
export interface ReadOptions {
  onStatus?: (text: string) => void
  signal?: AbortSignal
}

export async function parseWithAi(ai: AiSettings, text: string, source?: ReceiptSource, opts: ReadOptions = {}): Promise<ParsedTx | null> {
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
    const reply = await chat(ai, [{ role: 'user', content }], { json: true, maxTokens: think ? 2400 : 800, think, onStatus: opts.onStatus, signal: opts.signal })
    const parsed = parseJsonLoose<ParsedTx>(reply.content)
    const importo = euroNumber(parsed?.importo)
    return parsed && importo > 0 ? { ...parsed, importo } : null
  }
  const first = await read(false)
  // uno scontrino non letto si riprova una volta con calma (il modello ci ragiona sopra): più lento, ma capita di rado
  if (first || !source) return first
  opts.onStatus?.('Non trovo il totale, lo rileggo con calma…')
  return read(true).catch(() => null)
}

// ---------- scontrino letto voce per voce (spese dei gruppi) ----------

interface ReceiptRead {
  negozio?: string
  data?: string
  /** euro */
  totale: number
  voci: { nome: string; prezzo: number }[]
}

/** in centesimi, quanto la somma delle voci si allontana dal totale (0 se non ci sono voci) */
function receiptGap(r: ReceiptRead) {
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
 * Prima una lettura veloce, senza ragionamento. Se le voci non tornano con il totale, una seconda lettura
 * ancora veloce, che sa cosa non tornava; si tiene la lettura più coerente. Il ragionamento (lento: con le voci
 * di uno scontrino lungo arrivava a un minuto e passa, e due foto di fila finivano il limite al minuto di Groq)
 * resta solo per quando il totale non si trova proprio.
 */
export async function readReceipt(ai: AiSettings, source: ReceiptSource, opts: ReadOptions = {}): Promise<ReceiptRead | null> {
  const prompt = `Leggi lo scontrino ${source.image ? 'nella foto' : 'qui sotto'}. Oggi è ${today()}.
Rispondi SOLO con JSON: {"negozio":"nome del negozio o del locale","data":"AAAA-MM-GG","totale":numero in euro,"voci":[{"nome":"cosa","prezzo":numero in euro}]}.
${receiptHints}
- "voci": una riga per ogni cosa comprata (anche il coperto e il servizio), con il prezzo della riga: se c'è una quantità ("2 x 1,50"), il prezzo già moltiplicato. Gli sconti sono voci con prezzo negativo.
- Non sono voci: totale, subtotale, IVA, resto, contanti, carta, bancomat, punti, codici.
- La somma delle voci deve fare il totale: se non torna, rileggi le righe.
- Se non riesci a leggere il totale rispondi {"totale":0}.`
  const read = async (think: boolean, note = '') => {
    const reply = await chat(ai, [{ role: 'user', content: withReceipt(prompt + note, source) }], { json: true, maxTokens: think ? 4096 : 1800, think, onStatus: opts.onStatus, signal: opts.signal })
    return cleanReceipt(parseJsonLoose(reply.content))
  }
  const first = await read(false)
  if (first && receiptAddsUp(first)) return first
  const note = first
    ? `\n\nUna prima lettura ha trovato totale ${first.totale} e voci che sommano ${(first.voci.reduce((s, v) => s + Math.round(v.prezzo * 100), 0) / 100).toFixed(2)}: non tornano. Rileggi con attenzione ogni riga e il totale.`
    : ''
  opts.onStatus?.(first ? 'Le righe non tornano con il totale, le ricontrollo…' : 'Non trovo il totale, lo rileggo con calma…')
  const second = await read(!first, note).catch((e) => {
    if ((e as Error).name === 'AbortError') throw e
    return null
  })
  if (!second) return first
  if (!first || receiptAddsUp(second)) return second
  return Math.abs(receiptGap(second)) < Math.abs(receiptGap(first)) ? second : first
}

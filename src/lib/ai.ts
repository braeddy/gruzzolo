import type { AiProviderId, AiSettings } from './db'
import { readSetting, writeSetting } from './storage'

// Collegamento all'AI senza server: il telefono chiama direttamente il servizio con la chiave
// gratuita della persona. Gemini e Groq parlano lo stesso "formato OpenAI", quindi il codice è uno solo.
//
// I servizi gratuiti cadono, hanno limiti stretti e ogni tanto rispondono male: qui dentro si gestisce tutto
// questo (attese, altri modelli, risposte vuote), così chi chiede non vede mai un errore che si poteva evitare.

export interface Provider {
  id: AiProviderId
  label: string
  baseUrl: string
  defaultModel: string
  /** modelli gratuiti da provare, in ordine, se quello scelto non risponde */
  fallbackModels: string[]
  /** può leggere le foto (scontrini) */
  vision: boolean
  /** se solo alcuni modelli vedono le immagini: le richieste con una foto vanno a questi, in ordine */
  visionModels?: string[]
  keyUrl: string
  /** come si chiamano i modelli da proporre nell'elenco */
  modelFilter: (id: string) => boolean
  privacy: string
  /** quanto mandare al massimo a ogni richiesta (in token stimati): Groq gratis concede 8.000 token al minuto in tutto */
  contextTokens: number
  /** lunghezza massima della risposta, ragionamento del modello compreso */
  maxOutput: number
  /** quanti giri di strumenti concedere prima di pretendere la risposta */
  toolRounds: number
}

export const providers: Record<AiProviderId, Provider> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-flash-latest',
    fallbackModels: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    vision: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    modelFilter: (id) => /gemini/.test(id) && /flash/.test(id) && !/(image|tts|audio|live|embedding|thinking-exp)/.test(id),
    privacy: 'Con il piano gratuito Google può usare le conversazioni per migliorare i suoi servizi. Legge anche le foto degli scontrini.',
    contextTokens: 9000,
    maxOutput: 4096,
    toolRounds: 4,
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    fallbackModels: ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b'],
    // novembre 2026: su Groq guardano le immagini Qwen 3.8 ("preview", ogni foto conta 2.048 token) e Muse Spark
    // ("limited preview", fino a 1.026 token a foto): il secondo serve quando il primo è al limite, invece di aspettare
    vision: true,
    visionModels: ['qwen/qwen3.8-27b', 'meta-models/muse-spark-open'],
    keyUrl: 'https://console.groq.com/keys',
    modelFilter: (id) => !/(whisper|tts|guard|embed|prompt|orpheus|compound)/.test(id),
    privacy: 'Groq dichiara di non usare i tuoi dati per addestrare i modelli. Legge anche le foto degli scontrini.',
    contextTokens: 2400,
    maxOutput: 1200,
    toolRounds: 2,
  },
}

export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }

export interface ToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

export type ApiMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string | ContentPart[] }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string }

export interface ToolDef {
  type: 'function'
  function: { name: string; description: string; parameters: Record<string, unknown> }
}

/** che cosa è andato storto: serve a decidere cosa fare, non solo cosa scrivere */
export type AiErrorKind = 'chiave' | 'bloccato' | 'paese' | 'limite' | 'limite-giorno' | 'troppo-grande' | 'modello' | 'rete' | 'tempo' | 'servizio' | 'strumento' | 'vuota' | 'altro'

export class AiError extends Error {
  status?: number
  kind: AiErrorKind
  /** secondi da aspettare, se il servizio lo dice */
  wait?: number
  constructor(message: string, status?: number, kind: AiErrorKind = 'altro', wait?: number) {
    super(message)
    this.status = status
    this.kind = kind
    this.wait = wait
  }
}

/** quanti secondi aspettare secondo il testo dell'errore: Groq scrive "try again in 1m2.5s", Google "retry in 23s" o retryDelay "23s" */
export function waitFromBody(body: string): number | undefined {
  const m = /(?:try again|retry)[^0-9]{0,12}(?:(\d+)h)?(?:(\d+)m(?!s))?(?:(\d+(?:\.\d+)?)s)?/i.exec(body)
  if (m && (m[1] || m[2] || m[3])) return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
  const d = /retryDelay"?\s*:\s*"(\d+(?:\.\d+)?)s"/i.exec(body)
  return d ? Number(d[1]) : undefined
}

/** il limite è quello del giorno? Allora aspettare non serve: si cambia modello */
const dailyLimit = (body: string) => /per day|\bTPD\b|\bRPD\b|PerDay|daily/i.test(body)

const humanWait = (seconds: number) => {
  if (seconds < 90) return `${Math.ceil(seconds)} secondi`
  if (seconds < 5400) return `${Math.ceil(seconds / 60)} minuti`
  return `${Math.round(seconds / 3600)} ore`
}

/** traduce un errore del servizio in una spiegazione per chi usa l'app */
export function classifyError(status: number, body: string): AiError {
  if (status === 401 || /API key not valid|valid API key|API_KEY_INVALID|invalid_api_key/i.test(body))
    return new AiError('La chiave dell’AI non è valida. Controllala in Impostazioni → Collegamento AI.', status, 'chiave')
  if (status === 403 && /location is not supported|not available in your (country|region)|unsupported_country|region/i.test(body))
    return new AiError('Il servizio dell’AI non è disponibile dal paese da cui ti colleghi (hai una VPN accesa?). Spegnila o prova con l’altro servizio (Groq o Gemini).', status, 'paese')
  if (status === 403)
    return new AiError('Il servizio ha bloccato l’accesso con questa chiave (per esempio età dell’account da verificare o account di scuola/lavoro). Prova con l’altro servizio (Groq o Gemini) o con un altro account.', status, 'bloccato')
  if (status === 413 || /request too large|reduce your message size|context_length_exceeded|maximum context length/i.test(body))
    return new AiError('La domanda è troppo lunga per il piano gratuito dell’AI.', status, 'troppo-grande')
  if (status === 429) {
    const wait = waitFromBody(body)
    if (dailyLimit(body))
      return new AiError(`Hai finito i messaggi gratuiti di oggi di questo servizio${wait ? `: tornano tra circa ${humanWait(wait)}` : ''}. I calcoli dell’app continuano a funzionare.`, status, 'limite-giorno', wait)
    return new AiError(`L’AI è al limite gratuito in questo momento${wait ? `: riprova tra ${humanWait(wait)}` : ': riprova tra un minuto'}.`, status, 'limite', wait)
  }
  if (status === 404) return new AiError('Il modello scelto non esiste più. Scegline un altro nelle impostazioni dell’AI.', status, 'modello')
  if (/tool_use_failed|failed to call a function|invalid tool call|failed_generation/i.test(body)) return new AiError('L’AI non è riuscita a usare i suoi strumenti.', status, 'strumento')
  if (status >= 500 || status === 408) return new AiError('Il servizio dell’AI ha un problema in questo momento. Riprova tra poco.', status, 'servizio')
  return new AiError(`L’AI ha risposto con un errore (${status}).`, status, 'altro')
}

/** toglie il ragionamento e i segni interni che alcuni modelli lasciano nel testo */
export function cleanReply(text: string) {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/i, '')
    .replace(/<\|[^|>]*\|>/g, '')
    .trim()
}

export interface ChatOptions {
  tools?: ToolDef[]
  /** 'none': gli strumenti restano descritti ma ora serve la risposta scritta */
  toolChoice?: 'auto' | 'none'
  json?: boolean
  signal?: AbortSignal
  /** lunghezza massima della risposta (se manca: quella del servizio) */
  maxTokens?: number
  /** avvisi da mostrare a chi aspetta ("riprendo tra 12 secondi") */
  onStatus?: (text: string) => void
  /** false: lavoro di sola lettura (scontrini, frasi da trasformare in movimento), il modello risponde senza ragionarci
   *  sopra. Prima uno scontrino poteva prendere anche 2 minuti: il ragionamento consumava lo spazio della risposta */
  think?: boolean
}

export interface ChatReply {
  content: string
  toolCalls: ToolCall[]
  /** il modello che ha risposto davvero */
  model: string
  /** il modello scelto non esiste più: conviene ricordare quello nuovo */
  modelGone: boolean
  /** risposta tagliata perché troppo lunga */
  truncated: boolean
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(new DOMException('Annullato', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, ms)
    if (signal?.aborted) abort()
    else signal?.addEventListener('abort', abort, { once: true })
  })
}

const requestTimeout = 45_000
/** oltre questa attesa non ha senso far aspettare: meglio un altro modello */
const maxWait = 45
/** un'attesa così breve conviene farla anche se c'è un altro modello libero */
const shortWait = 3

// Modelli «a riposo»: uno che ha appena finito il limite (al minuto o del giorno), che non esiste più o che non risponde
// si salta per un po', invece di riprovarlo a ogni richiesta (una domanda ne fa anche 3 o 4). Si ricorda anche
// chiudendo l'app, perché il limite del giorno dura ore.
const restKey = 'ai-modelli-a-riposo'
let resting: Record<string, number> | null = null

function restMap() {
  if (!resting) {
    try {
      resting = JSON.parse(readSetting(restKey) ?? '{}') as Record<string, number>
    } catch {
      resting = {}
    }
  }
  return resting
}

const restId = (ai: AiSettings, model: string) => `${ai.provider}:${model}`

/** quanto lasciare a riposo un modello dopo un errore (in secondi); 0 = non serve */
function restFor(e: AiError) {
  switch (e.kind) {
    case 'limite':
      return Math.max(20, e.wait ?? 60)
    case 'limite-giorno':
      return e.wait ?? 6 * 3600
    case 'modello':
      return 24 * 3600
    case 'tempo':
      return 10 * 60
    case 'servizio':
    case 'vuota':
    case 'strumento':
    case 'altro':
      return 2 * 60
    default:
      return 0
  }
}

function rest(ai: AiSettings, model: string, seconds: number) {
  const map = restMap()
  const now = Date.now()
  for (const [k, until] of Object.entries(map)) if (until <= now) delete map[k]
  map[restId(ai, model)] = now + seconds * 1000
  writeSetting(restKey, JSON.stringify(map))
}

const isResting = (ai: AiSettings, model: string) => (restMap()[restId(ai, model)] ?? 0) > Date.now()

/** per le prove: dimentica i modelli a riposo */
export function forgetResting() {
  resting = {}
  writeSetting(restKey, '{}')
}

/** una sola chiamata, con un tempo massimo: un servizio che non risponde non deve bloccare la chat */
async function post(url: string, apiKey: string, body: unknown, signal?: AbortSignal) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException('Tempo scaduto', 'TimeoutError')), requestTimeout)
  const onAbort = () => controller.abort(new DOMException('Annullato', 'AbortError'))
  if (signal?.aborted) onAbort()
  else signal?.addEventListener('abort', onAbort, { once: true })
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch {
    if (signal?.aborted) throw new DOMException('Annullato', 'AbortError')
    if (controller.signal.aborted) throw new AiError('L’AI ci sta mettendo troppo a rispondere.', undefined, 'tempo')
    throw new AiError('Non riesco a raggiungere l’AI: controlla la connessione a internet.', undefined, 'rete')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

/** le impostazioni giuste per ogni modello: senza, Groq taglia le risposte o rifiuta gli strumenti */
function tuning(ai: AiSettings, model: string, opts: ChatOptions, maxTokens: number): Record<string, unknown> {
  const hasTools = !!opts.tools?.length
  const quick = opts.think === false
  if (ai.provider === 'groq') {
    // gpt-oss: niente reasoning_format; Qwen 3.8 sa spegnere del tutto il ragionamento ("none"), gli altri al minimo "low"
    const reasoning = /gpt-oss/.test(model)
      ? { reasoning_effort: 'low', include_reasoning: false }
      : { reasoning_format: 'hidden', ...(quick ? { reasoning_effort: /qwen3\.8/.test(model) ? 'none' : 'low' } : {}) }
    return {
      // senza questo il ragionamento del modello e la risposta si dividono solo 1.024 token e la risposta può restare vuota
      max_completion_tokens: maxTokens,
      temperature: quick ? 0 : hasTools ? 0.2 : 0.4,
      // i modelli gpt-oss non sanno chiamare più strumenti insieme: se ci provano, Groq dà errore
      ...(hasTools ? { parallel_tool_calls: false } : {}),
      ...reasoning,
    }
  }
  // i modelli Gemini recenti ignorano "temperature" e in futuro la rifiuteranno: qui non si manda.
  // Da Gemini 3 il ragionamento non si spegne: "minimal" è il minimo (su Gemini 4 vale come "low")
  return { max_tokens: maxTokens, reasoning_effort: quick ? 'minimal' : 'low' }
}

/** prova un solo modello, gestendo tutto quello che si può risolvere restando su quel modello */
async function tryModel(ai: AiSettings, model: string, messages: ApiMessage[], opts: ChatOptions, canSwitch = false): Promise<Omit<ChatReply, 'modelGone'>> {
  const p = providers[ai.provider]
  let json = !!opts.json
  let extras = true
  let maxTokens = opts.maxTokens ?? p.maxOutput
  const retried = new Set<string>()

  for (let attempt = 0; attempt < 7; attempt++) {
    const body = {
      model,
      messages,
      ...(opts.tools?.length ? { tools: opts.tools, tool_choice: opts.toolChoice ?? 'auto' } : {}),
      ...(json ? { response_format: { type: 'json_object' } } : {}),
      ...(extras ? tuning(ai, model, opts, maxTokens) : {}),
    }
    let res: Response
    try {
      res = await post(`${p.baseUrl}/chat/completions`, ai.apiKey, body, opts.signal)
    } catch (e) {
      if (!(e instanceof AiError) || e.kind === 'tempo' || retried.has('rete')) throw e
      retried.add('rete')
      await sleep(1000, opts.signal)
      continue
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      const err = classifyError(res.status, text)

      if (err.kind === 'limite') {
        // limite al minuto: se c'è un altro modello libero conviene passare a quello (ognuno ha il suo limite) invece di
        // far aspettare; si aspetta qui solo un attimo, o quando non c'è alternativa
        const wait = err.wait ?? 15
        if (canSwitch && wait > shortWait) throw err
        if (wait <= maxWait && !retried.has('limite')) {
          retried.add('limite')
          opts.onStatus?.(`Limite gratuito al minuto: riprendo tra ${humanWait(wait + 1)}…`)
          await sleep((wait + 0.3) * 1000, opts.signal)
          continue
        }
        throw err
      }
      if (err.kind === 'servizio' && !retried.has('servizio')) {
        retried.add('servizio')
        await sleep(1500, opts.signal)
        continue
      }
      if (err.kind === 'strumento' && !retried.has('strumento')) {
        // Groq: errore spesso passeggero, un secondo tentativo di solito basta
        retried.add('strumento')
        continue
      }
      if (res.status === 400 && json && /json/i.test(text)) {
        // il modello non è riuscito a scrivere JSON "perfetto": si chiede testo e lo si legge con pazienza
        json = false
        continue
      }
      if (res.status === 400 && extras && err.kind === 'altro') {
        // un'impostazione che questo modello non accetta: si riprova con la richiesta più semplice possibile
        extras = false
        continue
      }
      throw err
    }

    const data = (await res.json()) as {
      choices?: { finish_reason?: string; message?: { content?: string | null; tool_calls?: ToolCall[] } }[]
    }
    const choice = data.choices?.[0]
    const content = cleanReply(choice?.message?.content ?? '')
    const toolCalls = choice?.message?.tool_calls ?? []
    const cut = choice?.finish_reason === 'length'

    if (!content && !toolCalls.length) {
      // risposta vuota: il modello ha finito lo spazio ragionando. Si riprova con più spazio
      if (!retried.has('vuota')) {
        retried.add('vuota')
        maxTokens = Math.min(maxTokens * 2, 4096)
        continue
      }
      throw new AiError('L’AI non ha dato una risposta. Riprova.', undefined, 'vuota')
    }
    if (cut && !toolCalls.length && !retried.has('tagliata')) {
      retried.add('tagliata')
      maxTokens = Math.min(maxTokens * 2, 4096)
      continue
    }
    return { content, toolCalls, model, truncated: cut && !toolCalls.length }
  }
  throw new AiError('L’AI non ha dato una risposta. Riprova.', undefined, 'vuota')
}

/** questi errori si possono superare cambiando modello; gli altri (chiave, rete...) no */
const nextModelHelps = new Set<AiErrorKind>(['limite', 'limite-giorno', 'modello', 'servizio', 'strumento', 'vuota', 'tempo', 'altro'])

/** i modelli da provare in ordine; con una foto solo quelli che la sanno guardare */
export function modelChain(ai: AiSettings, withImage = false) {
  const p = providers[ai.provider]
  if (withImage && p.visionModels?.length) return p.visionModels.includes(ai.model) ? [ai.model, ...p.visionModels.filter((m) => m !== ai.model)] : [...p.visionModels]
  return [...new Set([ai.model || p.defaultModel, p.defaultModel, ...p.fallbackModels])]
}

const hasImage = (messages: ApiMessage[]) => messages.some((m) => m.role === 'user' && Array.isArray(m.content) && m.content.some((c) => c.type === 'image_url'))

export async function chatCompletion(ai: AiSettings, messages: ApiMessage[], opts: ChatOptions = {}): Promise<ChatReply> {
  const image = hasImage(messages)
  const full = modelChain(ai, image)
  // prima i modelli liberi; se sono tutti a riposo si prova lo stesso, nell'ordine di sempre
  const free = full.filter((m) => !isResting(ai, m))
  const chain = free.length ? free : full
  const chosen = ai.model || providers[ai.provider].defaultModel
  let first: AiError | null = null
  let modelGone = false
  for (const [i, model] of chain.entries()) {
    try {
      return { ...(await tryModel(ai, model, messages, opts, i < chain.length - 1)), modelGone }
    } catch (e) {
      if (!(e instanceof AiError)) throw e
      // il primo errore è quello più utile da raccontare, a meno che fosse solo un modello sparito
      if (!first || first.kind === 'modello') first = e
      // con una foto il primo modello non è quello scelto dall'utente: non va ricordato al suo posto
      if (e.kind === 'modello' && model === chosen) modelGone = true
      if (!nextModelHelps.has(e.kind)) throw e
      const seconds = restFor(e)
      if (seconds) rest(ai, model, seconds)
    }
  }
  throw first ?? new AiError('L’AI non ha dato una risposta. Riprova.')
}

/** prova la chiave e restituisce i modelli disponibili */
export async function listModels(provider: AiProviderId, apiKey: string) {
  const p = providers[provider]
  let res: Response
  try {
    res = await fetch(`${p.baseUrl}/models`, { headers: { Authorization: `Bearer ${apiKey}` } })
  } catch {
    throw new AiError('Non riesco a raggiungere il servizio: controlla la connessione.', undefined, 'rete')
  }
  if (!res.ok) throw classifyError(res.status, await res.text().catch(() => ''))
  const data = (await res.json()) as { data?: { id: string }[] }
  return (data.data ?? [])
    .map((m) => m.id.replace(/^models\//, ''))
    .filter(p.modelFilter)
    .sort()
}

export interface ConnectionTest {
  /** risponde a una domanda semplice */
  answers: boolean
  /** sa usare gli strumenti (cioè i calcoli dell'app) */
  tools: boolean
  model: string
  seconds: number
  problem?: string
}

/** una prova vera, non solo "la chiave esiste": una domanda semplice e una che richiede uno strumento */
export async function testConnection(ai: AiSettings, onStatus?: (text: string) => void): Promise<ConnectionTest> {
  const started = Date.now()
  const out: ConnectionTest = { answers: false, tools: false, model: ai.model, seconds: 0 }
  try {
    const hello = await chatCompletion(ai, [{ role: 'user', content: 'Rispondi solo con la parola: pronto' }], { maxTokens: 400, onStatus })
    out.answers = !!hello.content
    out.model = hello.model
    const tool: ToolDef = {
      type: 'function',
      function: { name: 'somma', description: 'Somma due numeri', parameters: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } }, required: ['a', 'b'] } },
    }
    const reply = await chatCompletion(ai, [{ role: 'user', content: 'Quanto fa 17 più 25? Usa lo strumento somma.' }], { tools: [tool], maxTokens: 400, onStatus })
    out.tools = reply.toolCalls.some((c) => c.function.name === 'somma')
    if (!out.tools) out.problem = 'L’AI risponde ma non usa gli strumenti: i consigli useranno soprattutto i calcoli già pronti dell’app.'
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    out.problem = (e as Error).message
  }
  out.seconds = Math.round((Date.now() - started) / 100) / 10
  return out
}

/** estrae un oggetto JSON anche se l'AI lo avvolge in testo o ```json``` */
export function parseJsonLoose<T>(text: string): T | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1)) as T
  } catch {
    return null
  }
}

/** riduce una foto (es. scontrino) per mandarla all'AI senza sprecare dati */
export async function shrinkImage(file: File, maxSide = 1280): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.8)
}

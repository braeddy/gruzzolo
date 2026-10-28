import type { AiProviderId, AiSettings } from './db'

// Collegamento all'AI senza server: il telefono chiama direttamente il servizio con la chiave
// gratuita della persona. Gemini e Groq parlano lo stesso "formato OpenAI", quindi il codice è uno solo.

export interface Provider {
  id: AiProviderId
  label: string
  baseUrl: string
  defaultModel: string
  /** può leggere le foto (scontrini) */
  vision: boolean
  keyUrl: string
  /** come si chiamano i modelli da proporre nell'elenco */
  modelFilter: (id: string) => boolean
  privacy: string
}

export const providers: Record<AiProviderId, Provider> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-flash-latest',
    vision: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    modelFilter: (id) => /gemini/.test(id) && /flash/.test(id) && !/(image|tts|audio|live|embedding|thinking-exp)/.test(id),
    privacy: 'Con il piano gratuito Google può usare le conversazioni per migliorare i suoi servizi. Legge anche le foto degli scontrini.',
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    vision: false,
    keyUrl: 'https://console.groq.com/keys',
    modelFilter: (id) => !/(whisper|tts|guard|embed|prompt)/.test(id),
    privacy: 'Groq dichiara di non usare i tuoi dati per addestrare i modelli. Non legge le foto degli scontrini.',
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

export class AiError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

function friendlyError(status: number, body: string) {
  if (status === 401 || /API key not valid|valid API key|API_KEY_INVALID|invalid_api_key/i.test(body))
    return 'La chiave dell’AI non è valida. Controllala in Impostazioni → Collegamento AI.'
  if (status === 403 && /location is not supported|not available in your (country|region)|unsupported_country|region/i.test(body))
    return 'Il servizio dell’AI non è disponibile dal paese da cui ti colleghi (hai una VPN accesa?). Spegnila o prova con l’altro servizio (Groq o Gemini).'
  if (status === 403)
    return 'Il servizio ha bloccato l’accesso con questa chiave (per esempio età dell’account da verificare o account di scuola/lavoro). Prova con l’altro servizio (Groq o Gemini) o con un altro account.'
  if (status === 429) return 'Hai raggiunto il limite gratuito dell’AI per ora. Riprova tra qualche minuto (o domani).'
  if (status === 404) return 'Il modello scelto non esiste più. Scegline un altro nelle impostazioni dell’AI.'
  if (status >= 500) return 'Il servizio dell’AI ha un problema in questo momento. Riprova tra poco.'
  return `L’AI ha risposto con un errore (${status}).`
}

export async function chatCompletion(
  ai: AiSettings,
  messages: ApiMessage[],
  opts: { tools?: ToolDef[]; json?: boolean; signal?: AbortSignal } = {},
) {
  const p = providers[ai.provider]
  const body = JSON.stringify({
    model: ai.model || p.defaultModel,
    messages,
    ...(opts.tools?.length ? { tools: opts.tools, tool_choice: 'auto' } : {}),
    ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
    // i modelli Gemini recenti (3.6+ e 4) ignorano "temperature" e in futuro la rifiuteranno: va solo a Groq
    ...(ai.provider === 'groq' ? { temperature: 0.4 } : {}),
  })
  // i servizi gratuiti ogni tanto cadono o sono occupati: si riprova una volta sola, dopo un attimo
  let res: Response | null = null
  let lastError: AiError | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((ok) => setTimeout(ok, 1500))
    try {
      res = await fetch(`${p.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.apiKey}` },
        body,
        signal: opts.signal,
      })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      res = null
      lastError = new AiError('Non riesco a raggiungere l’AI: controlla la connessione a internet.')
      continue
    }
    if (res.ok) break
    const text = await res.text().catch(() => '')
    lastError = new AiError(friendlyError(res.status, text), res.status)
    // ritentare ha senso solo se il problema è passeggero
    if (res.status < 500 && res.status !== 408) throw lastError
    res = null
  }
  if (!res) throw lastError ?? new AiError('L’AI non ha risposto. Riprova.')
  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[]
  }
  const message = data.choices?.[0]?.message
  if (!message) throw new AiError('L’AI non ha dato una risposta. Riprova.')
  return { content: message.content ?? '', toolCalls: message.tool_calls ?? [] }
}

/** prova la chiave e restituisce i modelli disponibili */
export async function listModels(provider: AiProviderId, apiKey: string) {
  const p = providers[provider]
  let res: Response
  try {
    res = await fetch(`${p.baseUrl}/models`, { headers: { Authorization: `Bearer ${apiKey}` } })
  } catch {
    throw new AiError('Non riesco a raggiungere il servizio: controlla la connessione.')
  }
  if (!res.ok) throw new AiError(friendlyError(res.status, await res.text().catch(() => '')), res.status)
  const data = (await res.json()) as { data?: { id: string }[] }
  return (data.data ?? [])
    .map((m) => m.id.replace(/^models\//, ''))
    .filter(p.modelFilter)
    .sort()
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

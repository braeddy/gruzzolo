import { afterEach, describe, expect, it, vi } from 'vitest'
import { chatCompletion, classifyError, cleanReply, forgetResting, modelChain, providers, waitFromBody, type ApiMessage } from '../ai'
import { buildSystem } from '../aiContext'
import { estimateTokens, knownAmounts, moneyMentions, toCents, unknownFigures } from '../aiVerify'
import type { AiSettings } from '../db'
import { catId, data, monthly, tx } from './dati'
import { monthOf, shiftMonth, today } from '../dates'

// Prove sul collegamento con l'AI, senza una chiave vera: un servizio finto si comporta come Groq e Gemini quando
// vanno bene e quando vanno male. Quanto ragiona bene il modello vero non lo dice nessuna prova automatica.

const groq: AiSettings = { provider: 'groq', apiKey: 'prova', model: 'openai/gpt-oss-120b' }
const gemini: AiSettings = { provider: 'gemini', apiKey: 'prova', model: 'gemini-flash-latest' }

interface Call {
  body: { model: string; messages: ApiMessage[]; response_format?: unknown; max_completion_tokens?: number }
  tokens: number
}

const text = (content: string, finish = 'stop') => ({ status: 200, json: { choices: [{ finish_reason: finish, message: { content } }] } })
const fail = (status: number, message: string) => ({ status, json: { error: { message } } })

type Answer = ReturnType<typeof text> | ReturnType<typeof fail> | 'rete'

/** il servizio finto: risponde con la lista data (l'ultima risposta si ripete) o con una funzione */
function fakeService(answers: Answer[] | ((call: Call, i: number) => Answer)) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const raw = String(init.body)
    const call: Call = { body: JSON.parse(raw), tokens: estimateTokens(raw) }
    calls.push(call)
    const i = calls.length - 1
    const a = typeof answers === 'function' ? answers(call, i) : answers[Math.min(i, answers.length - 1)]
    if (a === 'rete') throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify(a.json), { status: a.status })
  })
  return calls
}


afterEach(() => {
  vi.unstubAllGlobals()
  forgetResting()
})

describe('capire gli errori del servizio', () => {
  it('legge quanto aspettare dal testo dell’errore', () => {
    expect(waitFromBody('Please try again in 12.5s. Need more tokens?')).toBe(12.5)
    expect(waitFromBody('Please try again in 1m2.5s.')).toBe(62.5)
    expect(waitFromBody('Please retry in 23s')).toBe(23)
    expect(waitFromBody('{"retryDelay":"7s"}')).toBe(7)
    expect(waitFromBody('niente')).toBeUndefined()
  })

  it('distingue limite al minuto, limite del giorno e domanda troppo lunga', () => {
    expect(classifyError(429, 'on tokens per minute (TPM). Please try again in 5s').kind).toBe('limite')
    expect(classifyError(429, 'on tokens per day (TPD). Please try again in 2h').kind).toBe('limite-giorno')
    expect(classifyError(413, 'Request too large').kind).toBe('troppo-grande')
    expect(classifyError(429, 'Request too large for model on tokens per minute (TPM): Limit 8000, Requested 8102').kind).toBe('troppo-grande')
    expect(classifyError(401, '').kind).toBe('chiave')
  })

  it('toglie il ragionamento lasciato nel testo', () => {
    expect(cleanReply('<think>hmm 999 €</think>Risposta')).toBe('Risposta')
    expect(cleanReply('Risposta<|end|>')).toBe('Risposta')
  })
})

describe('collegamento che regge', () => {
  it('su Groq chiede abbastanza spazio per ragionamento e risposta', async () => {
    const calls = fakeService([text('ok')])
    await chatCompletion(groq, [{ role: 'user', content: 'ciao' }], {})
    expect(calls[0].body.max_completion_tokens).toBe(providers.groq.maxOutput)
  })

  it('al limite del minuto aspetta e riprova da solo, avvisando', async () => {
    const calls = fakeService([fail(429, 'tokens per minute. Please try again in 0.01s'), text('fatto')])
    const status: string[] = []
    const reply = await chatCompletion(groq, [{ role: 'user', content: 'ciao' }], { onStatus: (s) => status.push(s) })
    expect(reply.content).toBe('fatto')
    expect(calls).toHaveLength(2)
    expect(status[0]).toMatch(/riprendo/)
  })

  it('finiti i messaggi del giorno passa a un altro modello, e dopo non riprova quello finito', async () => {
    const calls = fakeService((c) => (c.body.model === 'openai/gpt-oss-120b' ? fail(429, 'on tokens per day (TPD). Please try again in 2h') : text('altro modello')))
    const status: string[] = []
    const reply = await chatCompletion(groq, [{ role: 'user', content: 'ciao' }], { onStatus: (s) => status.push(s) })
    expect(reply.content).toBe('altro modello')
    expect(reply.model).toBe(providers.groq.fallbackModels[0])
    expect(calls).toHaveLength(2)
    // niente «provo con un altro modello»: chi aspetta non deve vedere il cambio
    expect(status).toEqual([])
    // la richiesta dopo (anche nella stessa domanda) va dritta al modello libero
    await chatCompletion(groq, [{ role: 'user', content: 'ancora' }])
    expect(calls).toHaveLength(3)
    expect(calls[2].body.model).toBe(providers.groq.fallbackModels[0])
  })

  it('al limite del minuto con un altro modello libero non fa aspettare', async () => {
    const calls = fakeService((c) => (c.body.model === 'openai/gpt-oss-120b' ? fail(429, 'tokens per minute (TPM). Please try again in 40s') : text('subito')))
    const status: string[] = []
    const started = Date.now()
    const reply = await chatCompletion(groq, [{ role: 'user', content: 'ciao' }], { onStatus: (s) => status.push(s) })
    expect(reply.content).toBe('subito')
    expect(Date.now() - started).toBeLessThan(2000)
    expect(status).toEqual([])
    expect(calls.map((c) => c.body.model)).toEqual(['openai/gpt-oss-120b', providers.groq.fallbackModels[0]])
  })

  it('se tutti i modelli sono a riposo li riprova lo stesso', async () => {
    fakeService([fail(429, 'on tokens per day (TPD). Please try again in 2h')])
    await expect(chatCompletion(groq, [{ role: 'user', content: 'ciao' }])).rejects.toMatchObject({ kind: 'limite-giorno' })
    const calls = fakeService([text('di nuovo')])
    expect((await chatCompletion(groq, [{ role: 'user', content: 'ciao' }])).content).toBe('di nuovo')
    expect(calls[0].body.model).toBe('openai/gpt-oss-120b')
  })

  it('se il modello scelto non esiste più lo sostituisce e lo segnala', async () => {
    fakeService((c) => (c.body.model === 'vecchio' ? fail(404, 'model not found') : text('ok')))
    const reply = await chatCompletion({ ...groq, model: 'vecchio' }, [{ role: 'user', content: 'ciao' }])
    expect(reply.model).toBe('openai/gpt-oss-120b')
    expect(reply.modelGone).toBe(true)
  })

  it('una risposta vuota si riprova con più spazio', async () => {
    const calls = fakeService([text('', 'length'), text('ora sì')])
    const reply = await chatCompletion(groq, [{ role: 'user', content: 'ciao' }])
    expect(reply.content).toBe('ora sì')
    expect(calls[1].body.max_completion_tokens).toBeGreaterThan(calls[0].body.max_completion_tokens!)
  })

  it('una risposta tagliata si riprova, e se resta tagliata lo dice', async () => {
    fakeService([text('metà frase', 'length')])
    const reply = await chatCompletion(groq, [{ role: 'user', content: 'ciao' }])
    expect(reply.truncated).toBe(true)
  })

  it('un JSON non valido si richiede come testo', async () => {
    const calls = fakeService([fail(400, 'json_validate_failed'), text('{"a":1}')])
    const reply = await chatCompletion(groq, [{ role: 'user', content: 'ciao' }], { json: true })
    expect(reply.content).toBe('{"a":1}')
    expect(calls[0].body.response_format).toBeTruthy()
    expect(calls[1].body.response_format).toBeUndefined()
  })

  it('un’impostazione rifiutata si toglie e si riprova', async () => {
    const calls = fakeService([fail(400, 'Unknown parameter reasoning_effort'), text('ok')])
    expect((await chatCompletion(gemini, [{ role: 'user', content: 'ciao' }])).content).toBe('ok')
    expect((calls[1].body as unknown as { reasoning_effort?: string }).reasoning_effort).toBeUndefined()
  })

  it('la chiave sbagliata non si riprova su altri modelli', async () => {
    const calls = fakeService([fail(401, 'invalid_api_key')])
    await expect(chatCompletion(groq, [{ role: 'user', content: 'ciao' }])).rejects.toMatchObject({ kind: 'chiave' })
    expect(calls).toHaveLength(1)
  })

  it('una caduta di rete si riprova una volta', async () => {
    const calls = fakeService(['rete', text('tornato')])
    expect((await chatCompletion(groq, [{ role: 'user', content: 'ciao' }])).content).toBe('tornato')
    expect(calls).toHaveLength(2)
  })

  it('premendo Ferma si smette subito', async () => {
    fakeService([fail(429, 'tokens per minute. Please try again in 30s')])
    const stop = new AbortController()
    const pending = chatCompletion(groq, [{ role: 'user', content: 'ciao' }], { signal: stop.signal })
    setTimeout(() => stop.abort(), 20)
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('con una foto su Groq risponde il modello che vede le immagini, senza cambiare quello scelto', async () => {
    expect(modelChain(groq, true)).toEqual(['qwen/qwen3.8-27b', 'meta-models/muse-spark-open'])
    // su Gemini tutti i modelli vedono le foto: la catena resta quella di sempre
    expect(modelChain(gemini, true)).toEqual(modelChain(gemini))
    const calls = fakeService([text('{"importo":12.5}')])
    const photo: ApiMessage = { role: 'user', content: [{ type: 'text', text: 'scontrino' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AA' } }] }
    const reply = await chatCompletion(groq, [photo], { json: true })
    expect(calls[0].body.model).toBe('qwen/qwen3.8-27b')
    expect(reply.modelGone).toBe(false)
    // senza foto si torna al modello scelto
    fakeService([text('ciao')])
    expect((await chatCompletion(groq, [{ role: 'user', content: 'ciao' }])).model).toBe('openai/gpt-oss-120b')
  })

  it('uno scontrino si legge senza ragionamento e, se il primo modello è al limite, senza aspettare', async () => {
    type Body = { reasoning_effort?: string; temperature?: number }
    const photo: ApiMessage = { role: 'user', content: [{ type: 'text', text: 'scontrino' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AA' } }] }
    const calls = fakeService((c) => (c.body.model === 'qwen/qwen3.8-27b' ? fail(429, 'tokens per minute (TPM). Please try again in 40s') : text('{"totale":12.5}')))
    const started = Date.now()
    const reply = await chatCompletion(groq, [photo], { json: true, think: false })
    expect(reply.model).toBe('meta-models/muse-spark-open')
    expect(Date.now() - started).toBeLessThan(2000)
    // Qwen 3.8 spegne del tutto il ragionamento, Muse lo tiene al minimo
    expect((calls[0].body as Body).reasoning_effort).toBe('none')
    expect((calls[1].body as Body).reasoning_effort).toBe('low')
    expect((calls[0].body as Body).temperature).toBe(0)
    // Gemini non lo spegne mai: il minimo
    const g = fakeService([text('{"totale":1}')])
    await chatCompletion(gemini, [photo], { json: true, think: false })
    expect((g[0].body as Body).reasoning_effort).toBe('minimal')
    // nella chat resta il ragionamento di sempre
    const chat = fakeService([text('ok')])
    await chatCompletion(groq, [{ role: 'user', content: 'ciao' }])
    expect((chat[0].body as Body).reasoning_effort).toBe('low')
  })

  it('la catena dei modelli non ha doppioni', () => {
    expect(new Set(modelChain(groq)).size).toBe(modelChain(groq).length)
    expect(modelChain(groq)[0]).toBe('openai/gpt-oss-120b')
  })
})

describe('quello che riceve l’AI', () => {
  // una persona con un po' di storia: entrate, affitto, spese varie, un nome e un lavoro da non mandare
  const month = monthOf(today())
  const d = data({
    transactions: [
      ...monthly(4, { amount: 210000, kind: 'entrata', categoryId: catId('Stipendio') }, '01'),
      ...monthly(4, { amount: 75000, categoryId: catId('Casa e affitto') }, '02'),
      tx({ amount: 6240, date: `${month}-04`, categoryId: catId('Spesa') }),
      tx({ amount: 1890, date: `${shiftMonth(month, -1)}-16`, categoryId: catId('Ristoranti') }),
    ],
  })
  d.settings = { ...d.settings, monthlyBudget: 160000, profile: { ...d.settings.profile, name: 'Sara Rossi', job: 'infermiera' } }

  it('sa del mese e sa di non conoscere il saldo vero', () => {
    const system = buildSystem(d)
    expect(system).toContain('QUESTO MESE')
    expect(system).toContain('RESTANO')
    expect(system).toContain('Non conosce il saldo vero')
    expect(system).not.toContain('PATRIMONIO')
  })

  it('nome e lavoro restano sul telefono', () => {
    const system = buildSystem(d)
    expect(system).not.toContain('Sara Rossi')
    expect(system).not.toContain('infermiera')
  })

  it('una richiesta Groq più la risposta massima ci sta due volte in un minuto (8.000 token)', () => {
    // 900 token: più della domanda più lunga che si manda (la proposta di budget con tutte le categorie)
    expect((estimateTokens(buildSystem(d)) + 900 + providers.groq.maxOutput) * 2).toBeLessThanOrEqual(8000)
  })
})

describe('controllo delle cifre', () => {
  it('legge gli importi nei formati italiani', () => {
    expect(toCents('1.200,50')).toBe(120050)
    expect(toCents('1200')).toBe(120000)
    expect(toCents('12,5')).toBe(1250)
    expect(toCents('1.2')).toBe(120)
    expect(moneyMentions('Sono 1.200 €, poi € 50 e 30 euro, e 15 mila euro').map((m) => m.cents)).toEqual([120000, 5000, 3000, 1500000])
  })

  it('accetta le cifre note, arrotondate o su un anno', () => {
    const sources = ['spese 1.557 €', '{"euro":180.5}']
    expect(unknownFigures('Circa 1.550 € e 180 €', sources)).toEqual([])
    expect(unknownFigures('In un anno 2.166 €', sources)).toEqual([])
    expect(unknownFigures('Sono 2.166 € tutti insieme', sources)).toEqual(['2.166 €'])
    expect(unknownFigures('Ben 9.000 €', sources)).toEqual(['9.000 €'])
  })

  it('non si ferma per pochi euro', () => {
    expect(unknownFigures('Un caffè da 2 €', ['niente'])).toEqual([])
    expect(knownAmounts(['0'])).toEqual([])
  })
})

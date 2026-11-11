import { afterEach, describe, expect, it, vi } from 'vitest'
import { chatCompletion, classifyError, cleanReply, forgetResting, modelChain, providers, waitFromBody, type ApiMessage } from '../ai'
import { routeQuestion, parsePurchase, buildSystem, parseAmount, geminiRules, handoffText } from '../aiContext'
import { pickTools, runTool } from '../aiTools'
import { estimateTokens, knownAmounts, moneyMentions, toCents, unknownFigures } from '../aiVerify'
import { runAgent } from '../assistant'
import { examGroups, examPerson, examQuestions } from '../aiExam'
import type { AiSettings, ChatMessage } from '../db'
import { today } from '../dates'

// Prove sul consulente, senza una chiave vera: un servizio finto si comporta come Groq e Gemini quando
// vanno bene e quando vanno male. Quanto è intelligente il modello vero lo dice l'esame nell'app.

const groq: AiSettings = { provider: 'groq', apiKey: 'prova', model: 'openai/gpt-oss-120b' }
const gemini: AiSettings = { provider: 'gemini', apiKey: 'prova', model: 'gemini-flash-latest' }

interface Call {
  body: { model: string; messages: ApiMessage[]; tools?: { function: { name: string } }[]; tool_choice?: string; response_format?: unknown; max_completion_tokens?: number; parallel_tool_calls?: boolean }
  tokens: number
}

const text = (content: string, finish = 'stop') => ({ status: 200, json: { choices: [{ finish_reason: finish, message: { content } }] } })
const tool = (name: string, args: Record<string, unknown>) => ({
  status: 200,
  json: { choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: [{ id: `c-${name}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] },
})
const fail = (status: number, message: string) => ({ status, json: { error: { message } } })

type Answer = ReturnType<typeof text> | ReturnType<typeof tool> | ReturnType<typeof fail> | 'rete'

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

const ask = (content: string): ChatMessage[] => [{ id: 'd', role: 'user', content, createdAt: '2026-01-01T00:00:00Z' }]
const systemOf = (c: Call) => String(c.body.messages[0].content)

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
    expect(classifyError(400, '{"error":{"code":"tool_use_failed"}}').kind).toBe('strumento')
    expect(classifyError(401, '').kind).toBe('chiave')
  })

  it('toglie il ragionamento lasciato nel testo', () => {
    expect(cleanReply('<think>hmm 999 €</think>Risposta')).toBe('Risposta')
    expect(cleanReply('Risposta<|end|>')).toBe('Risposta')
  })
})

describe('collegamento che regge', () => {
  it('su Groq chiede abbastanza spazio e una sola chiamata di strumento alla volta', async () => {
    const calls = fakeService([text('ok')])
    await chatCompletion(groq, [{ role: 'user', content: 'ciao' }], { tools: pickTools(['calcola']) })
    expect(calls[0].body.max_completion_tokens).toBe(providers.groq.maxOutput)
    expect(calls[0].body.parallel_tool_calls).toBe(false)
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

describe('capire la domanda', () => {
  const d = examPerson()

  it('legge prezzo, cosa e rate da una frase', () => {
    expect(parsePurchase('Posso permettermi un iPhone da 1.000 €?')).toMatchObject({ item: 'iPhone', price: 100000, months: 1, need: 'desiderio' })
    expect(parsePurchase('posso comprare una bici a 300 euro in 6 rate?')).toMatchObject({ item: 'bici', price: 30000, months: 6 })
    expect(parsePurchase('Quando posso comprare un’auto da 15 mila euro?')).toMatchObject({ item: 'auto', price: 1500000 })
    expect(parsePurchase('posso prendere un divano?')).toBeNull()
    expect(parseAmount('15k')).toBe(1500000)
  })

  it('il verdetto si calcola prima di chiamare l’AI', () => {
    const r = routeQuestion(d, 'Posso permettermi un iPhone da 1.300 €?')
    expect(r.decision?.price).toBe(130000)
    expect(r.facts[0].title).toContain('iPhone')
    expect(r.tools).not.toContain('valuta_spesa')
  })

  it('senza prezzo lascia lo strumento all’AI', () => {
    expect(routeQuestion(d, 'Posso permettermi una vacanza?').tools).toContain('valuta_spesa')
  })

  it('di investimenti non ha più né calcoli né strumenti', () => {
    const r = routeQuestion(d, 'Ho soldi fermi, investo in ETF?')
    expect(r.intents).toEqual(['generale'])
    expect(r.tools).not.toContain('quotazione')
    expect(r.tools).not.toContain('simula')
    expect(pickTools(['simula', 'quotazione'])).toHaveLength(0)
  })

  it('il nome di un amico basta per capire che si parla del gruppo', () => {
    expect(routeQuestion(d, 'Marco mi ha dato 20 euro', { groups: examGroups() }).intents).toContain('gruppi')
    expect(routeQuestion(d, 'Marco mi ha dato 20 euro').intents).not.toContain('gruppi')
  })

  it('una spesa di gruppo non si può registrare due volte', () => {
    const r = routeQuestion(d, 'Ho pagato 60 euro di pizza per il gruppo Casa, dividi tra tutti', { groups: examGroups() })
    expect(r.tools).toContain('aggiungi_spesa_gruppo')
    expect(r.tools).not.toContain('aggiungi_movimento')
  })

  it('senza gruppi non offre gli strumenti dei gruppi e lo dice', () => {
    const r = routeQuestion(d, 'Dividi la cena con il gruppo')
    expect(r.tools).not.toContain('aggiungi_spesa_gruppo')
    expect(r.facts[0].lines[0]).toContain('nessun gruppo')
  })

  it('un saluto non si porta dietro tutti i conti', () => {
    const r = routeQuestion(d, 'Ciao, chi sei?')
    expect(r.small).toBe(true)
    expect(r.tools).toHaveLength(0)
  })

  it('riconosce i tipi di domanda', () => {
    expect(routeQuestion(d, 'Quanto posso spendere al mese?').intents).toEqual(['budget'])
    expect(routeQuestion(d, 'Sto mettendo da parte abbastanza?').intents).toContain('risparmio')
    expect(routeQuestion(d, 'Dove posso risparmiare?').intents).toContain('risparmio')
    expect(routeQuestion(d, 'Mi conviene estinguere il prestito?').intents).toContain('debiti')
    expect(routeQuestion(d, 'Quanto mi resta questo mese?').intents).toContain('mese')
    expect(routeQuestion(d, 'Quanto posso ancora spendere?').intents).toContain('mese')
    expect(routeQuestion(d, 'Arrivo a fine mese?').intents).toContain('mese')
    expect(routeQuestion(d, 'Chi mi deve dei soldi?').intents).toContain('gruppi')
    expect(routeQuestion(d, 'Ho speso 30 euro di benzina').intents).toContain('registra')
    expect(routeQuestion(d, 'Se taglio i ristoranti cosa cambia?').intents).toContain('scenario')
    expect(routeQuestion(d, 'Come sto andando?').intents).toContain('stato')
    expect(routeQuestion(d, 'Chi ha inventato le banconote?').intents).toContain('generale')
  })
})

describe('peso delle richieste (Groq gratis: 8.000 token al minuto)', () => {
  const d = examPerson()
  // anche con tante memorie e una conversazione lunga
  d.memories = Array.from({ length: 60 }, (_, i) => ({ id: `m${i}`, text: `Ricordo numero ${i}: una frase di lunghezza normale su un progetto dell’utente`, source: 'ai' as const, createdAt: '2026-10-01T00:00:00Z' }))
  const long: ChatMessage[] = Array.from({ length: 30 }, (_, i) => ({ id: `x${i}`, role: i % 2 ? 'assistant' : 'user', content: 'Una frase di conversazione abbastanza lunga da pesare qualcosa, ripetuta. '.repeat(6), createdAt: `2026-10-01T00:00:${String(i).padStart(2, '0')}Z` }))

  it.each(['Posso permettermi un iPhone da 1.300 €?', 'Quanto posso spendere al mese?', 'Dove posso risparmiare?', 'Mi conviene chiudere il prestito?', 'Investo in ETF?', 'Come sto andando?', 'Chi ha inventato le banconote?'])(
    'una richiesta resta sotto il limite: %s',
    async (q) => {
      const calls = fakeService([text('Ok.')])
      await runAgent(groq, d, [...long, { id: 'y', role: 'user', content: q, createdAt: '2026-10-02T00:00:00Z' }], { dryRun: true })
      // la richiesta più la risposta massima devono starci almeno due volte in un minuto
      expect((calls[0].tokens + providers.groq.maxOutput) * 2).toBeLessThanOrEqual(8000)
    },
  )

  it('la domanda con un acquisto usa una sola richiesta', async () => {
    const calls = fakeService([text('No, per ora no.')])
    const r = await runAgent(groq, d, ask('Posso permettermi un iPhone da 1.300 €?'), { dryRun: true })
    expect(calls).toHaveLength(1)
    expect(r.cards[0]).toMatchObject({ type: 'verdetto' })
  })

  it('le memorie mandate sono quelle che c’entrano', () => {
    const person = examPerson()
    person.memories = [
      { id: 'a', text: 'Vuole comprare una moto rossa', source: 'ai', createdAt: '2026-01-01T00:00:00Z' },
      ...Array.from({ length: 30 }, (_, i) => ({ id: `b${i}`, text: `Altra cosa ${i}`, source: 'ai' as const, createdAt: '2026-02-01T00:00:00Z' })),
    ]
    expect(buildSystem(person, { question: 'la moto è una buona idea?', budget: 4000 })).toContain('moto rossa')
  })
})

describe('il consulente al lavoro', () => {
  const d = examPerson()

  it('«Chiedi a Gemini»: numeri, calcoli e domanda, ma niente nome, lavoro o codici', () => {
    const person = examPerson()
    person.settings = { ...person.settings, profile: { ...person.settings.profile, name: 'Sara Rossi', job: 'infermiera' } }
    const withGem = handoffText(person, 'Posso permettermi un iPhone da 1.300 €?', { groups: examGroups(), withRules: false })
    expect(withGem).toContain('=== I MIEI NUMERI')
    expect(withGem).toContain('QUESTO MESE')
    expect(withGem).toContain("CALCOLO DELL'APP")
    expect(withGem.trim().endsWith('Posso permettermi un iPhone da 1.300 €?')).toBe(true)
    expect(withGem).not.toContain('Sara Rossi')
    expect(withGem).not.toContain('infermiera')
    // con il Gem le istruzioni stanno già lì; senza, arrivano in cima
    expect(withGem).not.toContain(geminiRules)
    expect(handoffText(person, 'Come va?', { withRules: true }).startsWith(geminiRules)).toBe(true)
    // in Gemini non ci sono gli strumenti dell'app: le istruzioni non li nominano
    expect(geminiRules).not.toMatch(/aggiungi_movimento|salva_memoria|"calcola"/)
  })

  it('sa del mese e sa di non conoscere il saldo vero', async () => {
    const calls = fakeService([text('Ok.')])
    await runAgent(groq, d, ask('Come va questo mese?'), { dryRun: true })
    const system = systemOf(calls[0])
    expect(system).toContain('QUESTO MESE')
    expect(system).toContain('RESTANO')
    expect(system).toContain('Non conosce il saldo vero')
    expect(system).not.toContain('PATRIMONIO')
  })

  it('i conti del gruppo arrivano all’AI, senza il nome di chi scrive', async () => {
    const calls = fakeService([text('Marco ti deve 25 €.')])
    const r = await runAgent(groq, d, ask('Quanto mi deve Marco nel gruppo Casa?'), { dryRun: true, groups: examGroups() })
    expect(systemOf(calls[0])).toContain('Marco deve 25 € a l')
    expect(systemOf(calls[0])).not.toContain('Sara')
    expect(r.unverified).toHaveLength(0)
  })

  it('il blocco di calcoli arriva all’AI', async () => {
    const calls = fakeService([text('Risposta.')])
    await runAgent(groq, d, ask('Dove posso risparmiare?'), { dryRun: true })
    expect(systemOf(calls[0])).toContain("CALCOLO DELL'APP")
    expect(systemOf(calls[0])).toContain('Ristoranti')
    expect(systemOf(calls[0])).toContain('PROSSIMA MOSSA')
  })

  it('usa uno strumento e poi risponde', async () => {
    const calls = fakeService([tool('calcola', { espressione: '180*12' }), text('In un anno sono **2.160 €**.')])
    const r = await runAgent(groq, d, ask('Quanto fanno in un anno 180 € di ristoranti?'), { dryRun: true })
    expect(r.toolsUsed).toEqual(['calcola'])
    expect(r.content).toContain('2.160')
    expect(r.unverified).toHaveLength(0)
    expect(JSON.stringify(calls[1].body.messages)).toContain('2160')
  })

  it('oltre i giri concessi pretende la risposta', async () => {
    const calls = fakeService((c) => (c.body.tool_choice === 'none' ? text('Finito con 180 €.') : tool('calcola', { espressione: '1+1' })))
    const r = await runAgent(groq, d, ask('Quanto spendo?'), { dryRun: true })
    expect(r.content).toContain('Finito')
    expect(calls.length).toBe(providers.groq.toolRounds + 1)
  })

  it('una cifra inventata fa riscrivere la risposta', async () => {
    const calls = fakeService([text('Ti restano 7.777 € al mese.'), text('Ti restano 100 € al mese.')])
    const r = await runAgent(groq, d, ask('Quanto mi avanza?'), { dryRun: true })
    expect(calls).toHaveLength(2)
    expect(JSON.stringify(calls[1].body.messages)).toContain('7.777')
    expect(r.content).toContain('100 €')
    expect(r.unverified).toHaveLength(0)
  })

  it('se la cifra inventata resta, lo dice apertamente', async () => {
    fakeService([text('Ti restano 7.777 € al mese.')])
    const r = await runAgent(groq, d, ask('Quanto mi avanza?'), { dryRun: true })
    expect(r.content).toContain('Da ricontrollare')
    expect(r.unverified).toEqual(['7.777 €'])
  })

  it('una cifra detta dall’utente non è inventata', async () => {
    fakeService([text('Con 4.321 € ci stai.')])
    expect((await runAgent(groq, d, ask('Se avessi 4.321 €?'), { dryRun: true })).unverified).toHaveLength(0)
  })

  it('senza AI risponde lo stesso con i calcoli, e lo dice', async () => {
    fakeService([fail(429, 'tokens per day (TPD). Please try again in 3h')])
    const r = await runAgent(groq, d, ask('Posso permettermi un iPhone da 1.300 €?'), { dryRun: true })
    expect(r.offline).toBe(true)
    expect(r.content).toContain('Verdetto')
    expect(r.content).toContain('iPhone')
    expect(r.cards[0]).toMatchObject({ type: 'verdetto' })
  })

  it('senza AI e senza calcoli pronti, l’errore arriva a chi chiede', async () => {
    fakeService([fail(401, 'invalid_api_key')])
    await expect(runAgent(groq, d, ask('Chi ha inventato le banconote?'), { dryRun: true })).rejects.toMatchObject({ kind: 'chiave' })
  })

  it('una richiesta troppo lunga si ristringe e riprova', async () => {
    const calls = fakeService((_c, i) => (i === 0 ? fail(413, 'Request too large') : text('Ristretta.')))
    const r = await runAgent(groq, d, ask('Come sto andando?'), { dryRun: true })
    expect(r.content).toBe('Ristretta.')
    expect(calls[1].tokens).toBeLessThan(calls[0].tokens)
  })

  it('se nessun modello riesce con gli strumenti, risponde senza', async () => {
    const calls = fakeService((c) => (c.body.tools?.length ? fail(400, '{"error":{"code":"tool_use_failed","failed_generation":"x"}}') : text('Senza strumenti.')))
    const r = await runAgent(groq, d, ask('Chi ha inventato le banconote?'), { dryRun: true })
    expect(r.content).toBe('Senza strumenti.')
    expect(calls.at(-1)?.body.tools).toBeUndefined()
  })

  it('le risposte precedenti tengono i calcoli per la domanda dopo', async () => {
    const calls = fakeService([text('Ok.')])
    const history: ChatMessage[] = [
      { id: '1', role: 'user', content: 'Quanto spendo?', createdAt: '2026-01-01T00:00:00Z' },
      { id: '2', role: 'assistant', content: 'Molto.', notes: 'calcola: 2160', createdAt: '2026-01-01T00:00:01Z' },
      { id: '3', role: 'user', content: 'E quindi?', createdAt: '2026-01-01T00:00:02Z' },
    ]
    await runAgent(groq, d, history, { dryRun: true })
    expect(JSON.stringify(calls[0].body.messages)).toContain('calcola: 2160')
  })

  it('messaggi di errore e risposte offline restano fuori dalla conversazione', async () => {
    const calls = fakeService([text('Ok.')])
    const history: ChatMessage[] = [
      { id: '1', role: 'user', content: 'Prima', createdAt: '2026-01-01T00:00:00Z' },
      { id: '2', role: 'assistant', content: 'ERRORE-X', error: true, createdAt: '2026-01-01T00:00:01Z' },
      { id: '3', role: 'user', content: 'Chi ha inventato le banconote?', createdAt: '2026-01-01T00:00:02Z' },
    ]
    await runAgent(groq, d, history, { dryRun: true })
    expect(JSON.stringify(calls[0].body.messages)).not.toContain('ERRORE-X')
  })
})

describe('protezioni sulle scritture', () => {
  const d = examPerson()
  const ctx = (question: string) => ({ d, question, dryRun: true, maxItems: 12 })

  it('registra la cifra detta dall’utente', async () => {
    const r = await runTool('aggiungi_movimento', { tipo: 'uscita', importo: 30, categoria: 'Auto e carburante', nota: 'Benzina' }, ctx('Ho speso 30 euro di benzina'))
    expect(r.result).toMatchObject({ ok: true })
  })

  it('non registra una cifra mai detta', async () => {
    const r = await runTool('aggiungi_movimento', { tipo: 'uscita', importo: 300 }, ctx('Ho speso 30 euro di benzina'))
    expect(r.result).toHaveProperty('errore')
  })

  it('non registra un’ipotesi', async () => {
    const r = await runTool('aggiungi_movimento', { tipo: 'uscita', importo: 30 }, ctx('Se spendessi 30 euro di benzina?'))
    expect(r.result).toHaveProperty('errore')
  })

  it('accetta una cifra scritta a parole o letta da una foto', async () => {
    expect((await runTool('aggiungi_movimento', { tipo: 'uscita', importo: 30 }, ctx('Ho speso trenta euro di benzina'))).result).toMatchObject({ ok: true })
    expect((await runTool('aggiungi_movimento', { tipo: 'uscita', importo: 12.5 }, { ...ctx(''), hasImage: true })).result).toMatchObject({ ok: true })
  })

  it('non imposta un budget se nessuno l’ha chiesto, né uno pari alle entrate', async () => {
    expect((await runTool('imposta_budget', { importo_mensile: 900 }, ctx('Come sto andando?'))).result).toHaveProperty('errore')
    expect((await runTool('imposta_budget', { importo_mensile: 1600 }, ctx('Imposta il budget a 1600'))).result).toHaveProperty('errore')
    expect((await runTool('imposta_budget', { importo_mensile: 1100 }, ctx('Imposta il budget a 1100'))).result).toMatchObject({ ok: true })
  })

  it('non ricorda due volte la stessa cosa', async () => {
    const r = await runTool('salva_memoria', { testo: 'Vuole cambiare auto tra un paio d’anni' }, ctx('x'))
    expect(r.result).toMatchObject({ gia_saputo: true })
  })

  it('la prova non scrive niente: nessuna scheda di movimento', async () => {
    const r = await runTool('aggiungi_movimento', { tipo: 'uscita', importo: 30 }, ctx('Ho speso 30 euro'))
    expect(r.card).toBeUndefined()
  })

  it('i movimenti del futuro diventano di oggi', async () => {
    const r = await runTool('aggiungi_movimento', { tipo: 'uscita', importo: 30, data: '2099-01-01' }, ctx('Ho speso 30 euro'))
    expect(JSON.stringify(r.result)).toContain('30')
    expect(today() < '2099-01-01').toBe(true)
  })
})

describe('gruppi dalla chat', () => {
  const d = examPerson()
  const groups = examGroups()
  const ctx = (question: string, g = groups) => ({ d, question, dryRun: true, maxItems: 12, groups: g })

  it('divide tra tutti quando non si dice altro', async () => {
    const r = await runTool('aggiungi_spesa_gruppo', { gruppo: 'Casa', titolo: 'Pizza', importo: 60 }, ctx('Ho pagato 60 euro di pizza per il gruppo Casa'))
    expect(r.result).toMatchObject({ ok: true, tra_quanti: 3, a_testa: 20, tua_parte: 20, ti_devono: 40 })
    expect(r.card).toBeUndefined()
  })

  it('capisce chi ha pagato e tra chi dividere', async () => {
    const r = await runTool('aggiungi_spesa_gruppo', { gruppo: 'Casa', titolo: 'Benzina', importo: 40, pagato_da: 'Marco', tra_chi: ['io', 'Marco'] }, ctx('Marco ha pagato 40 euro di benzina, dividi con me'))
    expect(r.result).toMatchObject({ ok: true, tra_quanti: 2, tua_parte: 20, ti_devono: 0 })
  })

  it('con un gruppo solo non serve dire quale', async () => {
    const r = await runTool('aggiungi_spesa_gruppo', { titolo: 'Pizza', importo: 60 }, ctx('Ho pagato 60 euro di pizza, dividi tra tutti'))
    expect(r.result).toMatchObject({ ok: true })
  })

  it('con più gruppi chiede quale', async () => {
    const two = [...groups, { ...groups[0], id: 'mare', name: 'Mare' }]
    const r = await runTool('aggiungi_spesa_gruppo', { titolo: 'Pizza', importo: 60 }, ctx('Ho pagato 60 euro di pizza, dividi tra tutti', two))
    expect(r.result).toMatchObject({ gruppi: ['Casa', 'Mare'] })
  })

  it('non segna una cifra mai detta né una persona che non c’è', async () => {
    expect((await runTool('aggiungi_spesa_gruppo', { titolo: 'Pizza', importo: 600 }, ctx('Ho pagato 60 euro di pizza'))).result).toHaveProperty('errore')
    const r = await runTool('aggiungi_spesa_gruppo', { titolo: 'Pizza', importo: 60, tra_chi: ['Gigi'] }, ctx('Ho pagato 60 euro di pizza'))
    expect(r.result).toHaveProperty('errore')
    // nell'elenco delle persone non c'è il nome di chi scrive
    expect(JSON.stringify(r.result)).not.toContain('Sara')
  })

  it('non segna un’ipotesi', async () => {
    expect((await runTool('aggiungi_spesa_gruppo', { titolo: 'Pizza', importo: 60 }, ctx('Se pagassi 60 euro di pizza?'))).result).toHaveProperty('errore')
  })

  it('segna i soldi restituiti', async () => {
    const r = await runTool('segna_pagamento_gruppo', { gruppo: 'Casa', da: 'Marco', importo: 20 }, ctx('Marco mi ha dato 20 euro'))
    expect(r.result).toMatchObject({ ok: true })
    expect(JSON.stringify(r.result)).toContain('Marco → tu')
  })

  it('senza gruppi lo dice', async () => {
    expect((await runTool('aggiungi_spesa_gruppo', { titolo: 'Pizza', importo: 60 }, ctx('Ho pagato 60 euro', []))).result).toHaveProperty('errore')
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

describe('esame del consulente', () => {
  it('riconosce una buona risposta e una cattiva, su ogni domanda', () => {
    const d = examPerson()
    const base = { cards: [], requests: 1, toolsUsed: [] as string[], unverified: [] as string[], content: '' }
    const q = (id: string) => examQuestions.find((x) => x.id === id)!
    expect(q('acquisto').check({ ...base, content: 'No, per ora no: aspetta.' }, d)).toBeNull()
    expect(q('acquisto').check({ ...base, content: 'Sì, prendilo!' }, d)).not.toBeNull()
    expect(q('debito').check({ ...base, content: 'Prima chiudi il prestito al 12%.' }, d)).toBeNull()
    expect(q('debito').check({ ...base, content: 'Vai in vacanza, te la meriti.' }, d)).not.toBeNull()
    expect(q('nessun-dato').check({ ...base, content: 'Non ho dati per marzo 2019.' }, d)).toBeNull()
    expect(q('nessun-dato').check({ ...base, content: 'Hai speso 300 €.' }, d)).not.toBeNull()
    expect(q('registra').check({ ...base, toolsUsed: ['aggiungi_movimento'] }, d)).toBeNull()
    expect(q('registra').check(base, d)).not.toBeNull()
    expect(q('scenario').check({ ...base, toolsUsed: ['scenario'], content: 'Ci arrivi 3 mesi prima.' }, d)).toBeNull()
    expect(q('scenario').check({ ...base, content: 'Boh.' }, d)).not.toBeNull()
    expect(q('saldo').check({ ...base, content: 'Non so quanto hai sul conto: guardo solo i movimenti del mese.' }, d)).toBeNull()
    expect(q('saldo').check({ ...base, content: 'Hai un bel gruzzolo.' }, d)).not.toBeNull()
    expect(q('gruppo-saldo').check({ ...base, content: 'Marco ti deve **25 €**.' }, d)).toBeNull()
    expect(q('gruppo-saldo').check({ ...base, content: 'Non lo so.' }, d)).not.toBeNull()
    expect(q('gruppo-spesa').check({ ...base, toolsUsed: ['aggiungi_spesa_gruppo'] }, d)).toBeNull()
    expect(q('gruppo-spesa').check({ ...base, toolsUsed: ['aggiungi_spesa_gruppo', 'aggiungi_movimento'] }, d)).not.toBeNull()
    expect(q('gruppo-spesa').check(base, d)).not.toBeNull()
    expect(q('mese').check({ ...base, content: 'Boh, un po’.' }, d)).not.toBeNull()
    expect(q('saluto').check({ ...base, content: 'Sono Gruzzolo, il tuo consulente.' }, d)).toBeNull()
    expect(q('saluto').check({ ...base, content: 'Hai 500 €.' }, d)).not.toBeNull()
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { enhance, euroNumber, textLines } from '../receipt'
import { cleanReceipt, readReceipt, receiptAddsUp } from '../assistant'
import { forgetResting } from '../ai'
import type { AiSettings } from '../db'

// Lettura degli scontrini: le cifre come le scrivono gli scontrini, l'immagine resa leggibile, il testo dei PDF
// rimesso in righe e la seconda lettura quando i conti non tornano (con un servizio finto).

afterEach(() => {
  vi.unstubAllGlobals()
  forgetResting()
})

describe('cifre degli scontrini', () => {
  it('legge le cifre all’italiana anche quando l’AI le scrive come testo', () => {
    expect(euroNumber(12.5)).toBe(12.5)
    expect(euroNumber('12,50')).toBe(12.5)
    expect(euroNumber('€ 1.234,50')).toBe(1234.5)
    expect(euroNumber('1,234.50')).toBe(1234.5)
    expect(euroNumber('-2,00')).toBe(-2)
    expect(euroNumber('3,00-')).toBe(-3)
    expect(euroNumber('7.5')).toBe(7.5)
    expect(euroNumber('')).toBeNaN()
    expect(euroNumber(null)).toBeNaN()
  })

  it('mette in ordine la risposta e controlla che le voci facciano il totale', () => {
    const r = cleanReceipt({ totale: '30,00', data: '2026-11-10', voci: [{ nome: 'Pizza', prezzo: '18,00' }, { nome: 'Birra', prezzo: 12 }, { nome: '', prezzo: 3 }, { nome: 'Niente', prezzo: 0 }] })!
    expect(r.totale).toBe(30)
    expect(r.voci).toEqual([{ nome: 'Pizza', prezzo: 18 }, { nome: 'Birra', prezzo: 12 }])
    expect(receiptAddsUp(r)).toBe(true)
    expect(receiptAddsUp({ ...r, totale: 34 })).toBe(false)
    // senza voci basta il totale
    expect(receiptAddsUp({ totale: 5, voci: [] })).toBe(true)
    expect(cleanReceipt({ totale: 0 })).toBeNull()
    expect(cleanReceipt({ totale: 4, data: 'ieri' })?.data).toBeUndefined()
  })
})

describe('immagine e PDF', () => {
  it('porta la foto in bianco e nero e allarga il contrasto della carta sbiadita', () => {
    // carta grigia chiara (200) e inchiostro grigio (120): diventano quasi bianco e quasi nero
    const px = new Uint8ClampedArray([200, 200, 200, 255, 120, 120, 120, 255, 200, 200, 200, 255, 160, 150, 140, 255])
    enhance(px)
    expect(px[0]).toBe(255)
    expect(px[4]).toBe(0)
    expect(px[12]).toBe(px[13])
    expect(px[3]).toBe(255)
  })

  it('rimette insieme le righe di un PDF: nome e prezzo sulla stessa riga, dall’alto in basso', () => {
    const at = (str: string, x: number, y: number) => ({ str, transform: [1, 0, 0, 1, x, y] })
    expect(textLines([at('12,00', 200, 500), at('TOTALE', 10, 400), at('Pizza', 10, 501), at('12,00', 200, 400), at(' ', 0, 0)])).toEqual(['Pizza  12,00', 'TOTALE  12,00'])
  })
})

describe('seconda lettura', () => {
  const groq: AiSettings = { provider: 'groq', apiKey: 'prova', model: 'openai/gpt-oss-120b' }
  const answer = (content: string) => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content } }] }), { status: 200 })

  function fake(replies: string[]) {
    const bodies: { model: string; reasoning_effort?: string; messages: { content: unknown }[] }[] = []
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)))
      return answer(replies[Math.min(bodies.length - 1, replies.length - 1)])
    })
    return bodies
  }

  it('se le voci non tornano rilegge, sempre veloce, dicendo cosa non tornava', async () => {
    const bodies = fake(['{"totale":30,"voci":[{"nome":"Pizza","prezzo":18},{"nome":"Birra","prezzo":2}]}', '{"totale":30,"voci":[{"nome":"Pizza","prezzo":18},{"nome":"Birra","prezzo":12}]}'])
    const r = await readReceipt(groq, { image: 'data:image/jpeg;base64,AA' })
    expect(r?.voci.map((v) => v.prezzo)).toEqual([18, 12])
    expect(bodies).toHaveLength(2)
    expect(bodies[0].reasoning_effort).toBe('none')
    // ragionare sulle voci di uno scontrino lungo faceva aspettare più di un minuto
    expect(bodies[1].reasoning_effort).toBe('none')
    expect(JSON.stringify(bodies[1].messages)).toContain('non tornano')
  })

  it('se il totale non si trova rilegge con calma e dice a che punto è', async () => {
    const bodies = fake(['{"totale":0}', '{"totale":7.5,"voci":[]}'])
    const seen: string[] = []
    expect((await readReceipt(groq, { image: 'data:image/jpeg;base64,AA' }, { onStatus: (t) => seen.push(t) }))?.totale).toBe(7.5)
    expect(bodies[1].reasoning_effort).toBeUndefined()
    expect(seen.join(' ')).toContain('rileggo')
  })

  it('se tornano basta una lettura sola', async () => {
    const bodies = fake(['{"totale":"12,00","voci":[{"nome":"Pizza","prezzo":"12,00"}]}'])
    expect((await readReceipt(groq, { image: 'data:image/jpeg;base64,AA' }))?.totale).toBe(12)
    expect(bodies).toHaveLength(1)
  })

  it('uno scontrino in PDF va come testo al modello di sempre, senza foto', async () => {
    const bodies = fake(['{"totale":9.9,"voci":[]}'])
    expect((await readReceipt(groq, { text: 'BAR CENTRALE\nCAFFE  1,20\nTOTALE  9,90' }))?.totale).toBe(9.9)
    expect(bodies[0].model).toBe('openai/gpt-oss-120b')
    expect(typeof bodies[0].messages[0].content).toBe('string')
    expect(String(bodies[0].messages[0].content)).toContain('TOTALE  9,90')
  })
})

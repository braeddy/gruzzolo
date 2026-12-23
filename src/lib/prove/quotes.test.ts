import { afterEach, describe, expect, it, vi } from 'vitest'
import { convert, joinSeries, quotesApi } from '../../../worker/quotes'

// Il server dei prezzi, con un Yahoo finto: niente rete.

const answer = (meta: object, timestamp: number[] = [], close: (number | null)[] = []) => ({ chart: { result: [{ meta, timestamp, indicators: { quote: [{ close }] } }] } })
const api = async (path: string) => {
  const res = (await quotesApi(new URL(`https://x.test${path}`)))!
  return { status: res.status, body: await res.json() }
}

afterEach(() => vi.unstubAllGlobals())

describe('prezzi dal server', () => {
  it('le azioni di Londra in pence diventano euro', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(url.includes('EURGBP') ? answer({ symbol: 'EURGBP=X', regularMarketPrice: 0.8, regularMarketTime: 1_800_000_000 }) : answer({ symbol: 'AAA.L', currency: 'GBp', regularMarketPrice: 400, regularMarketTime: 1_800_000_000, regularMarketChangePercent: 1.5 })),
    )
    const { body } = await api('/api/quote?s=AAA.L')
    expect(body.quotes[0]).toMatchObject({ symbol: 'AAA.L', native: 400, eur: 5, change: 0.015 })
  })

  it('un titolo che non c’è e un servizio che non risponde sono due cose diverse', async () => {
    vi.stubGlobal('fetch', async (url: string) => new Response('{}', { status: url.includes('NIENTE') ? 404 : 429 }))
    expect((await api('/api/quote?s=NIENTE,LIMITE')).body.quotes).toEqual([{ symbol: 'NIENTE', error: 'not_found' }, { symbol: 'LIMITE', error: 'unavailable' }])
    expect((await api('/api/history?s=LIMITE')).status).toBe(503)
  })

  it('codici strani non arrivano a Yahoo', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect((await api('/api/quote?s=../../x,a b')).body.quotes).toEqual([])
    expect((await api('/api/history?s=a%2Fb')).status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
    expect(await quotesApi(new URL('https://x.test/api/altro'))).toBeNull()
  })

  it('la storia usa il cambio di quel giorno', () => {
    expect(convert([['2026-01-05', 110], ['2026-01-07', 110]], [['2026-01-02', 1.1], ['2026-01-07', 1]], 1)).toEqual([['2026-01-05', 100], ['2026-01-07', 110]])
    expect(joinSeries([['2026-01-05', 1]], [['2025-12-26', 3], ['2026-01-09', 2]])).toEqual([['2025-12-26', 3], ['2026-01-05', 1]])
  })
})

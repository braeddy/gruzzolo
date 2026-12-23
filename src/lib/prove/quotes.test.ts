import { afterEach, describe, expect, it, vi } from 'vitest'
import { convert, joinSeries, moments, quotesApi } from '../../../worker/quotes'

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

  it('il grafico di un titolo: euro, un cambio solo nella giornata, fasce sconosciute rifiutate', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(url.includes('EURUSD') ? answer({ symbol: 'EURUSD=X', regularMarketPrice: 2 }, [1000], [9]) : answer({ symbol: 'CCC', currency: 'USD' }, [1000, 1300, 1600], [100, null, 110])),
    )
    expect((await api('/api/chart?s=CCC&r=1g')).body.points).toEqual([[1000, 50], [1600, 55]])
    expect((await api('/api/chart?s=CCC&r=boh')).status).toBe(400)
    expect((await api('/api/chart?s=CCC&r=toString')).status).toBe(400)
  })

  it('il prezzo di una settimana vale per la sua fine, mai per il futuro', () => {
    const day = 86_400
    const bars = { meta: { symbol: 'X', regularMarketTime: 16 * day }, timestamp: [0, 7 * day, 14 * day], indicators: { quote: [{ close: [1, 2, 3] }] } }
    expect(moments(bars, true)).toEqual([[4 * day, 1], [11 * day, 2], [16 * day, 3]])
  })

  it('la storia usa il cambio di quel giorno', () => {
    expect(convert([['2026-01-05', 110], ['2026-01-07', 110]], [['2026-01-02', 1.1], ['2026-01-07', 1]], 1)).toEqual([['2026-01-05', 100], ['2026-01-07', 110]])
    expect(joinSeries([['2026-01-05', 1]], [['2025-12-26', 3], ['2026-01-09', 2]])).toEqual([['2025-12-26', 3], ['2026-01-05', 1]])
  })
})

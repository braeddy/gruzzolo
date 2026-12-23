// Prezzi di borsa per la pagina Investimenti, chiesti a Yahoo Finance: è gratis e copre le borse europee, le crypto e i cambi,
// ma non è un servizio ufficiale e può smettere. Per questo nell'app il valore si può sempre scrivere a mano.
// A Yahoo arrivano solo i codici dei titoli, mai chi li chiede, quante quote ha o quanto ha versato.

const yahoo = 'https://query1.finance.yahoo.com'
const headers = { 'User-Agent': 'Mozilla/5.0' }

/** Yahoo non risponde o ci sta limitando: è diverso da «titolo che non esiste» */
export class Unavailable extends Error {}

export const symbolPattern = /^[A-Za-z0-9.^=&-]{1,24}$/

// Le stesse richieste negli stessi minuti si fanno una volta sola: dentro questa copia del server (`recent`) e nella cache
// di Cloudflare (`cf`), quando la usa. Si ricordano solo risposte finite: una richiesta in corso non si può dividere tra
// due persone, Cloudflare la bloccherebbe.
const recent = new Map<string, { until: number; body: unknown }>()

async function ask(url: string, seconds: number): Promise<unknown> {
  const hit = recent.get(url)
  if (hit && hit.until > Date.now()) return hit.body
  const init = { headers, signal: AbortSignal.timeout(8000), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': seconds, '400-599': 0 } } }
  let res: Response
  try {
    res = await fetch(url, init as RequestInit)
  } catch {
    throw new Unavailable()
  }
  if (res.status === 400 || res.status === 404 || res.status === 422) return null
  if (!res.ok) throw new Unavailable()
  const body: unknown = await res.json()
  if (recent.size > 200) recent.clear()
  recent.set(url, { until: Date.now() + seconds * 1000, body })
  return body
}

interface ChartMeta {
  symbol: string
  currency?: string
  longName?: string
  shortName?: string
  gmtoffset?: number
  regularMarketPrice?: number
  regularMarketTime?: number
  chartPreviousClose?: number
  regularMarketChangePercent?: number
}
interface ChartResult {
  meta: ChartMeta
  timestamp?: number[]
  indicators?: { quote?: { close?: (number | null)[] }[] }
}

async function chart(symbol: string, range: string, interval: string, seconds: number) {
  const body = (await ask(`${yahoo}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`, seconds)) as { chart?: { result?: ChartResult[] } } | null
  return body?.chart?.result?.[0] ?? null
}

/** il cambio da chiedere e per quanto moltiplicare: i prezzi di Londra arrivano in pence (GBp) */
export function currencyOf(currency: string | undefined) {
  if (!currency || currency === 'EUR') return { pair: null, unit: 1 }
  const small: Record<string, string> = { GBp: 'GBP', GBX: 'GBP', ZAc: 'ZAR', ILA: 'ILS' }
  return { pair: `EUR${small[currency] ?? currency.toUpperCase()}=X`, unit: small[currency] ? 0.01 : 1 }
}

/** il prezzo di adesso, già in euro */
export async function quote(symbol: string) {
  const m = (await chart(symbol, '1d', '1d', 120))?.meta
  if (!m || typeof m.regularMarketPrice !== 'number' || !m.regularMarketTime) return { symbol, error: 'not_found' }
  const { pair, unit } = currencyOf(m.currency)
  const rate = pair ? (await chart(pair, '1d', '1d', 600))?.meta.regularMarketPrice : 1
  if (!rate) return { symbol, error: 'not_found' }
  const change = typeof m.regularMarketChangePercent === 'number' ? m.regularMarketChangePercent / 100 : m.chartPreviousClose ? m.regularMarketPrice / m.chartPreviousClose - 1 : null
  return {
    symbol,
    name: m.longName ?? m.shortName ?? m.symbol,
    currency: m.currency ?? 'EUR',
    native: m.regularMarketPrice,
    eur: (m.regularMarketPrice * unit) / rate,
    change,
    at: new Date(m.regularMarketTime * 1000).toISOString(),
  }
}

type Point = [day: string, value: number]

const dayMs = 86_400_000

export function closes(r: ChartResult | null, shiftDays = 0): Point[] {
  const close = r?.indicators?.quote?.[0]?.close ?? []
  const offset = (r?.meta.gmtoffset ?? 0) * 1000
  const out: Point[] = []
  r?.timestamp?.forEach((t, i) => {
    const c = close[i]
    if (typeof c === 'number') out.push([new Date(t * 1000 + offset + shiftDays * dayMs).toISOString().slice(0, 10), c])
  })
  return out
}

/** ogni giorno dell'ultimo anno e, prima, una volta alla settimana. (Con «max» Yahoo dà solo un prezzo ogni tre mesi.) */
async function series(symbol: string): Promise<{ currency?: string; points: Point[] }> {
  const [days, weeks] = await Promise.all([chart(symbol, '1y', '1d', 3600), chart(symbol, '10y', '1wk', 21600)])
  return { currency: days?.meta.currency ?? weeks?.meta.currency, points: joinSeries(closes(days), closes(weeks, 4)) }
}

/** la chiusura della settimana porta la data del lunedì: si sposta al venerdì, se no il grafico conoscerebbe il futuro */
export function joinSeries(days: Point[], weeks: Point[]) {
  const first = days[0]?.[0] ?? '9999'
  return [...weeks.filter(([d]) => d < first), ...days]
}

/** ogni prezzo con il cambio di quel giorno (o dell'ultimo prima) */
export function convert(points: Point[], rates: Point[], unit: number): Point[] {
  let i = 0
  return points.flatMap(([day, value]): Point[] => {
    while (i + 1 < rates.length && rates[i + 1][0] <= day) i++
    const rate = rates[i]?.[1]
    return rate ? [[day, Number(((value * unit) / rate).toPrecision(7))]] : []
  })
}

export async function history(symbol: string) {
  const own = await series(symbol)
  const { pair, unit } = currencyOf(own.currency)
  if (!pair || !own.points.length) return { symbol, points: own.points.map(([d, v]): Point => [d, Number(v.toPrecision(7))]) }
  return { symbol, points: convert(own.points, (await series(pair)).points, unit) }
}

const kinds = new Set(['EQUITY', 'ETF', 'MUTUALFUND', 'CRYPTOCURRENCY', 'FUTURE'])

/** cerca per nome, sigla o ISIN */
export async function search(q: string) {
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=15&newsCount=0&listsCount=0`
  const body = (await ask(url, 3600)) as { quotes?: { symbol?: string; shortname?: string; longname?: string; exchDisp?: string; quoteType?: string }[] } | null
  return (body?.quotes ?? [])
    .filter((x) => x.symbol && symbolPattern.test(x.symbol) && kinds.has(x.quoteType ?? ''))
    .map((x) => ({ symbol: x.symbol!, name: x.longname ?? x.shortname ?? x.symbol!, exchange: x.exchDisp ?? '', type: x.quoteType ?? '' }))
}

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function quotesApi(url: URL): Promise<Response | null> {
  try {
    if (url.pathname === '/api/quote') {
      const symbols = [...new Set((url.searchParams.get('s') ?? '').split(','))].filter((s) => symbolPattern.test(s)).slice(0, 20)
      const quotes = await Promise.all(symbols.map((s) => quote(s).catch(() => ({ symbol: s, error: 'unavailable' }))))
      return reply({ quotes })
    }
    if (url.pathname === '/api/history') {
      const symbol = url.searchParams.get('s') ?? ''
      return symbolPattern.test(symbol) ? reply(await history(symbol)) : reply({ error: 'symbol' }, 400)
    }
    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60)
      return reply({ results: q ? await search(q) : [] })
    }
    return null
  } catch (e) {
    if (e instanceof Unavailable) return reply({ error: 'unavailable' }, 503)
    throw e
  }
}

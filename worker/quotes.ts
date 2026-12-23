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
  previousClose?: number
  regularMarketDayLow?: number
  regularMarketDayHigh?: number
  fiftyTwoWeekLow?: number
  fiftyTwoWeekHigh?: number
  regularMarketVolume?: number
  fullExchangeName?: string
  instrumentType?: string
}
interface ChartResult {
  meta: ChartMeta
  timestamp?: number[]
  indicators?: { quote?: { close?: (number | null)[]; open?: (number | null)[] }[] }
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
  const day = await chart(symbol, '1d', '1d', 120)
  const m = day?.meta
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
    // le statistiche della pagina del titolo, nella valuta della sua borsa: qui il cambio non c'entra
    stats: {
      type: m.instrumentType ?? '',
      exchange: m.fullExchangeName ?? '',
      // le crypto non chiudono mai: la «chiusura di ieri» di Yahoo per loro non torna con la variazione
      previous: m.instrumentType === 'CRYPTOCURRENCY' ? null : (m.previousClose ?? m.chartPreviousClose ?? null),
      open: day?.indicators?.quote?.[0]?.open?.find((v) => typeof v === 'number') ?? null,
      dayLow: m.regularMarketDayLow ?? null,
      dayHigh: m.regularMarketDayHigh ?? null,
      yearLow: m.fiftyTwoWeekLow ?? null,
      yearHigh: m.fiftyTwoWeekHigh ?? null,
      volume: m.regularMarketVolume || null,
    },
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
export function convert<K extends string | number>(points: [K, number][], rates: [K, number][], unit: number): [K, number][] {
  let i = 0
  return points.flatMap(([day, value]): [K, number][] => {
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

// ---------- il grafico della pagina di un titolo ----------

/** fascia dell'app → periodo e passo di Yahoo, e per quanti secondi la risposta resta buona */
const chartRanges: Record<string, [range: string, interval: string, seconds: number]> = {
  '1g': ['1d', '5m', 120],
  '1s': ['5d', '30m', 600],
  '1m': ['1mo', '1d', 1800],
  '6m': ['6mo', '1d', 3600],
  '1a': ['1y', '1d', 3600],
  '5a': ['5y', '1wk', 21600],
  max: ['10y', '1wk', 21600],
}

type Moment = [seconds: number, value: number]

/**
 * I prezzi con il loro momento. Settimane e mesi portano la data d'inizio ma il prezzo della fine: valgono per il venerdì
 * prima del periodo dopo, e l'ultimo per l'ultimo scambio.
 */
export function moments(r: ChartResult | null, long: boolean): Moment[] {
  const close = r?.indicators?.quote?.[0]?.close ?? []
  const times = r?.timestamp ?? []
  const end = r?.meta.regularMarketTime ?? Infinity
  const out: Moment[] = []
  times.forEach((t, i) => {
    const c = close[i]
    const at = long ? Math.min(end, i + 1 < times.length ? times[i + 1] - 3 * 86_400 : Math.max(t, Number.isFinite(end) ? end : t)) : t
    if (typeof c === 'number' && at > (out.at(-1)?.[0] ?? 0)) out.push([at, c])
  })
  return out
}

async function momentsOf(symbol: string, range: string) {
  const [span, step, seconds] = chartRanges[range]
  const [r, all] = await Promise.all([chart(symbol, span, step, seconds), range === 'max' ? chart(symbol, 'max', '1mo', 86_400) : null])
  const points = moments(r, step === '1wk')
  // prima degli ultimi dieci anni Yahoo dà un prezzo ogni tre mesi
  const first = points[0]?.[0] ?? Infinity
  return { currency: (r ?? all)?.meta.currency, points: [...moments(all, true).filter(([t]) => t < first), ...points] }
}

export async function chartOf(symbol: string, range: string) {
  const own = await momentsOf(symbol, range)
  const { pair, unit } = currencyOf(own.currency)
  if (!own.points.length) return { symbol, points: [] }
  let rates: Moment[] = [[0, 1]]
  if (pair && range === '1g') {
    // in un giorno solo un cambio per tutti: se no la variazione non sarebbe quella della borsa
    const now = (await chart(pair, '1d', '1d', 600))?.meta.regularMarketPrice
    rates = now ? [[0, now]] : []
  } else if (pair) rates = (await momentsOf(pair, range)).points
  // un prezzo di prima che il cambio esistesse in euro non si può dire
  const from = (rates[0]?.[0] ?? 0) - 8 * 86_400
  return { symbol, points: convert(own.points.filter(([t]) => t >= from), rates, unit) }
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
    if (url.pathname === '/api/chart') {
      const symbol = url.searchParams.get('s') ?? ''
      const range = url.searchParams.get('r') ?? ''
      return symbolPattern.test(symbol) && Object.hasOwn(chartRanges, range) ? reply(await chartOf(symbol, range)) : reply({ error: 'symbol' }, 400)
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

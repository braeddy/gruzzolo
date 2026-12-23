import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { today } from './dates'
import { db, type HoldingKind } from './db'
import { priceOn, withOldData, type History, type PortfolioData, type Price } from './portfolio'
import type { StockPoint, StockRange, StockStats } from './stock'

// I prezzi degli investimenti: li chiede al nostro server (worker/quotes.ts), che li prende da Yahoo Finance.
// Parte solo il codice del titolo, mai quante quote hai. I prezzi restano in `db.local`, che non si sincronizza:
// ogni dispositivo si scarica i suoi, e senza rete resta l'ultimo prezzo con la sua data.

const pricePrefix = 'prezzo:'
const historyPrefix = 'storico:'
const refreshEvery = 5 * 60_000
/** quante quotazioni per richiesta, come nel worker */
const batchSize = 20

const offline = 'Sei offline: i prezzi si aggiornano quando torna la connessione.'
const unavailable = 'Il servizio dei prezzi non risponde. Riprova tra poco.'

export interface FoundSymbol {
  symbol: string
  name: string
  exchange: string
  type: string
}

type GoodQuote = Price & { name: string; stats?: StockStats }
type Quote = GoodQuote | { symbol: string; error: string }
interface SavedHistory {
  day: string
  points: History
}

const typeInfo: Record<string, { label: string; kind: HoldingKind }> = {
  ETF: { label: 'ETF', kind: 'etf' },
  EQUITY: { label: 'Azione', kind: 'azioni' },
  MUTUALFUND: { label: 'Fondo', kind: 'fondi' },
  CRYPTOCURRENCY: { label: 'Crypto', kind: 'crypto' },
  FUTURE: { label: 'Materia prima', kind: 'oro' },
}

export const typeLabel = (type: string) => typeInfo[type]?.label ?? 'Altro'
export const guessKind = (type: string): HoldingKind => typeInfo[type]?.kind ?? 'altro'

const symbols: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', JPY: '¥', GBp: 'p' }

/** prezzo di una quota: con i centesimi, e più cifre se vale meno di un euro (certe crypto) */
export function formatPrice(value: number, currency = 'EUR') {
  const digits = Math.abs(value) > 0 && Math.abs(value) < 1 ? 4 : 2
  return `${value.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${symbols[currency] ?? currency}`
}

/** l'indirizzo della pagina di un titolo: le sigle possono avere simboli (^GSPC, EURUSD=X) */
export const stockPath = (symbol: string) => `/investimenti/titolo/${encodeURIComponent(symbol)}`

async function get<T>(path: string): Promise<T> {
  if (!navigator.onLine) throw new Error(offline)
  let res: Response
  try {
    res = await fetch(path)
  } catch {
    throw new Error(unavailable)
  }
  if (!res.ok) throw new Error(unavailable)
  try {
    return (await res.json()) as T
  } catch {
    throw new Error(unavailable)
  }
}

export async function searchSymbols(q: string) {
  return (await get<{ results: FoundSymbol[] }>(`/api/search?q=${encodeURIComponent(q)}`)).results
}

// ---------- aggiornamento ----------

export interface PricesState {
  loading: boolean
  error: string | null
  /** titoli che il servizio non conosce più */
  missing: string[]
}

let state: PricesState = { loading: false, error: null, missing: [] }
const listeners = new Set<() => void>()
function set(next: Partial<PricesState>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

export function usePricesState() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

const isPrice = (q: Quote): q is GoodQuote => 'eur' in q && Number.isFinite(q.eur) && q.eur > 0

async function fetchPrices(list: string[]) {
  const missing: string[] = []
  let failed = 0
  for (let i = 0; i < list.length; i += batchSize) {
    const { quotes } = await get<{ quotes: Quote[] }>(`/api/quote?s=${encodeURIComponent(list.slice(i, i + batchSize).join(','))}`)
    const good = quotes.filter(isPrice)
    for (const q of quotes) {
      if (isPrice(q)) continue
      if (q.error === 'not_found') missing.push(q.symbol)
      else failed++
    }
    await savePrices(good)
  }
  return { missing, failed }
}

const savePrices = (list: Price[]) =>
  db.local.bulkPut(list.map(({ symbol, eur, native, currency, change, at }) => ({ key: pricePrefix + symbol, value: { symbol, eur, native, currency, change, at } satisfies Price })))

/** la storia dei prezzi cambia una volta al giorno: si riscarica solo se è di ieri. Se non arriva resta quella di prima */
async function fetchHistories(list: string[]) {
  const saved = await db.local.bulkGet(list.map((s) => historyPrefix + s))
  const old = list.filter((_, i) => (saved[i]?.value as SavedHistory | undefined)?.day !== today())
  for (const symbol of old) {
    try {
      const { points } = await get<{ points: History }>(`/api/history?s=${encodeURIComponent(symbol)}`)
      if (points.length) await db.local.put({ key: historyPrefix + symbol, value: { day: today(), points } satisfies SavedHistory })
    } catch {
      // il grafico usa la storia già scaricata, o il valore scritto a mano
    }
  }
}

let running: Promise<void> | null = null
let lastRun = 0

/** aggiorna i prezzi dei titoli che hai. Non fa mai fallire chi la chiama: l'errore resta in `usePricesState` */
export function refreshPrices(): Promise<void> {
  running ??= Promise.all([run(), ...[...openStocks].map((reload) => reload())])
    .then(() => {})
    .finally(() => {
      running = null
    })
  return running
}

/** le pagine di un titolo aperte adesso: «tira giù per aggiornare» vale anche per loro */
const openStocks = new Set<() => Promise<void>>()

/** appena aggiunto un titolo: se un aggiornamento era già partito senza di lui se ne fa un altro */
export const refreshAfterSave = () => (running ? running.then(refreshPrices) : refreshPrices())

async function run() {
  const list = [...new Set((await db.holdings.toArray()).flatMap((h) => (h.symbol ? [h.symbol] : [])))]
  if (!list.length) return set({ loading: false, error: null, missing: [] })
  lastRun = Date.now()
  set({ loading: true })
  try {
    const { missing, failed } = await fetchPrices(list)
    set({ missing, error: failed ? (failed === 1 ? 'Un prezzo non si è aggiornato. Riprova tra poco.' : `${failed} prezzi non si sono aggiornati. Riprova tra poco.`) : null })
    await fetchHistories(list.filter((s) => !missing.includes(s)))
  } catch (e) {
    set({ error: e instanceof Error ? e.message : unavailable })
  } finally {
    set({ loading: false })
  }
}

/** con una pagina degli investimenti aperta: subito, al rientro nell'app e ogni 5 minuti. Chi non ha investimenti non chiede mai niente */
export function useFreshPrices() {
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRun >= refreshEvery) refreshPrices()
    }
    check()
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', refreshPrices)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', refreshPrices)
    }
  }, [])
}

// ---------- lettura ----------

export async function loadPortfolio(): Promise<PortfolioData> {
  const [holdings, trades, valuations, old, prices, histories] = await Promise.all([
    db.holdings.toArray(),
    db.trades.toArray(),
    db.valuations.toArray(),
    db.transactions.where('kind').anyOf('investimento', 'disinvestimento').toArray(),
    db.local.where('key').startsWith(pricePrefix).toArray(),
    db.local.where('key').startsWith(historyPrefix).toArray(),
  ])
  return {
    ...withOldData(holdings, trades, valuations, old),
    prices: Object.fromEntries(prices.map((r) => [r.key.slice(pricePrefix.length), r.value as Price])),
    histories: Object.fromEntries(histories.map((r) => [r.key.slice(historyPrefix.length), (r.value as SavedHistory).points])),
  }
}

/** tutti i dati degli investimenti (undefined mentre carica). Volutamente separati da `useData`: il mese non li vede */
export function usePortfolio() {
  return useLiveQuery(loadPortfolio)
}

export interface SharePrice {
  loading: boolean
  /** in euro; null se non si trova */
  eur: number | null
}

/**
 * Il prezzo di una quota in quel giorno, anche di un titolo non ancora salvato (per questo non passa da `db.local`):
 * oggi il prezzo di adesso, nei giorni passati quello di allora.
 */
export function useSharePrice(symbol: string | undefined, day: string): SharePrice {
  const past = Boolean(day) && day < today()
  const key = symbol ? `${past ? 'storia' : 'adesso'}:${symbol}` : ''
  const [found, setFound] = useState<{ key: string; eur: number | null; points?: History }>({ key: '', eur: null })
  useEffect(() => {
    if (!symbol) return
    let stop = false
    const load = async () => {
      if (past) return { key, eur: null, points: (await get<{ points: History }>(`/api/history?s=${encodeURIComponent(symbol)}`)).points }
      const [q] = (await get<{ quotes: Quote[] }>(`/api/quote?s=${encodeURIComponent(symbol)}`)).quotes
      return { key, eur: q && isPrice(q) ? q.eur : null }
    }
    // senza prezzo le quote si scrivono a mano
    load()
      .catch(() => ({ key, eur: null }))
      .then((next) => !stop && setFound(next))
    return () => {
      stop = true
    }
  }, [symbol, past, key])
  if (!key) return { loading: false, eur: null }
  if (found.key !== key) return { loading: true, eur: null }
  return { loading: false, eur: past ? priceOn(found.points, day) : found.eur }
}

// ---------- la pagina di un titolo ----------

/** quello già scaricato resta buono per poco: cambiando fascia avanti e indietro non si richiede niente */
const stockMemory = new Map<string, { time: number; value: unknown }>()
const stockFresh = 55_000

async function remembered<T>(path: string, force: boolean): Promise<T> {
  const saved = stockMemory.get(path)
  if (saved && !force && Date.now() - saved.time < stockFresh) return saved.value as T
  const value = await get<T>(path)
  stockMemory.set(path, { time: Date.now(), value })
  return value
}

export interface Stock {
  quote: GoodQuote | null
  /** null finché non arrivano */
  points: StockPoint[] | null
  loading: boolean
  error: string | null
  reload: () => void
}

/** prezzo, statistiche e grafico di un titolo qualsiasi, anche se non ce l'hai. Con la pagina in vista si aggiorna ogni minuto */
export function useStock(symbol: string, range: StockRange): Stock {
  const quotePath = `/api/quote?s=${encodeURIComponent(symbol)}`
  const chartPath = `/api/chart?s=${encodeURIComponent(symbol)}&r=${range}`
  const [quote, setQuote] = useState<{ path: string; value: GoodQuote } | null>(null)
  const [chart, setChart] = useState<{ path: string; points: StockPoint[] } | null>(null)
  const [failed, setFailed] = useState<{ path: string; text: string } | null>(null)

  const load = useCallback(
    async (alive: () => boolean, force: boolean) => {
      const price = remembered<{ quotes: Quote[] }>(quotePath, force).then(async ({ quotes: [q] }) => {
        if (!q || !isPrice(q)) {
          stockMemory.delete(quotePath)
          throw new Error(q && 'error' in q && q.error === 'not_found' ? 'Questo titolo non si trova più.' : unavailable)
        }
        if (alive()) setQuote({ path: quotePath, value: q })
        // se è tra i tuoi, il suo valore segue lo stesso prezzo che si legge qui
        if (await db.holdings.filter((h) => h.symbol === symbol).count()) await savePrices([q])
      })
      const line = remembered<{ points: StockPoint[] }>(chartPath, force).then(({ points }) => {
        if (alive()) setChart({ path: chartPath, points })
      })
      try {
        await Promise.all([price, line])
        if (alive()) setFailed(null)
      } catch (e) {
        if (alive()) setFailed({ path: chartPath, text: e instanceof Error ? e.message : unavailable })
      }
    },
    [symbol, quotePath, chartPath],
  )

  useEffect(() => {
    let on = true
    const alive = () => on
    const again = () => load(alive, true)
    const check = () => {
      if (document.visibilityState === 'visible') load(alive, false)
    }
    check()
    const timer = setInterval(check, 60_000)
    openStocks.add(again)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', again)
    return () => {
      on = false
      clearInterval(timer)
      openStocks.delete(again)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', again)
    }
  }, [load])

  const error = failed?.path === chartPath ? failed.text : null
  const points = chart?.path === chartPath ? chart.points : null
  const reload = useCallback(() => {
    setFailed(null)
    load(() => true, true)
  }, [load])
  return { quote: quote?.path === quotePath ? quote.value : null, points, loading: !error && (!points || quote?.path !== quotePath), error, reload }
}

/** la ricerca di un titolo mentre si scrive */
export function useSymbolSearch(query: string) {
  const q = query.trim()
  const [found, setFound] = useState<{ q: string; results: FoundSymbol[]; error: string }>({ q: '', results: [], error: '' })
  useEffect(() => {
    if (q.length < 2) return
    let stop = false
    const timer = setTimeout(async () => {
      try {
        const results = await searchSymbols(q)
        if (!stop) setFound({ q, results, error: '' })
      } catch (e) {
        if (!stop) setFound({ q, results: [], error: e instanceof Error ? e.message : unavailable })
      }
    }, 350)
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [q])
  const active = q.length >= 2
  const done = active && found.q === q
  return { active, loading: active && !done, results: done ? found.results : [], error: done ? found.error : '' }
}


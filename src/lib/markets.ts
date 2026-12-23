import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { today } from './dates'
import { db, type HoldingKind } from './db'
import { withOldData, type History, type PortfolioData, type Price } from './portfolio'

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

type Quote = (Price & { name: string }) | { symbol: string; error: string }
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

const isPrice = (q: Quote): q is Price & { name: string } => 'eur' in q && Number.isFinite(q.eur) && q.eur > 0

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
    await db.local.bulkPut(good.map(({ symbol, eur, native, currency, change, at }) => ({ key: pricePrefix + symbol, value: { symbol, eur, native, currency, change, at } satisfies Price })))
  }
  return { missing, failed }
}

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
  running ??= run().finally(() => {
    running = null
  })
  return running
}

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


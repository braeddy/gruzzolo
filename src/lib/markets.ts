import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { db, type HoldingKind } from './db'
import { today } from './dates'
import { putValuation } from './ops'

// Prezzi di ETF, azioni, crypto, indici… dal nostro server (worker/index.ts), che li prende da Yahoo Finance.
// Gratis, ma di solito con circa 15 minuti di ritardo sulle borse; crypto quasi in tempo reale.

export interface Quote {
  symbol: string
  name: string
  type: string
  exchange: string
  currency: string
  price: number
  /** 0.012 = +1,2% rispetto alla chiusura precedente */
  changePct: number
  time: string | null
  /** quanti euro vale 1 unità della valuta del titolo */
  eurRate: number | null
  error?: string
}

export interface SearchResult {
  symbol: string
  name: string
  exchange: string
  type: string
}

export type HistoryRange = '1g' | '1m' | '6m' | '1a' | '5a'

const cache = new Map<string, { quote: Quote; at: number }>()

// ora dell'ultimo aggiornamento riuscito dei prezzi, per scrivere "aggiornati alle 21:49"
let updatedAt: number | null = null
const updateListeners = new Set<() => void>()
function markUpdated() {
  updatedAt = Date.now()
  updateListeners.forEach((l) => l())
}

export function usePricesUpdatedAt() {
  return useSyncExternalStore(
    (l) => {
      updateListeners.add(l)
      return () => updateListeners.delete(l)
    },
    () => updatedAt,
  )
}

const refreshEvent = 'gruzzolo-aggiorna-prezzi'

/** "Aggiorna": prezzi nuovi per i tuoi investimenti e per tutti i titoli mostrati (Mercati, schede) */
export async function refreshPrices() {
  cache.clear()
  await refreshHoldingPrices(true)
  window.dispatchEvent(new Event(refreshEvent))
}

async function get<T>(path: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(path)
  } catch {
    throw new Error('Sei offline: i prezzi si aggiornano quando torna la connessione.')
  }
  if (!res.ok) throw new Error('Il servizio dei prezzi non risponde. Riprova tra poco.')
  return res.json() as Promise<T>
}

/** prezzi di più titoli insieme; quelli chiesti da meno di un minuto arrivano dalla memoria */
export async function fetchQuotes(symbols: string[], maxAgeMs = 60_000) {
  const wanted = [...new Set(symbols.filter(Boolean))]
  const stale = wanted.filter((s) => (cache.get(s)?.at ?? 0) < Date.now() - maxAgeMs)
  if (stale.length) {
    const { quotes } = await get<{ quotes: Quote[] }>(`/api/quote?s=${stale.map(encodeURIComponent).join(',')}`)
    markUpdated()
    for (const q of quotes) cache.set(q.symbol, { quote: q, at: Date.now() })
    // Yahoo a volte corregge le maiuscole: teniamo anche il simbolo chiesto
    stale.forEach((s, i) => quotes[i] && cache.set(s, { quote: quotes[i], at: Date.now() }))
  }
  return new Map(wanted.map((s) => [s, cache.get(s)?.quote]).filter((x): x is [string, Quote] => !!x[1]))
}

export function useQuotes(symbols: string[]) {
  const key = [...new Set(symbols)].sort().join(',')
  const [quotes, setQuotes] = useState<Map<string, Quote>>(() => new Map())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(
    async (force = false) => {
      if (!key) return
      setLoading(true)
      try {
        setQuotes(await fetchQuotes(key.split(','), force ? 0 : 60_000))
        setError('')
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    },
    [key],
  )

  useEffect(() => {
    load()
    const id = setInterval(() => document.visibilityState === 'visible' && load(), 60_000)
    // qualcuno ha toccato "Aggiorna" (o tirato giù la pagina): ricarica subito
    const now = () => load(true)
    window.addEventListener(refreshEvent, now)
    return () => {
      clearInterval(id)
      window.removeEventListener(refreshEvent, now)
    }
  }, [load])

  return { quotes, loading, error, refresh: () => load(true) }
}

export async function searchSymbols(q: string) {
  const { results } = await get<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(q)}`)
  return results
}

export async function fetchHistory(symbol: string, range: HistoryRange) {
  return get<{ currency: string; points: { t: number; c: number }[] }>(`/api/history?s=${encodeURIComponent(symbol)}&r=${range}`)
}

/** prezzo in euro di una quota (null se la valuta non si converte) */
export function priceEur(q: Quote) {
  return q.eurRate ? q.price * q.eurRate : null
}

/** indici e cambi non sono in euro: si mostrano come numeri */
export function isPlainNumber(q: Pick<Quote, 'type'>) {
  return q.type === 'INDEX' || q.type === 'CURRENCY'
}

export function formatPrice(q: Pick<Quote, 'price' | 'currency' | 'type'>) {
  const digits = q.type === 'CURRENCY' ? 4 : q.price >= 1000 ? 0 : 2
  const n = new Intl.NumberFormat('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' as unknown as boolean }).format(q.price)
  if (isPlainNumber(q)) return n
  const symbol: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', GBp: 'p', CHF: 'CHF', JPY: '¥' }
  return `${n} ${symbol[q.currency] ?? q.currency}`
}

export function guessKind(type: string): HoldingKind {
  if (type === 'ETF') return 'etf'
  if (type === 'EQUITY') return 'azioni'
  if (type === 'CRYPTOCURRENCY') return 'crypto'
  if (type === 'MUTUALFUND') return 'fondi'
  return 'altro'
}

export const typeLabels: Record<string, string> = {
  ETF: 'ETF',
  EQUITY: 'Azione',
  MUTUALFUND: 'Fondo',
  CRYPTOCURRENCY: 'Crypto',
  INDEX: 'Indice',
  CURRENCY: 'Cambio',
  FUTURE: 'Materia prima',
}

let lastRefresh = 0

/** aggiorna prezzo e valore degli investimenti collegati a una quotazione. Ritorna quanti ne ha aggiornati */
export async function refreshHoldingPrices(force = false) {
  if (!force && Date.now() - lastRefresh < 120_000) return 0
  lastRefresh = Date.now()
  const holdings = (await db.holdings.toArray()).filter((h) => h.symbol && !h.archived)
  if (!holdings.length) return 0
  const quotes = await fetchQuotes(holdings.map((h) => h.symbol!), force ? 0 : 60_000)
  let updated = 0
  for (const h of holdings) {
    const q = quotes.get(h.symbol!)
    const price = q && !q.error ? priceEur(q) : null
    if (!q || price === null) continue
    const value = h.quantity !== undefined ? Math.round(h.quantity * price * 100) : h.currentValue
    const sameDay = h.valueUpdatedAt === today()
    if (h.price === price && h.priceChange === q.changePct && h.currentValue === value && sameDay) continue
    await db.holdings.update(h.id, { price, priceChange: q.changePct, priceAt: q.time ?? new Date().toISOString(), currentValue: value, valueUpdatedAt: today() })
    if (h.quantity !== undefined) await putValuation(h.id, value)
    updated++
  }
  return updated
}

/** all'avvio, al ritorno nell'app e ogni 5 minuti mentre è aperta */
export function startPriceUpdates() {
  const run = () => refreshHoldingPrices().catch(() => {})
  run()
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && run())
  setInterval(() => document.visibilityState === 'visible' && run(), 300_000)
}

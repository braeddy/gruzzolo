import type { Price } from './portfolio'

// I conti della pagina di un titolo: fasce di tempo, variazione e punto toccato sul grafico. Tutto puro, senza rete.

export type StockRange = '1g' | '1s' | '1m' | '6m' | '1a' | '5a' | 'max'

/** le stesse fasce di `chartRanges` in worker/quotes.ts: il server rifiuta le altre */
export const stockRanges: { value: StockRange; label: string; long: string }[] = [
  { value: '1g', label: '1 g', long: 'Oggi' },
  { value: '1s', label: '1 set', long: 'Ultima settimana' },
  { value: '1m', label: '1 m', long: 'Ultimo mese' },
  { value: '6m', label: '6 m', long: 'Ultimi 6 mesi' },
  { value: '1a', label: '1 a', long: 'Ultimo anno' },
  { value: '5a', label: '5 a', long: 'Ultimi 5 anni' },
  { value: 'max', label: 'Max', long: 'Da sempre' },
]

/** le statistiche, nella valuta della borsa del titolo */
export interface StockStats {
  type: string
  exchange: string
  previous: number | null
  open: number | null
  dayLow: number | null
  dayHigh: number | null
  yearLow: number | null
  yearHigh: number | null
  volume: number | null
}

/** momento in secondi, prezzo in euro; dal più vecchio */
export type StockPoint = [seconds: number, eur: number]

export interface StockTrend {
  points: StockPoint[]
  /** il prezzo da cui si misura la variazione */
  start: number
}

/**
 * La linea finisce sempre al prezzo scritto in grande. In giornata si parte dalla chiusura di prima, come fanno le borse;
 * nelle altre fasce dal primo prezzo. Con meno di due punti non c'è niente da disegnare.
 */
export function stockTrend(points: StockPoint[], price: Pick<Price, 'eur' | 'change' | 'at'>, range: StockRange): StockTrend | null {
  const now = Math.round(new Date(price.at).getTime() / 1000)
  const line: StockPoint[] = [...points.filter(([t]) => t < now), [now, price.eur]]
  if (line.length < 2) return null
  const start = range === '1g' && price.change !== null && price.change > -1 ? price.eur / (1 + price.change) : line[0][1]
  return { points: line, start }
}

/** dove stanno i punti da sinistra (0) a destra (1): secondo il tempo, tranne nella settimana, dove notti e weekend farebbero dei vuoti */
export function placesOf(points: StockPoint[], range: StockRange): number[] {
  const first = points[0][0]
  const span = points[points.length - 1][0] - first
  return points.map(([t], i) => (range === '1s' || !span ? i / Math.max(1, points.length - 1) : (t - first) / span))
}

/** il punto più vicino al dito */
export function nearestPlace(places: number[], at: number) {
  let best = 0
  places.forEach((p, i) => {
    if (Math.abs(p - at) < Math.abs(places[best] - at)) best = i
  })
  return best
}

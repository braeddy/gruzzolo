import type { KeyboardEvent, PointerEvent } from 'react'
import { nearestPlace, placesOf, type StockRange, type StockTrend } from '../lib/stock'

/** aria sopra e sotto la linea, in centesimi dell'altezza: ci stanno le scritte del massimo e del minimo */
const air = 13

/**
 * Il prezzo di un titolo nel tempo, largo quanto il riquadro che lo contiene. Trascinando il dito (o con le frecce) si sceglie un momento: prezzo,
 * variazione e data li scrive la pagina, in grande sopra il grafico. La linea puntinata è il prezzo di partenza.
 */
export function StockChart({
  trend,
  range,
  at,
  onAt,
  format,
  describe,
}: {
  trend: StockTrend
  range: StockRange
  at: number | null
  onAt: (i: number | null) => void
  format: (eur: number) => string
  /** il punto a parole, per chi usa lo schermo parlante */
  describe: (i: number) => string
}) {
  const { points, start } = trend
  const last = points.length - 1
  const shown = Math.min(at ?? last, last)
  const values = points.map(([, v]) => v)
  const high = Math.max(...values)
  const low = Math.min(...values)
  const top = Math.max(high, start)
  const bottom = Math.min(low, start)
  const places = placesOf(points, range)
  const x = (i: number) => places[i] * 100
  const y = (v: number) => (top === bottom ? 50 : air + ((100 - 2 * air) * (top - v)) / (top - bottom))
  const line = points.map(([, v], i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ')
  const color = values[last] < start ? 'var(--color-bad)' : 'var(--color-brand)'
  const highAt = values.indexOf(high)
  const lowAt = values.indexOf(low)
  // la scritta della partenza sta sopra o sotto la linea puntinata, dove il prezzo non passa e lontano da massimo e minimo;
  // se il prezzo passa da tutte e due le parti non si scrive
  const covers = (i: number) => places[i] < 0.5 && Math.abs(y(values[i]) - y(start)) < 14
  const free = (from: number, to: number) =>
    values.every((v, i) => {
      if (i === 0 || places[i] < 0.05 || places[i - 1] > 0.36) return true
      const a = y(v)
      const b = y(values[i - 1])
      return Math.max(a, b) < from || Math.min(a, b) > to
    })
  const base = y(start)
  const side = high === low || covers(highAt) || covers(lowAt) ? null : free(base - 10, base - 1) ? 'sopra' : free(base + 1, base + 10) ? 'sotto' : null

  function pick(e: PointerEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    onAt(nearestPlace(places, (e.clientX - box.left) / box.width))
  }

  function move(e: KeyboardEvent) {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!step) return
    e.preventDefault()
    onAt(Math.min(last, Math.max(0, shown + step)))
  }

  const mark = 'absolute text-sm text-muted tabular-nums'
  /** vicino ai bordi la scritta si appoggia al bordo invece di uscire */
  const beside = (i: number) => (places[i] > 0.5 ? { right: `max(1rem, calc(${100 - x(i)}% - 2rem))` } : { left: `max(1rem, calc(${x(i)}% - 2rem))` })

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Prezzo nel tempo"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={shown}
      aria-valuetext={describe(shown)}
      className="relative h-64 rounded-2xl cursor-crosshair touch-pan-y select-none"
      onPointerDown={pick}
      onPointerMove={pick}
      onPointerLeave={() => onAt(null)}
      onPointerCancel={() => onAt(null)}
      onPointerUp={(e) => e.pointerType !== 'mouse' && onAt(null)}
      onKeyDown={move}
      onBlur={() => onAt(null)}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full rounded-2xl lg:rounded-none" aria-hidden="true">
        <defs>
          <linearGradient id="stock-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={0.28} />
            <stop offset="1" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <polygon points={`0,100 ${line} 100,100`} fill="url(#stock-fill)" />
        <line x1={0} x2={100} y1={y(start)} y2={y(start)} stroke="var(--color-axis)" strokeWidth={1.5} strokeDasharray="1.5 4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <polyline points={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {at !== null && <line x1={x(shown)} x2={x(shown)} y1={0} y2={100} stroke="var(--color-axis)" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
      </svg>
      <div aria-hidden="true">
        {high !== low && (
          <>
            <span className={`${mark} -translate-y-full pb-1`} style={{ top: `${y(high)}%`, ...beside(highAt) }}>
              {format(high)}
            </span>
            <span className={`${mark} pt-1`} style={{ top: `${y(low)}%`, ...beside(lowAt) }}>
              {format(low)}
            </span>
          </>
        )}
        {side && (
          <span className={`${mark} left-4 ${side === 'sopra' ? '-translate-y-full pb-0.5' : 'pt-0.5'}`} style={{ top: `${y(start)}%` }}>
            {format(start)}
          </span>
        )}
        {at !== null && (
          <span
            className="absolute size-3 -translate-1/2 rounded-full ring-2 ring-card lg:ring-canvas"
            style={{ left: `${x(shown)}%`, top: `${y(values[shown])}%`, background: color }}
          />
        )}
      </div>
    </div>
  )
}

import { useState } from 'react'
import { today } from '../lib/dates'
import type { Holding, TradeKind } from '../lib/db'
import { tradeKinds } from '../lib/labels'
import { refreshPrices, usePricesState } from '../lib/markets'
import { eur, pct } from '../lib/money'
import { moneyReturn, trend, type PortfolioData, type Position, type RangeId } from '../lib/portfolio'
import { fullDate, shortDate } from '../lib/dates'
import { ValueLines } from './charts'
import { Term } from './Term'
import { Segmented } from './ui'

// Pezzi comuni delle pagine degli investimenti

/** quote: fino a 8 decimali (crypto), virgola italiana */
export const quantityText = (q: number) => q.toLocaleString('it-IT', { maximumFractionDigits: 8 })
export const quantityToInput = (q: number) => q.toLocaleString('it-IT', { maximumFractionDigits: 8, useGrouping: false })

/** numeri con molti decimali (quote, prezzi di una quota): il punto è il separatore dei decimali se la virgola non c'è */
export function parseNumber(text: string): number | null {
  let t = text.replace(/[€\s]/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  const n = Number(t)
  return /^[\d.]+$/.test(t) && Number.isFinite(n) ? n : null
}

/** «+12,30 € (+4,1%)»: sempre con il segno, mai solo il colore */
export function gainText(cents: number, base?: number) {
  const part = base && base > 0 ? cents / base : null
  return `${eur(cents, { sign: true })}${part === null ? '' : ` (${signedPct(part)})`}`
}

export function signedPct(v: number, digits = 1) {
  const text = pct(Math.abs(v), digits)
  return text === '0%' ? text : `${v < 0 ? '−' : '+'}${text}`
}

export function Gain({ cents, base }: { cents: number; base?: number }) {
  return <span className={`tabular-nums ${cents > 0 ? 'text-good-ink' : cents < 0 ? 'text-bad-ink' : ''}`}>{gainText(cents, base)}</span>
}

/** a quando risale il valore: si vede sempre */
export function sourceText(p: Position) {
  if (p.closed) return 'Venduto'
  if (p.source === 'costo') return 'Quanto l’hai pagato'
  const day = p.valueDate === today() ? 'di oggi' : `del ${p.valueDate!.slice(0, 4) === today().slice(0, 4) ? shortDate(p.valueDate!) : fullDate(p.valueDate!)}`
  return p.source === 'prezzo' ? `Prezzo ${day}` : `Valore scritto a mano, ${day}`
}

/** nei conti deposito e nel fondo pensione si versa e si preleva, il resto si compra e si vende */
export function tradeLabel(kind: TradeKind, h: Pick<Holding, 'kind'>) {
  if (h.kind === 'deposito' || h.kind === 'previdenza') {
    if (kind === 'acquisto') return 'Versamento'
    if (kind === 'vendita') return 'Prelievo'
  }
  return tradeKinds[kind].label
}

/** a che punto è l'aggiornamento dei prezzi: si vede solo se c'è qualcosa da dire */
export function PricesLine() {
  const { loading, error } = usePricesState()
  if (!loading && !error) return null
  return (
    <div role="status" className="mb-4 flex min-h-11 items-center justify-between gap-3 px-1 text-base text-muted">
      <span>{loading ? 'Aggiorno i prezzi…' : error}</span>
      {!loading && (
        <button type="button" onClick={() => refreshPrices()} className="min-h-11 shrink-0 font-semibold text-brand-ink">
          Riprova
        </button>
      )}
    </div>
  )
}

const ranges: { value: RangeId; label: string }[] = [
  { value: '1m', label: '1 mese' },
  { value: '6m', label: '6 mesi' },
  { value: '1a', label: '1 anno' },
  { value: 'tutto', label: 'Sempre' },
]

/** andamento e rendimento, per tutto il portafoglio o per un titolo solo */
export function TrendCard({ data, positions }: { data: PortfolioData; positions: Position[] }) {
  const [range, setRange] = useState<RangeId>('tutto')
  const points = trend(data, range)
  const back = moneyReturn(positions)
  if (points.length < 2 && !back) return null
  return (
    <section className="mb-6 rounded-2xl bg-card p-4">
      {points.length > 1 && (
        <>
          <ValueLines key={range} points={points} />
          <div className="mt-3">
            <Segmented label="Periodo" value={range} onChange={setRange} options={ranges} />
          </div>
        </>
      )}
      {back && (
        <div className={`text-base ${points.length > 1 ? 'mt-3 border-t border-line pt-3' : ''}`}>
          <p className="flex items-baseline justify-between gap-3">
            <span>{back.yearly ? <Term word="rendimento" /> : `Rendimento dal ${fullDate(back.since)}`}</span>
            <strong className={`tabular-nums ${back.rate > 0 ? 'text-good-ink' : back.rate < 0 ? 'text-bad-ink' : ''}`}>{signedPct(back.rate)}</strong>
          </p>
          {!back.yearly && <p className="text-sm text-muted">Quello all’anno compare dopo 12 mesi: prima sarebbe solo un’illusione.</p>}
        </div>
      )}
    </section>
  )
}

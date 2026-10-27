import { useEffect, useState } from 'react'
import { LineChart } from './charts'
import { Segmented } from './ui'
import { fetchHistory, formatPrice, type HistoryRange } from '../lib/markets'

const rangeLabels: { value: HistoryRange; label: string }[] = [
  { value: '1g', label: '1G' },
  { value: '1m', label: '1M' },
  { value: '6m', label: '6M' },
  { value: '1a', label: '1A' },
  { value: '5a', label: '5A' },
]

/** andamento di mercato di un titolo (prezzo nella sua valuta), con scelta del periodo */
export function PriceChart({ symbol, type }: { symbol: string; type: string }) {
  const [range, setRange] = useState<HistoryRange>('1a')
  const [state, setState] = useState<{ key: string; currency: string; points: { t: number; c: number }[]; error: string } | null>(null)
  const key = `${symbol}|${range}`

  useEffect(() => {
    let alive = true
    fetchHistory(symbol, range)
      .then((h) => alive && setState({ key, currency: h.currency, points: h.points, error: '' }))
      .catch((e: Error) => alive && setState({ key, currency: '', points: [], error: e.message }))
    return () => {
      alive = false
    }
  }, [symbol, range, key])

  const ready = state?.key === key
  const first = ready ? state.points[0]?.c : undefined
  const last = ready ? state.points[state.points.length - 1]?.c : undefined
  const change = first && last ? last / first - 1 : null
  const fmt = (v: number) => formatPrice({ price: v, currency: state?.currency ?? '', type })
  const label = (t: number) =>
    range === '1g'
      ? new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      : new Date(t).toLocaleDateString('it-IT', range === '5a' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' })

  return (
    <div>
      <Segmented label="Periodo" value={range} onChange={setRange} options={rangeLabels} />
      <div className="mt-3 min-h-[200px]">
        {!ready ? (
          <p className="py-16 text-center text-sm text-muted">Carico l’andamento…</p>
        ) : state.error ? (
          <p className="py-16 text-center text-sm text-muted">{state.error}</p>
        ) : state.points.length < 2 ? (
          <p className="py-16 text-center text-sm text-muted">Nessun dato per questo periodo (la borsa potrebbe essere chiusa).</p>
        ) : (
          <>
            {change !== null && (
              <p className={`mb-1 text-sm font-semibold ${change >= 0 ? 'text-good-ink' : 'text-bad-ink'}`}>
                {change >= 0 ? '▲ +' : '▼ '}
                {(change * 100).toFixed(2).replace('.', ',')}% nel periodo
              </p>
            )}
            <LineChart
              fit
              height={190}
              label={`Andamento di ${symbol}`}
              color={change !== null && change < 0 ? '#d03b3b' : '#0a7d4f'}
              points={state.points.map((p) => ({ label: label(p.t), value: p.c }))}
              format={fmt}
              tickFormat={(v) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: v >= 100 ? 0 : 2 }).format(v)}
            />
          </>
        )}
      </div>
    </div>
  )
}

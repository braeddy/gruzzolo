import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { gainText, quantityText, signedPct } from '../../components/invest'
import { Screen } from '../../components/Screen'
import { StockChart } from '../../components/StockChart'
import { Term } from '../../components/Term'
import { Button, ButtonLink, Row, RowLink, Section } from '../../components/ui'
import { fullDate, toDay, today } from '../../lib/dates'
import { formatPrice, typeLabel, usePortfolio, useStock } from '../../lib/markets'
import { eur } from '../../lib/money'
import { portfolio, type Position } from '../../lib/portfolio'
import { stockRanges, stockTrend, type StockRange, type StockStats } from '../../lib/stock'

const hour = (d: Date) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })

/** un titolo qualsiasi, anche non posseduto: prezzo, grafico e statistiche. «Compra» e «Vendi» segnano l'operazione, non mandano ordini */
export function StockPage() {
  const { symbol = '' } = useParams()
  // cambiando titolo si riparte da capo: fascia e punto toccato sono di quello di prima
  return <StockView key={symbol} symbol={symbol} />
}

function StockView({ symbol }: { symbol: string }) {
  const [range, setRange] = useState<StockRange>('1a')
  const [at, setAt] = useState<number | null>(null)
  const { quote, points, loading, error, reload } = useStock(symbol, range)
  const data = usePortfolio()
  const mine = data ? ownPosition(portfolio(data), symbol) : null
  // senza rete resta l'ultimo prezzo scaricato, se il titolo è tra i tuoi
  const price = quote ?? mine?.price ?? null
  const stats = quote?.stats
  const name = quote?.name ?? mine?.holding.name ?? ''
  const crypto = stats?.type === 'CRYPTOCURRENCY'
  const trend = price && points ? stockTrend(points, price, range) : null

  /** centesimi sempre, quattro cifre solo se il titolo vale meno di un euro (anche per le variazioni) */
  const money = (v: number) => {
    const digits = price && price.eur < 1 ? 4 : 2
    return `${v.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits })} €`
  }
  const point = trend && at !== null ? trend.points[Math.min(at, trend.points.length - 1)] : null
  const shown = point ? point[1] : price?.eur
  const diff = trend && shown !== undefined ? shown - trend.start : null
  const momentText = (seconds: number) => {
    const d = new Date(seconds * 1000)
    return range === '1g' || range === '1s' ? `${fullDate(toDay(d))}, ${hour(d)}` : fullDate(toDay(d))
  }
  const priceDay = price ? new Date(price.at) : null
  const isToday = priceDay !== null && toDay(priceDay) === today()
  const rangeText = range !== '1g' ? stockRanges.find((r) => r.value === range)!.long : crypto ? 'Ultime 24 ore' : isToday ? 'Oggi' : 'Ultima seduta'
  const about = [stats?.type && typeLabel(stats.type), stats?.exchange].filter(Boolean).join(' · ')
  const [whole, cents] = shown === undefined ? [] : money(shown).split(/(?=,)/)

  return (
    <Screen title={<span className="sr-only">{name || symbol}</span>} back="/investimenti">
      <div className="mb-4 flex items-start justify-between gap-4 px-1">
        <div className="min-w-0">
          <p className="text-xl leading-snug font-bold break-words">
            {symbol}
            {name && ` · ${name}`}
          </p>
          {about && <p className="text-base text-muted">{about}</p>}
        </div>
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-xl font-bold text-canvas">
          {(name || symbol).charAt(0).toUpperCase()}
        </span>
      </div>

      <div className="mb-3 min-h-28 px-1">
        {shown !== undefined && (
          <>
            <p className="leading-none font-extrabold tracking-[-0.035em] tabular-nums">
              <span className="text-[min(3.75rem,15vw)]">{whole}</span>
              <span className="text-[min(2rem,8vw)]">{cents}</span>
            </p>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-base">
              {diff !== null && trend && <Change diff={diff} part={diff / trend.start} money={money} />}
              <span className="text-muted">{point ? momentText(point[0]) : rangeText}</span>
            </p>
            {priceDay && price && (
              // mentre si tocca il grafico in alto c'è un prezzo di allora: questa riga parla di quello di adesso
              <p className={`text-sm text-muted ${point ? 'invisible' : ''}`}>
                Prezzo {isToday ? `di oggi alle ${hour(priceDay)}` : `del ${fullDate(toDay(priceDay))}, ${hour(priceDay)}`}
                {price.currency !== 'EUR' && ` · in borsa ${formatPrice(price.native, price.currency)}`}
              </p>
            )}
          </>
        )}
      </div>

      <div className="rounded-2xl bg-card lg:bg-transparent">
        {trend ? (
          <StockChart trend={trend} range={range} at={at} onAt={setAt} format={money} describe={(i) => `${momentText(trend.points[i][0])}: ${money(trend.points[i][1])}`} />
        ) : (
          <div className="grid h-64 place-items-center px-6 text-center" aria-live="polite">
            {error ? (
              <div>
                <p className="mb-3 text-base">{error}</p>
                <Button variant="secondary" onClick={reload}>
                  Riprova
                </Button>
              </div>
            ) : (
              <p className="text-base text-muted">{loading ? 'Carico il grafico…' : 'Per questo periodo non ci sono prezzi.'}</p>
            )}
          </div>
        )}
      </div>

      <div role="radiogroup" aria-label="Periodo del grafico" className="no-scrollbar -mx-4 mt-3 mb-6 flex overflow-x-auto px-3 lg:mx-0">
        {stockRanges.map((r) => (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={range === r.value}
            aria-label={r.long}
            onClick={() => {
              setRange(r.value)
              setAt(null)
            }}
            className={`min-h-11 min-w-11 flex-1 rounded-full px-2 text-base font-semibold whitespace-nowrap transition-colors ${range === r.value ? 'bg-card text-ink' : 'text-muted'}`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {trend && error && (
        <p role="status" className="mb-6 px-1 text-sm text-muted">
          {error}
        </p>
      )}

      {mine && !mine.closed && (
        <Section title="La tua parte">
          <RowLink to={`/investimenti/${mine.holding.id}`} detail={mine.cost > 0 ? `Guadagno ${gainText(mine.paper, mine.cost)}` : undefined} value={<strong className="text-ink">{eur(mine.value)}</strong>}>
            {mine.byQuantity ? `${quantityText(mine.quantity)} ${mine.quantity === 1 ? 'quota' : 'quote'}` : mine.holding.name}
          </RowLink>
        </Section>
      )}

      {stats && quote && <Stats stats={stats} price={quote.native} currency={quote.currency} />}

      {/* sempre in vista: lo spazio qui sotto lascia leggere l'ultima riga */}
      <div className="h-20" />
      <div className="edge-bottom fixed inset-x-0 bottom-0 z-20 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:left-66">
        <div className="mx-auto flex max-w-2xl gap-3 px-4 pt-2 lg:px-6">
          {/* una sigla che non si trova non si può comprare; un titolo già tuo sì, anche se adesso il prezzo non arriva */}
          {(mine || quote || !error) && (
            <ButtonLink variant="brand" className="flex-1" to={buyPath(symbol, name, stats?.type ?? '', mine)}>
              Compra
            </ButtonLink>
          )}
          {canSell(mine) && (
            // galleggia sulle righe che scorrono: senza vetro sotto, il grigio trasparente le lascerebbe vedere
            <div className="glass-strong flex flex-1 rounded-full">
              <ButtonLink variant="secondary" className="flex-1" to={`/investimenti/${mine.holding.id}/operazione?tipo=vendita`}>
                Vendi
              </ButtonLink>
            </div>
          )}
        </div>
      </div>
    </Screen>
  )
}

/** lo stesso titolo può stare in due investimenti: conta prima quello di cui hai delle quote */
function ownPosition({ open, closed }: { open: Position[]; closed: Position[] }, symbol: string): Position | null {
  const all = [...open, ...closed].filter((p) => p.holding.symbol === symbol)
  return all.find(canSell) ?? all[0] ?? null
}

const canSell = (p: Position | null): p is Position => p !== null && p.byQuantity && !p.closed && p.quantity > 0

function buyPath(symbol: string, name: string, type: string, mine: Position | null) {
  if (mine) return `/investimenti/${mine.holding.id}/operazione`
  return `/investimenti/nuovo?${new URLSearchParams({ simbolo: symbol, nome: name, tipo: type })}`
}

/** il triangolo dice la direzione anche a chi non distingue il verde dal rosso */
function Change({ diff, part, money }: { diff: number; part: number; money: (v: number) => string }) {
  const color = diff > 0 ? 'text-good-ink' : diff < 0 ? 'text-bad-ink' : ''
  return (
    <span className="font-semibold tabular-nums">
      {diff < 0 ? '−' : diff > 0 ? '+' : ''}
      {money(Math.abs(diff))}{' '}
      <span className={color}>
        <span aria-hidden="true">{diff > 0 ? '▲ ' : diff < 0 ? '▼ ' : ''}</span>
        {signedPct(part, 2)}
      </span>
    </span>
  )
}

function Stats({ stats, price, currency }: { stats: StockStats; price: number; currency: string }) {
  const say = (v: number) => formatPrice(v, currency)
  const rows: [label: ReactNode, value: number | null][] = [
    ['Chiusura precedente', stats.previous],
    ['Apertura', stats.open],
  ]
  return (
    <Section title="Statistiche chiave">
      {rows.map(([label, v], i) => v !== null && <Row key={i} trailing={<strong className="tabular-nums">{say(v)}</strong>}>{label}</Row>)}
      <Between title="Nella giornata" low={stats.dayLow} high={stats.dayHigh} price={price} say={say} />
      <Between title="Nell’ultimo anno" low={stats.yearLow} high={stats.yearHigh} price={price} say={say} />
      {stats.volume !== null && (
        <Row trailing={<strong className="tabular-nums">{stats.volume.toLocaleString('it-IT')}</strong>}>
          <Term word="volume" />
        </Row>
      )}
    </Section>
  )
}

/** minimo e massimo, con il pallino dove sta il prezzo di adesso */
function Between({ title, low, high, price, say }: { title: string; low: number | null; high: number | null; price: number; say: (v: number) => string }) {
  if (low === null || high === null || high <= low) return null
  const place = Math.min(1, Math.max(0, (price - low) / (high - low))) * 100
  return (
    <div className="px-4 py-3 text-base">
      <p className="font-semibold">{title}</p>
      <div aria-hidden="true" className="relative my-3 h-1.5 rounded-full bg-fill-strong">
        <span className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full bg-brand ring-2 ring-card" style={{ left: `${place}%` }} />
      </div>
      <p className="flex justify-between gap-3 tabular-nums">
        <span>
          <span className="text-muted">Minimo</span> <span className="whitespace-nowrap">{say(low)}</span>
        </span>
        <span className="text-right">
          <span className="text-muted">Massimo</span> <span className="whitespace-nowrap">{say(high)}</span>
        </span>
      </p>
    </div>
  )
}

import { useState } from 'react'
import { Link } from 'react-router'
import { RefreshCw, Search, TrendingUp, Wallet, X } from 'lucide-react'
import { AllocationBar, otherColor, series } from '../components/charts'
import { QuoteRow, todayChange } from '../components/widgets'
import { Term } from '../components/Term'
import { Button, ButtonLink, Change, Empty, ErrorMessage, Notice, TextLink, Widget } from '../components/ui'
import { setSetting, type HoldingKind } from '../lib/db'
import { daysBetween, today } from '../lib/dates'
import { portfolio, type Data } from '../lib/finance'
import { holdingKinds } from '../lib/labels'
import { refreshPrices, usePricesUpdatedAt, useQuotes } from '../lib/markets'
import { eur, pct } from '../lib/money'

/** colore fisso per tipo di investimento: il colore segue il tipo, non la posizione */
export function kindColor(kind: HoldingKind) {
  const i = (Object.keys(holdingKinds) as HoldingKind[]).indexOf(kind)
  return i < series.length ? series[i] : otherColor
}

/** Patrimonio → Investimenti: i tuoi investimenti con prezzi automatici e i mercati che segui */
export function InvestmentsView({ data }: { data: Data }) {
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [editingList, setEditingList] = useState(false)
  const updatedAt = usePricesUpdatedAt()
  const watch = useQuotes(data.settings.watchlist)
  const p = portfolio(data)
  const day = todayChange(data)
  const manualStale = p.list.filter((x) => !x.holding.symbol && daysBetween(x.holding.valueUpdatedAt, today()) > 30)

  const byKind = new Map<HoldingKind, number>()
  for (const x of p.list) byKind.set(x.holding.kind, (byKind.get(x.holding.kind) ?? 0) + x.holding.currentValue)
  const slices = (Object.keys(holdingKinds) as HoldingKind[])
    .filter((k) => (byKind.get(k) ?? 0) > 0)
    .map((k) => ({ key: k, label: holdingKinds[k].label.replace(/ \(.*\)/, ''), value: byKind.get(k)!, color: kindColor(k) }))

  async function refresh() {
    setRefreshing(true)
    setError('')
    try {
      await refreshPrices()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }

  async function unfollow(symbol: string) {
    await setSetting(
      'watchlist',
      data.settings.watchlist.filter((s) => s !== symbol),
    )
  }

  return (
    <>
      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card">
        <p className="min-w-0 flex-1">
          <span className="block text-base font-semibold">
            {updatedAt ? `Prezzi aggiornati alle ${new Date(updatedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : 'Prezzi di oggi'}
          </span>
          <span className="block text-sm text-muted">Da Yahoo Finance, fino a 15 minuti di ritardo. Puoi anche tirare giù la pagina.</span>
        </p>
        <Button size="sm" variant="secondary" onClick={refresh} busy={refreshing} className="shrink-0">
          {!refreshing && <RefreshCw className="size-5" aria-hidden="true" />}
          Aggiorna
        </Button>
      </div>
      {error && (
        <div className="mb-4">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
      <div className="gap-4 md:columns-2">
        {p.list.length === 0 ? (
          <Widget title="I tuoi investimenti" icon={Wallet}>
            <Empty emoji="🌱" title="Nessun investimento">
              ETF, azioni, BTP, crypto, conti deposito, fondo pensione… Collegali a una quotazione e il valore si aggiorna da solo.
            </Empty>
            <ButtonLink to="/investimenti/nuovo" className="w-full">
              Aggiungi il primo
            </ButtonLink>
            <Notice className="mt-4">Non sai da dove partire? Chiedi al consulente: «Ho 3.000 € da parte, come dovrei iniziare a investire?»</Notice>
          </Widget>
        ) : (
          <>
            <Widget title="Valore totale" icon={TrendingUp}>
              <p className="text-[2.5rem] leading-none font-bold tracking-tight tabular-nums">{eur(p.value, { round: true })}</p>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-base">
                <Change value={p.gain}>
                  {eur(p.gain, { round: true, sign: true })} ({pct(p.gainPct, 1)}) su {eur(p.invested, { round: true })} versati
                </Change>
                {day !== 0 && <Change value={day}>{eur(day, { round: true, sign: true })} oggi</Change>}
              </p>
              <div className="mt-4">
                <AllocationBar slices={slices} />
              </div>
              <p className="mt-3 text-sm text-muted">
                Guadagno prima delle tasse sulle <Term word="plusvalenze">plusvalenze</Term>.
              </p>
            </Widget>

            <Widget title="I tuoi investimenti" icon={Wallet} action={<TextLink to="/investimenti/nuovo">+ Aggiungi</TextLink>}>
              {manualStale.length > 0 && (
                <Notice tone="warn" className="mb-2">
                  {manualStale.length === 1 ? `${manualStale[0].holding.name} non è aggiornato` : `${manualStale.length} valori non sono aggiornati`} da più di un mese.
                  Collegali a una quotazione per aggiornarli da soli.
                </Notice>
              )}
              <div className="divide-y divide-line">
                {[...p.list]
                  .sort((a, b) => b.holding.currentValue - a.holding.currentValue)
                  .map((x) => (
                    <Link key={x.holding.id} to={`/investimenti/${x.holding.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-fill/60">
                      <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
                        {holdingKinds[x.holding.kind].emoji}
                        <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full ring-2 ring-white" style={{ background: kindColor(x.holding.kind) }} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold">{x.holding.name}</span>
                        <span className="block truncate text-sm text-muted">
                          {x.holding.symbol
                            ? `${x.holding.symbol}${x.holding.price ? ` · ${x.holding.price.toLocaleString('it-IT', { maximumFractionDigits: 2 })} €` : ''}`
                            : `${holdingKinds[x.holding.kind].label} · valore a mano`}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-base font-semibold tabular-nums">{eur(x.holding.currentValue, { round: true })}</span>
                        {x.holding.symbol && x.holding.priceChange !== undefined ? (
                          <Change value={x.holding.priceChange} className="block text-sm">
                            {pct(Math.abs(x.holding.priceChange), 2)} oggi
                          </Change>
                        ) : (
                          <Change value={x.gain} className="block text-sm">
                            {pct(Math.abs(x.gainPct), 1)}
                          </Change>
                        )}
                      </span>
                    </Link>
                  ))}
              </div>
            </Widget>
          </>
        )}

        <div id="mercati">
          <Widget
            title="Mercati"
            icon={TrendingUp}
            action={
              <button type="button" onClick={() => setEditingList(!editingList)} className="min-h-11 text-base font-semibold text-brand">
                {editingList ? 'Fatto' : 'Modifica'}
              </button>
            }
          >
            {watch.error && <p className="mb-2 text-sm text-warn-ink">{watch.error}</p>}
            <div className="divide-y divide-line">
              {data.settings.watchlist.map((s) =>
                editingList ? (
                  <div key={s} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <QuoteRow symbol={s} quote={watch.quotes.get(s)} />
                    </div>
                    <button type="button" onClick={() => unfollow(s)} aria-label={`Togli ${s}`} className="grid size-11 place-items-center rounded-full bg-bad-soft text-bad-ink">
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <QuoteRow key={s} symbol={s} quote={watch.quotes.get(s)} to={`/mercati/${encodeURIComponent(s)}`} />
                ),
              )}
            </div>
            <Link to="/mercati/cerca" className="mt-2 flex h-12 items-center justify-center gap-2 rounded-xl bg-fill text-base font-semibold hover:bg-fill-strong">
              <Search className="size-5" aria-hidden="true" />
              Cerca un titolo da seguire
            </Link>
          </Widget>
        </div>
      </div>
    </>
  )
}

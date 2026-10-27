import { useNavigate, useParams } from 'react-router'
import { MessageCircle, Plus, Star, StarOff } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { PriceChart } from '../components/PriceChart'
import { SymbolSearch } from '../components/SymbolSearch'
import { Button, ButtonLink, Card, Change, Stat } from '../components/ui'
import { setSetting } from '../lib/db'
import { formatPrice, guessKind, priceEur, typeLabels, useQuotes } from '../lib/markets'
import { pct } from '../lib/money'
import { useData } from '../lib/useData'

/** cerca un titolo e aggiungilo ai Mercati che segui */
export function MarketSearchPage() {
  const data = useData()
  const navigate = useNavigate()
  if (!data) return <Splash />
  return (
    <Screen title="Cerca un titolo" back="/patrimonio/investimenti">
      <SymbolSearch autoFocus onPick={(r) => navigate(`/mercati/${encodeURIComponent(r.symbol)}`)} />
    </Screen>
  )
}

/** scheda di un titolo: prezzo in tempo (quasi) reale, andamento, segui / aggiungi ai tuoi investimenti */
export function QuotePage() {
  const { symbol = '' } = useParams()
  const data = useData()
  const navigate = useNavigate()
  const { quotes, error, loading } = useQuotes([symbol])
  if (!data) return <Splash />
  const q = quotes.get(symbol)
  const following = data.settings.watchlist.includes(symbol)
  const owned = data.holdings.find((h) => h.symbol === symbol && !h.archived)
  const inEur = q ? priceEur(q) : null

  async function toggle() {
    const list = data!.settings.watchlist
    await setSetting('watchlist', following ? list.filter((s) => s !== symbol) : [...list, symbol])
  }

  return (
    <Screen title={q && !q.error ? q.name : symbol} back="/patrimonio/investimenti">
      {error && <p className="mb-3 text-sm text-warn-ink">{error}</p>}
      {!q && loading && <p className="py-10 text-center text-muted">Carico il prezzo…</p>}
      {q?.error && <p className="py-10 text-center text-muted">Titolo non trovato.</p>}
      {q && !q.error && (
        <>
          <p className="text-sm text-muted">
            {symbol} · {typeLabels[q.type] ?? q.type}
            {q.exchange ? ` · ${q.exchange}` : ''}
          </p>
          <p className="mt-1 text-[2.5rem] leading-tight font-bold tracking-tight tabular-nums">{formatPrice(q)}</p>
          <p className="text-sm">
            <Change value={q.changePct}>{pct(Math.abs(q.changePct), 2)} oggi</Change>
            {q.time && (
              <span className="text-muted">
                {' '}
                · aggiornato {new Date(q.time).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </p>
          {inEur !== null && q.currency !== 'EUR' && q.type !== 'INDEX' && q.type !== 'CURRENCY' && (
            <p className="mt-0.5 text-sm text-muted">≈ {inEur.toLocaleString('it-IT', { maximumFractionDigits: 2 })} € al cambio di oggi</p>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={toggle}>
              {following ? <StarOff className="size-4" aria-hidden="true" /> : <Star className="size-4" aria-hidden="true" />}
              {following ? 'Non seguire' : 'Segui'}
            </Button>
            {owned ? (
              <ButtonLink to={`/investimenti/${owned.id}`}>Il tuo investimento</ButtonLink>
            ) : q.type !== 'INDEX' && q.type !== 'CURRENCY' ? (
              <Button
                onClick={() =>
                  navigate(`/investimenti/nuovo?${new URLSearchParams({ simbolo: symbol, nome: q.name, tipo: guessKind(q.type) })}`)
                }
              >
                <Plus className="size-4" aria-hidden="true" />
                Ce l’ho
              </Button>
            ) : (
              <span />
            )}
          </div>

          <Card className="mt-4 p-4">
            <PriceChart symbol={symbol} type={q.type} />
          </Card>

          <Card className="mt-4 grid grid-cols-2 gap-3 p-4">
            <Stat label="Valuta" value={q.currency || '—'} />
            <Stat label="Tipo" value={typeLabels[q.type] ?? q.type} />
          </Card>

          <ButtonLink
            to={`/chat?q=${encodeURIComponent(`Cosa ne pensi di ${q.name} (${symbol}) per la mia situazione? Spiegami rischi e costi.`)}`}
            variant="secondary"
            className="mt-4 w-full"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            Chiedi al consulente
          </ButtonLink>
          <p className="mt-3 text-sm text-muted">
            Dati Yahoo Finance, di solito con 15 minuti di ritardo. Solo informazione: non è un consiglio di acquisto.
          </p>
        </>
      )}
    </Screen>
  )
}

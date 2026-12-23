import { useParams } from 'react-router'
import { Pencil, Plus } from 'lucide-react'
import { Gain, PricesLine, quantityText, sourceText, tradeLabel, TrendCard } from '../../components/invest'
import { HeaderLink, Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { SwipeRow } from '../../components/SwipeRow'
import { Term } from '../../components/Term'
import { ButtonLink, Disclosure, Empty, Row, RowLink, Section, TextLink, Widget } from '../../components/ui'
import { fullDate } from '../../lib/dates'
import type { Holding, Trade } from '../../lib/db'
import { holdingKinds, tradeKinds } from '../../lib/labels'
import { formatPrice, stockPath, useFreshPrices, usePortfolio, usePricesState } from '../../lib/markets'
import { eur } from '../../lib/money'
import { removeTrade, removeValuation } from '../../lib/ops'
import { isOld, portfolio } from '../../lib/portfolio'

/** la scheda di un investimento: quanto vale, quanto ci hai guadagnato e tutte le operazioni */
export function HoldingPage() {
  const { id = '' } = useParams()
  useFreshPrices()
  const data = usePortfolio()
  const { missing } = usePricesState()
  if (!data) return <Splash />
  const all = portfolio(data)
  const p = [...all.open, ...all.closed].find((x) => x.holding.id === id)
  if (!p) {
    return (
      <Screen title="Investimento" back="/investimenti">
        <Empty emoji="🔎" title="Questo investimento non c’è più" />
      </Screen>
    )
  }
  const h = p.holding
  const own = {
    ...data,
    holdings: data.holdings.filter((x) => x.id === id),
    trades: data.trades.filter((t) => t.holdingId === id),
    valuations: data.valuations.filter((v) => v.holdingId === id),
  }
  const values = own.valuations.filter((v) => !isOld(v)).sort((a, b) => b.date.localeCompare(a.date))
  const foreign = p.price && p.price.currency !== 'EUR'
  return (
    <Screen
      title={h.name}
      back="/investimenti"
      right={
        <HeaderLink to={`/investimenti/${id}/modifica`} label="Modifica">
          <Pencil className="size-5" strokeWidth={1.8} />
        </HeaderLink>
      }
    >
      <section className="hero-surface mb-4 rounded-3xl p-5 pt-6">
        <p className="text-base text-white/85">{[holdingKinds[h.kind].label, h.symbol].filter(Boolean).join(' · ')}</p>
        <p className="mt-1 text-[min(3.75rem,15vw)] leading-[0.95] font-extrabold tracking-[-0.035em] tabular-nums">{eur(p.value, { round: p.value >= 1000000 })}</p>
        <p className="mt-3 text-base text-white/85">{sourceText(p)}</p>
      </section>
      <PricesLine />
      {h.symbol && missing.includes(h.symbol) && (
        <p className="mb-4 px-1 text-base text-muted">Il prezzo di {h.symbol} non si trova: scrivi il valore a mano o cerca un’altra sigla in «Modifica».</p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3">
        <ButtonLink to={`/investimenti/${id}/operazione`}>
          <Plus className="size-5" aria-hidden="true" /> Operazione
        </ButtonLink>
        <ButtonLink to={`/investimenti/${id}/valore`} variant="secondary">
          Scrivi il valore
        </ButtonLink>
      </div>

      <Section title="Quanto ci hai guadagnato">
        {!p.closed && (
          <>
            <Row trailing={<strong className="tabular-nums">{eur(p.cost)}</strong>}>Versati</Row>
            <Row trailing={<Gain cents={p.paper} base={p.cost} />}>
              <Term word="carta" />
            </Row>
          </>
        )}
        {p.realized !== 0 && (
          <Row trailing={<Gain cents={p.realized} />}>
            <Term word="realizzato" />
          </Row>
        )}
        {p.income !== 0 && <Row trailing={<Gain cents={p.income} />}>Dividendi e cedole</Row>}
        {p.costs !== 0 && <Row trailing={<Gain cents={-p.costs} />}>Spese</Row>}
        {(p.realized !== 0 || p.income !== 0 || p.costs !== 0) && (
          <Row
            trailing={
              <strong>
                <Gain cents={p.total} />
              </strong>
            }
          >
            <strong>In tutto</strong>
          </Row>
        )}
      </Section>

      {p.byQuantity && !p.closed && (
        <Section title="Quote">
          <Row trailing={<strong className="tabular-nums">{quantityText(p.quantity)}</strong>}>Ne hai</Row>
          {p.average !== null && (
            <Row trailing={<strong className="tabular-nums">{formatPrice(p.average)}</strong>}>
              <Term word="carico" />
            </Row>
          )}
          {p.price && (
            <RowLink to={stockPath(p.price.symbol)} detail={foreign ? formatPrice(p.price.native, p.price.currency) : 'Grafico e statistiche'} value={<strong className="text-ink">{formatPrice(p.price.eur)}</strong>}>
              Ultimo prezzo
            </RowLink>
          )}
        </Section>
      )}

      <TrendCard data={own} positions={[p]} />

      <Widget title="Operazioni" flush>
        {p.trades.length === 0 ? (
          <p className="p-4 text-base text-muted">Ancora nessuna.</p>
        ) : (
          <div className="divide-y divide-line">
            {p.trades.map((t) => (
              <TradeRow key={t.id} t={t} h={h} />
            ))}
          </div>
        )}
      </Widget>

      {values.length > 0 && (
        <div className="mb-6 overflow-hidden rounded-2xl bg-card">
          <Disclosure summary="Valori scritti a mano" detail={`${values.length}`}>
            <div className="-mx-4 divide-y divide-line">
              {values.map((v) => (
                <SwipeRow key={v.id} label={`valore del ${fullDate(v.date)}`} onDelete={() => removeValuation(v)}>
                  <Row trailing={<strong className="tabular-nums">{eur(v.value)}</strong>}>{fullDate(v.date)}</Row>
                </SwipeRow>
              ))}
            </div>
          </Disclosure>
        </div>
      )}
      {h.note && (
        <Widget title="Nota" action={<TextLink to={`/investimenti/${id}/modifica`}>Modifica</TextLink>}>
          <p className="text-base whitespace-pre-line">{h.note}</p>
        </Widget>
      )}
    </Screen>
  )
}

function TradeRow({ t, h }: { t: Trade; h: Holding }) {
  const title = tradeLabel(t.kind, h)
  // le commissioni si vedono a parte: l'importo è quello scritto da te
  const detail = [fullDate(t.date), t.quantity ? `${quantityText(t.quantity)} quote` : '', t.fee ? `${eur(t.fee)} di commissioni` : '', t.note ?? ''].filter(Boolean).join(' · ')
  const icon = tradeKinds[t.kind].emoji
  // quelle che arrivano dalla vecchia versione stanno tra i movimenti: qui si vedono e basta
  if (isOld(t)) {
    return (
      <Row icon={icon} detail={detail} trailing={<span className="text-muted tabular-nums">{eur(t.amount)}</span>}>
        {title}
      </Row>
    )
  }
  return (
    <SwipeRow label={`${title} del ${fullDate(t.date)}`} onDelete={() => removeTrade(t)}>
      <RowLink to={`/investimenti/${h.id}/operazione/${t.id}`} icon={icon} detail={detail} value={eur(t.amount)}>
        {title}
      </RowLink>
    </SwipeRow>
  )
}


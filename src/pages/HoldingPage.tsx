import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { Pencil, Repeat } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { TxRow } from '../components/TxRow'
import { LineChart } from '../components/charts'
import { Button, ButtonLink, Card, Change, MoneyField, SectionTitle, Stat } from '../components/ui'
import { PriceChart } from '../components/PriceChart'
import { fullDate, shortDate } from '../lib/dates'
import { holdingStats, interestYear } from '../lib/finance'
import { frequencyLabel, holdingKinds } from '../lib/labels'
import { centsToInput, eur, parseAmount, pct } from '../lib/money'
import { refreshPrices } from '../lib/markets'
import { updateHoldingValue } from '../lib/ops'
import { useData } from '../lib/useData'

export function HoldingPage() {
  const { id } = useParams()
  const data = useData()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  if (!data) return <Splash />
  const h = data.holdings.find((x) => x.id === id)
  if (!h) return <Navigate to="/patrimonio/investimenti" replace />
  const s = holdingStats(data, h)
  const interest = interestYear(h)
  const points = data.valuations.filter((v) => v.holdingId === h.id).map((v) => ({ label: shortDate(v.date), value: v.value }))
  const txs = data.transactions.filter((t) => t.holdingId === h.id)
  const pacs = data.recurring.filter((r) => r.active && r.holdingId === h.id)

  async function saveValue() {
    const cents = parseAmount(value)
    if (cents === null || !h) return
    await updateHoldingValue(h.id, cents)
    setEditing(false)
  }

  return (
    <Screen
      title={h.name}
      back="/patrimonio/investimenti"
      right={
        <HeaderLink to={`/investimenti/${h.id}/modifica`} label="Modifica">
          <Pencil className="size-5" strokeWidth={1.8} />
        </HeaderLink>
      }
    >
      <p className="text-sm text-muted">
        {holdingKinds[h.kind].emoji} {holdingKinds[h.kind].label}
        {h.symbol ? ` · ${h.symbol}` : h.ticker ? ` · ${h.ticker}` : ''}
      </p>
      <p className="mt-1 text-[2.5rem] leading-tight font-bold tracking-tight tabular-nums">{eur(h.currentValue)}</p>
      <p className="text-sm">
        <Change value={s.gain}>
          {eur(s.gain, { sign: true })} ({pct(s.gainPct, 1)}) in totale
        </Change>
      </p>
      {h.symbol && h.price ? (
        <p className="mt-0.5 text-sm text-muted">
          {h.quantity ?? 0} quote × {h.price.toLocaleString('it-IT', { maximumFractionDigits: 2 })} €
          {h.priceChange !== undefined && (
            <>
              {' · '}
              <Change value={h.priceChange}>{pct(Math.abs(h.priceChange), 2)} oggi</Change>
            </>
          )}
          {h.priceAt && ` · ${new Date(h.priceAt).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
        </p>
      ) : (
        <p className="mt-0.5 text-sm text-muted">Valore aggiornato al {fullDate(h.valueUpdatedAt)}</p>
      )}

      {h.symbol ? (
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Button size="sm" variant="secondary" onClick={() => refreshPrices().catch(() => {})}>
            Aggiorna
          </Button>
          <ButtonLink size="sm" to={`/nuovo?tipo=investimento&investimento=${h.id}`}>
            Compra
          </ButtonLink>
          <ButtonLink size="sm" variant="secondary" to={`/nuovo?tipo=disinvestimento&investimento=${h.id}`}>
            Vendi
          </ButtonLink>
        </div>
      ) : editing ? (
        <Card className="mt-4 space-y-3 p-4">
          <MoneyField label="Valore di oggi" value={value} onChange={(e) => setValue(e.target.value)} autoFocus hint="Lo trovi nell’app della banca o del broker." />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setEditing(false)} className="flex-1">
              Annulla
            </Button>
            <Button onClick={saveValue} className="flex-1">
              Salva
            </Button>
          </div>
        </Card>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Button
            size="sm"
            onClick={() => {
              setValue(centsToInput(h.currentValue))
              setEditing(true)
            }}
          >
            Aggiorna valore
          </Button>
          <ButtonLink size="sm" variant="secondary" to={`/nuovo?tipo=investimento&investimento=${h.id}`}>
            Compra
          </ButtonLink>
          <ButtonLink size="sm" variant="secondary" to={`/nuovo?tipo=disinvestimento&investimento=${h.id}`}>
            Vendi
          </ButtonLink>
        </div>
      )}

      {h.symbol && (
        <>
          <SectionTitle>Andamento del titolo</SectionTitle>
          <Card className="p-4">
            <PriceChart symbol={h.symbol} type={h.kind === 'crypto' ? 'CRYPTOCURRENCY' : 'ETF'} />
          </Card>
        </>
      )}

      {points.length >= 2 && (
        <>
          <SectionTitle>Il valore del tuo investimento</SectionTitle>
          <Card className="p-4">
            <LineChart points={points} label={`Valore di ${h.name}`} />
          </Card>
        </>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Stat label="Versati" value={eur(s.invested)} />
        <Stat label="Tasse se vendi oggi" value={eur(Math.max(0, s.gain) * (h.kind === 'titoli_stato' ? 0.125 : h.kind === 'previdenza' ? 0.15 : 0.26))} detail="stima" />
      </div>

      {interest && (
        <>
          <SectionTitle>Quanto rende in un anno</SectionTitle>
          <Card className="p-4">
            <p className="text-2xl font-bold tabular-nums">{eur(interest.net)} netti</p>
            <p className="mt-1 text-base text-muted">circa {eur(interest.monthly)} al mese, al {h.rate!.toLocaleString('it-IT')}% lordo su {eur(h.currentValue)}</p>
            <ul className="mt-3 space-y-1 text-base">
              <li className="flex justify-between gap-3">
                <span>Interessi lordi</span>
                <span className="tabular-nums">{eur(interest.gross)}</span>
              </li>
              <li className="flex justify-between gap-3 text-muted">
                <span>Tasse ({Math.round(interest.taxRate * 100)}%)</span>
                <span className="tabular-nums">−{eur(interest.tax)}</span>
              </li>
              <li className="flex justify-between gap-3 text-muted">
                <span>Imposta di bollo (0,2%)</span>
                <span className="tabular-nums">−{eur(interest.stamp)}</span>
              </li>
            </ul>
            <p className="mt-3 text-sm text-muted">
              Stima a tasso fermo per un anno, senza nuovi versamenti. Se il tasso cambia o ritiri i soldi prima, cambia anche il risultato.
            </p>
          </Card>
        </>
      )}

      <SectionTitle>Piano di accumulo (PAC)</SectionTitle>
      {pacs.length ? (
        pacs.map((r) => (
          <Link key={r.id} to={`/impostazioni/ricorrenti/${r.id}`} className="flex items-center gap-3 rounded-2xl border border-line p-3 active:bg-fill">
            <Repeat className="size-5 text-brand" aria-hidden="true" />
            <span className="flex-1 text-base">
              <strong>{eur(r.amount)}</strong> {frequencyLabel(r).toLowerCase()} · prossimo {shortDate(r.nextDate)}
            </span>
          </Link>
        ))
      ) : (
        <Link
          to={`/impostazioni/ricorrenti/nuovo?tipo=investimento&investimento=${h.id}`}
          className="block rounded-2xl border border-dashed border-line p-4 text-sm text-muted active:bg-fill"
        >
          Versi ogni mese? Imposta un PAC e verrà registrato da solo →
        </Link>
      )}

      {h.note && (
        <>
          <SectionTitle>Note</SectionTitle>
          <p className="text-base whitespace-pre-line">{h.note}</p>
        </>
      )}

      <SectionTitle>Movimenti</SectionTitle>
      {txs.length ? txs.map((t) => <TxRow key={t.id} data={data} tx={t} />) : <p className="text-sm text-muted">Nessun acquisto o vendita registrati.</p>}
    </Screen>
  )
}

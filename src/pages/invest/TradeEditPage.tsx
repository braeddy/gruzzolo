import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { quantityText, quantityToInput, tradeLabel } from '../../components/invest'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, Chip, ErrorMessage, MoneyField, SaveButton, TextField, Toggle } from '../../components/ui'
import { useQuantity } from '../../components/useQuantity'
import { today } from '../../lib/dates'
import { db, type Holding, type HoldingKind, type Trade, type TradeKind } from '../../lib/db'
import { loadPortfolio } from '../../lib/markets'
import { centsToInput, parseAmount } from '../../lib/money'
import { removeTrade, saveTrade } from '../../lib/ops'
import { quantityOn, usesQuantity } from '../../lib/portfolio'

/** solo le operazioni che hanno senso per quel tipo di investimento */
function kindsFor(kind: HoldingKind): TradeKind[] {
  if (kind === 'etf' || kind === 'azioni' || kind === 'fondi') return ['acquisto', 'vendita', 'dividendo', 'commissione']
  if (kind === 'oro' || kind === 'previdenza') return ['acquisto', 'vendita', 'commissione']
  if (kind === 'altro') return ['acquisto', 'vendita', 'dividendo', 'cedola', 'commissione']
  return ['acquisto', 'vendita', 'cedola', 'commissione']
}

export function TradeEditPage() {
  const { id = '', tid } = useParams()
  const navigate = useNavigate()
  const [asked] = useSearchParams()
  const [holding, setHolding] = useState<Holding | null>()
  const [trades, setTrades] = useState<Trade[]>([])
  const [before, setBefore] = useState<Trade>()
  const [kind, setKind] = useState<TradeKind>(asked.get('tipo') === 'vendita' ? 'vendita' : 'acquisto')
  const [amount, setAmount] = useState('')
  const [fee, setFee] = useState('')
  const [date, setDate] = useState(today())
  const [all, setAll] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const cents = parseAmount(amount)
  // le quote si calcolano solo per gli acquisti: quando vendi le sai già
  const { q, setTyped: setQuantity, field: quantityField } = useQuantity({
    symbol: kind === 'acquisto' && holding && usesQuantity(holding) ? holding.symbol : undefined,
    date,
    cents,
  })

  useEffect(() => {
    let alive = true
    // loadPortfolio conta anche le operazioni della vecchia versione: le quote possedute devono essere quelle vere
    Promise.all([db.holdings.get(id), loadPortfolio(), tid ? db.trades.get(tid) : undefined]).then(([h, data, t]) => {
      if (!alive) return
      setTrades(data.trades.filter((x) => x.holdingId === id))
      if (t) {
        setBefore(t)
        setKind(t.kind)
        setQuantity(t.quantity ? quantityToInput(t.quantity) : null)
        setAmount(centsToInput(t.amount))
        setFee(centsToInput(t.fee ?? 0))
        setDate(t.date)
        setAll(Boolean(t.all))
        setNote(t.note ?? '')
      }
      setHolding(h ?? null)
    })
    return () => {
      alive = false
    }
  }, [id, tid, setQuantity])

  if (holding === undefined) return <Splash />
  const back = `/investimenti/${id}`
  if (!holding || (tid && !before)) {
    return (
      <Screen title="Operazione" back={back}>
        <ErrorMessage>Questa operazione non c’è più.</ErrorMessage>
      </Screen>
    )
  }

  const moves = kind === 'acquisto' || kind === 'vendita'
  const withQuantity = moves && usesQuantity(holding)
  const owned = date ? quantityOn(trades, date, tid) : 0
  const kinds = kindsFor(holding.kind)
  const shownKinds = kinds.includes(kind) ? kinds : [...kinds, kind]
  const amountLabel = kind === 'acquisto' ? 'Quanto hai pagato in tutto' : kind === 'commissione' ? 'Quanto hai speso' : 'Quanto hai ricevuto'

  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!date || date > today()) return setError('La data non può essere nel futuro.')
    if (withQuantity && !q) return setError(`Scrivi quante quote hai ${kind === 'vendita' ? 'venduto' : 'comprato'}.`)
    if (withQuantity && kind === 'vendita' && q! > owned + 1e-9) {
      return setError(owned > 0 ? `In quella data avevi ${quantityText(owned)} quote: non puoi venderne di più.` : 'In quella data non avevi quote da vendere.')
    }
    // 0 € va bene solo per quote ricevute gratis o vendute a zero, e va scritto: un campo vuoto è una dimenticanza
    if (cents === null || (!withQuantity && cents === 0)) return setError('Scrivi l’importo.')
    const costs = fee.trim() && kind !== 'commissione' ? parseAmount(fee) : 0
    if (costs === null) return setError('Le commissioni non sono scritte bene.')
    setBusy(true)
    await saveTrade({
      id: tid,
      holdingId: id,
      kind,
      date,
      amount: cents,
      quantity: withQuantity ? q! : undefined,
      fee: costs || undefined,
      all: kind === 'vendita' && !withQuantity && all ? true : undefined,
      note: note.trim() || undefined,
    })
    navigate(-1)
  }

  async function remove() {
    if (before) await removeTrade(before)
    navigate(-1)
  }

  return (
    <Screen title={tid ? 'Modifica operazione' : 'Nuova operazione'} back={back} right={<SaveButton form="operazione" busy={busy} />}>
      <form id="operazione" onSubmit={save} className="space-y-5">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Che operazione è">
          {shownKinds.map((k) => (
            <Chip key={k} active={k === kind} onClick={() => setKind(k)}>
              {tradeLabel(k, holding)}
            </Chip>
          ))}
        </div>
        <MoneyField label={amountLabel} value={amount} onChange={(e) => setAmount(e.target.value)} />
        {withQuantity && (
          <div>
            <TextField {...quantityField} />
            {kind === 'vendita' && owned > 0 && (
              <button type="button" onClick={() => setQuantity(quantityToInput(owned))} className="mt-1 min-h-11 px-1 text-base font-semibold text-brand-ink">
                Tutte: {quantityText(owned)}
              </button>
            )}
          </div>
        )}
        {kind === 'vendita' && !withQuantity && (
          <div className="rounded-2xl bg-card px-4 py-2">
            <Toggle checked={all} onChange={setAll} label={holding.kind === 'deposito' || holding.kind === 'previdenza' ? 'Ho prelevato tutto' : 'Ho venduto tutto'} />
          </div>
        )}
        <div className={kind === 'commissione' ? '' : 'grid grid-cols-2 gap-3'}>
          {kind !== 'commissione' && <MoneyField label="Commissioni" value={fee} onChange={(e) => setFee(e.target.value)} />}
          <TextField label="Data" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <TextField label="Nota" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Facoltativa" autoComplete="off" />
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {tid && (
          <Button variant="danger" className="w-full" onClick={remove}>
            Elimina operazione
          </Button>
        )}
      </form>
    </Screen>
  )
}

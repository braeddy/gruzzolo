import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { X } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { SymbolSearch } from '../../components/SymbolSearch'
import { Button, Chip, ErrorMessage, MoneyField, SaveButton, TextArea, TextField, Toggle } from '../../components/ui'
import { useQuantity } from '../../components/useQuantity'
import { today } from '../../lib/dates'
import { db, type Holding, type HoldingKind } from '../../lib/db'
import { holdingKinds } from '../../lib/labels'
import { guessKind, refreshAfterSave, type FoundSymbol } from '../../lib/markets'
import { parseAmount } from '../../lib/money'
import { createHolding, removeHolding } from '../../lib/ops'
import { quotedByDefault, usesQuantity } from '../../lib/portfolio'

/** un investimento nuovo (con il primo acquisto) o i dati di uno che c'è già */
export function HoldingEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  // «Compra» nella pagina di un titolo: il modulo si apre già con quello
  const [asked] = useSearchParams()
  const [before, setBefore] = useState<Holding | null>(null)
  const [loaded, setLoaded] = useState(!id)
  /** con le quote già scritte nelle operazioni non si può più passare a «senza quote»: i conti cambierebbero sotto mano */
  const [fixedMode, setFixedMode] = useState(false)
  const [symbol, setSymbol] = useState(asked.get('simbolo') ?? '')
  const [kind, setKind] = useState<HoldingKind>(symbol ? guessKind(asked.get('tipo') ?? '') : 'etf')
  const [name, setName] = useState(asked.get('nome') ?? '')
  const [byQuantity, setByQuantity] = useState(true)
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState('')
  const [fee, setFee] = useState('')
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const chosen = useRef<HTMLDivElement>(null)
  const paid = parseAmount(amount)
  const { q, field: quantityField } = useQuantity({ symbol: !id && byQuantity ? symbol : undefined, date, cents: paid })

  useEffect(() => {
    if (!id) return
    let alive = true
    Promise.all([db.holdings.get(id), db.trades.where('holdingId').equals(id).count()]).then(([h, count]) => {
      if (!alive) return
      if (h) {
        setBefore(h)
        setSymbol(h.symbol ?? '')
        setKind(h.kind)
        setName(h.name)
        setByQuantity(usesQuantity(h))
        setNote(h.note ?? '')
        setFixedMode(count > 0)
      }
      setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [id])

  if (!loaded) return <Splash />

  function pickKind(k: HoldingKind) {
    setKind(k)
    if (!symbol && !fixedMode) setByQuantity(quotedByDefault(k))
  }

  function pickSymbol(s: FoundSymbol) {
    setSymbol(s.symbol)
    setKind(guessKind(s.type))
    setByQuantity(true)
    if (!name.trim() || !before) setName(s.name)
    setError('')
    // l'elenco dei risultati sparisce e la pagina si accorcia: si riparte dal titolo scelto, non da un punto a caso
    requestAnimationFrame(() => chosen.current?.scrollIntoView({ block: 'nearest' }))
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!name.trim()) return setError('Scrivi il nome.')
    const input = { name: name.trim(), kind, byQuantity, symbol: symbol || undefined, note: note.trim() || undefined }
    if (id) {
      setBusy(true)
      await db.holdings.update(id, input)
      refreshAfterSave()
      navigate(-1)
      return
    }
    const wantsFirst = Boolean(quantityField.value.trim() || amount.trim())
    if (wantsFirst) {
      if (byQuantity && !q) return setError('Scrivi quante quote hai comprato.')
      if (paid === null || (!byQuantity && !paid)) return setError('Scrivi quanto hai pagato in tutto.')
      if (fee.trim() && parseAmount(fee) === null) return setError('Le commissioni non sono scritte bene.')
      if (!date || date > today()) return setError('La data non può essere nel futuro.')
    }
    setBusy(true)
    const h = await createHolding(
      input,
      wantsFirst ? { date, amount: paid ?? 0, quantity: byQuantity ? (q ?? undefined) : undefined, fee: parseAmount(fee) || undefined } : undefined,
    )
    refreshAfterSave()
    navigate(`/investimenti/${h.id}`, { replace: true })
  }

  async function remove() {
    if (!before) return
    await removeHolding(before)
    navigate('/investimenti', { replace: true })
  }

  return (
    <Screen title={id ? 'Modifica investimento' : 'Nuovo investimento'} back={id ? `/investimenti/${id}` : '/investimenti'} right={<SaveButton form="investimento" busy={busy} />}>
      <form id="investimento" onSubmit={save} className="space-y-5">
        {symbol ? (
          <div ref={chosen} className="flex min-h-14 scroll-mt-24 items-center gap-3 rounded-2xl bg-brand-soft py-2 pr-1.5 pl-4">
            <p className="min-w-0 flex-1 text-base">
              Prezzo automatico di <strong>{symbol}</strong>
            </p>
            <button type="button" aria-label="Togli il prezzo automatico" onClick={() => setSymbol('')} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-fill/60">
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          // senza quote un prezzo non si può usare: la ricerca c'è solo se si contano
          (byQuantity || !fixedMode) && <SymbolSearch onPick={pickSymbol} />
        )}
        <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. BTP 2030, Conto deposito" autoComplete="off" />
        <div>
          <p className="mb-1.5 text-base font-semibold">Che cos’è</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(holdingKinds) as HoldingKind[]).map((k) => (
              <Chip key={k} active={k === kind} onClick={() => pickKind(k)}>
                <span aria-hidden="true">{holdingKinds[k].emoji}</span> {holdingKinds[k].label}
              </Chip>
            ))}
          </div>
        </div>
        {!symbol && !fixedMode && (
          <div className="rounded-2xl bg-card px-4 py-2">
            <Toggle checked={byQuantity} onChange={setByQuantity} label="Conta le quote" hint="Spento, segni solo quanto versi e quanto vale." />
          </div>
        )}
        {!id && (
          <fieldset className="space-y-4">
            <legend className="mb-3 text-lg font-bold">{byQuantity ? 'Primo acquisto' : 'Primo versamento'}</legend>
            <MoneyField label="Quanto hai pagato in tutto" value={amount} onChange={(e) => setAmount(e.target.value)} />
            {byQuantity && <TextField {...quantityField} />}
            <div className="grid grid-cols-2 gap-3">
              <MoneyField label="Commissioni" value={fee} onChange={(e) => setFee(e.target.value)} />
              <TextField label="Data" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </fieldset>
        )}
        {id && <TextArea label="Nota" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {id && before && (
          <Button variant="danger" className="w-full" onClick={remove}>
            Elimina investimento
          </Button>
        )}
      </form>
    </Screen>
  )
}

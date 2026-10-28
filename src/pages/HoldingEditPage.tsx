import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Link2, X } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { SymbolSearch } from '../components/SymbolSearch'
import { Button, ErrorMessage, MoneyField, SelectField, TextArea, TextField } from '../components/ui'
import { db, type HoldingKind } from '../lib/db'
import { holdingKinds } from '../lib/labels'
import { fetchQuotes, guessKind, priceEur } from '../lib/markets'
import { centsToInput, eur, parseAmount } from '../lib/money'
import { createHolding, removeHolding, updateHoldingValue } from '../lib/ops'
import { useData } from '../lib/useData'

/** numero con decimali scritto all'italiana ("12,5") */
function parseQuantity(s: string) {
  const n = Number(s.trim().replace(/\./g, '').replace(',', '.'))
  return s.trim() && Number.isFinite(n) && n >= 0 ? n : null
}

export function HoldingEditPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const data = useData()
  const [loaded, setLoaded] = useState(!id)
  const [name, setName] = useState(params.get('nome') ?? '')
  const [kind, setKind] = useState<HoldingKind>((params.get('tipo') as HoldingKind) || 'etf')
  const [rate, setRate] = useState('')
  const withRate = kind === 'deposito' || kind === 'obbligazioni' || kind === 'titoli_stato'
  const [symbol, setSymbol] = useState(params.get('simbolo') ?? '')
  const [searching, setSearching] = useState(false)
  const [price, setPrice] = useState<number | null>(null)
  const [quantity, setQuantity] = useState('')
  const [invested, setInvested] = useState('')
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!data || loaded) return
    const h = data.holdings.find((x) => x.id === id)
    if (h) {
      setName(h.name)
      setKind(h.kind)
      setRate(h.rate ? String(h.rate).replace('.', ',') : '')
      setSymbol(h.symbol ?? '')
      setQuantity(h.quantity !== undefined ? String(h.quantity).replace('.', ',') : '')
      setInvested(centsToInput(h.initialInvested))
      setValue(centsToInput(h.currentValue))
      setNote(h.note ?? '')
    }
    setLoaded(true)
  }, [data, id, loaded])

  // prezzo attuale del titolo scelto, per calcolare il valore
  useEffect(() => {
    setPrice(null)
    if (!symbol) return
    let alive = true
    fetchQuotes([symbol])
      .then((m) => {
        const q = m.get(symbol)
        if (alive && q && !q.error) setPrice(priceEur(q))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [symbol])

  if (!data || !loaded) return <Splash />
  const qty = parseQuantity(quantity)
  const autoValue = symbol && qty !== null && price ? Math.round(qty * price * 100) : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    const inv = parseAmount(invested) ?? 0
    // il tasso serve solo dove ha senso (conti deposito, obbligazioni, titoli di Stato)
    const tasso = withRate ? Number(rate.replace(',', '.')) || undefined : undefined
    const val = autoValue ?? (value.trim() ? parseAmount(value) : inv)
    if (!name.trim()) return setError('Dai un nome all’investimento.')
    if (symbol && qty === null) return setError('Scrivi quante quote o azioni hai (anche con la virgola, es. 3,25).')
    if (val === null) return setError('Il valore attuale non è un numero valido.')
    const priceFields = symbol ? { symbol, quantity: qty ?? undefined, price: price ?? undefined } : { symbol: undefined, quantity: undefined, price: undefined, priceChange: undefined }
    if (id) {
      const before = await db.holdings.get(id)
      await db.holdings.update(id, { name: name.trim(), kind, initialInvested: inv, note: note.trim(), rate: tasso, ...priceFields })
      if (before && before.currentValue !== val) await updateHoldingValue(id, val)
      navigate(-1)
    } else {
      const h = await createHolding({ name: name.trim(), kind, initialInvested: inv, currentValue: val, note: note.trim(), rate: tasso, ...priceFields })
      navigate(`/investimenti/${h.id}`, { replace: true })
    }
  }

  async function remove() {
    if (!id || !confirm('Eliminare questo investimento? Se ha movimenti verrà solo nascosto.')) return
    await removeHolding(id)
    navigate('/patrimonio/investimenti', { replace: true })
  }

  return (
    <Screen title={id ? 'Modifica investimento' : 'Nuovo investimento'} back="/patrimonio/investimenti">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <p className="mb-1.5 text-sm font-semibold">Quotazione</p>
          {symbol ? (
            <div className="flex items-center gap-3 rounded-xl border border-brand/40 bg-brand-soft p-3">
              <Link2 className="size-5 shrink-0 text-brand" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-semibold">{symbol}</span>
                <span className="block text-muted">{price ? `Prezzo attuale ${price.toLocaleString('it-IT', { maximumFractionDigits: 2 })} €` : 'Carico il prezzo…'}</span>
              </span>
              <button type="button" onClick={() => setSymbol('')} aria-label="Scollega quotazione" className="grid size-8 place-items-center rounded-full hover:bg-card">
                <X className="size-4" />
              </button>
            </div>
          ) : searching ? (
            <SymbolSearch
              autoFocus
              onPick={(r) => {
                setSymbol(r.symbol)
                if (!name.trim()) setName(r.name)
                setKind(guessKind(r.type) === 'altro' ? kind : guessKind(r.type))
                setSearching(false)
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="w-full rounded-xl border border-dashed border-line bg-card p-3 text-left text-sm text-muted hover:bg-fill"
            >
              <span className="font-semibold text-brand">Collega a una quotazione</span> (ETF, azioni, crypto): il valore si aggiornerà da solo. Per conti
              deposito, BTP o fondo pensione lascialo a mano.
            </button>
          )}
        </div>

        <SelectField label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as HoldingKind)}>
          {(Object.keys(holdingKinds) as HoldingKind[]).map((k) => (
            <option key={k} value={k}>
              {holdingKinds[k].emoji} {holdingKinds[k].label}
            </option>
          ))}
        </SelectField>
        <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Vanguard FTSE All-World" />
        {symbol && (
          <TextField
            label="Quante quote o azioni hai"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            inputMode="decimal"
            placeholder="Es. 12 oppure 0,0153"
            hint={autoValue !== null ? `Valore di oggi: ${eur(autoValue)}` : 'Lo trovi nell’app del broker o dell’exchange.'}
          />
        )}
        <MoneyField
          label="Quanto ci hai messo finora"
          value={invested}
          onChange={(e) => setInvested(e.target.value)}
          hint={id ? 'Solo la parte versata prima di usare Gruzzolo: gli acquisti registrati qui si sommano da soli.' : 'Il totale versato fino a oggi.'}
        />
        {withRate && (
          <TextField
            label="Tasso annuo lordo"
            inputMode="decimal"
            placeholder="Es. 3,5"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            hint="Quello scritto nel contratto, prima delle tasse. L’app calcola da sola quanto resta in tasca."
          />
        )}
        {!symbol && <MoneyField label="Quanto vale oggi" value={value} onChange={(e) => setValue(e.target.value)} hint="Se lo lasci vuoto uso la cifra versata." />}
        <TextArea label="Note (facoltativo)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Broker, costi (TER), perché l’hai scelto…" />
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" className="w-full">
          Salva
        </Button>
        {id && (
          <Button variant="danger" onClick={remove} className="w-full">
            Elimina investimento
          </Button>
        )}
      </form>
    </Screen>
  )
}

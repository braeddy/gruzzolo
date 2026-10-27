import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { Button, ErrorMessage, MoneyField, SelectField, TextArea, TextField } from '../components/ui'
import { db, type HoldingKind } from '../lib/db'
import { holdingKinds } from '../lib/labels'
import { centsToInput, parseAmount } from '../lib/money'
import { createHolding, removeHolding, updateHoldingValue } from '../lib/ops'
import { useData } from '../lib/useData'

export function HoldingEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const data = useData()
  const [loaded, setLoaded] = useState(!id)
  const [name, setName] = useState('')
  const [ticker, setTicker] = useState('')
  const [kind, setKind] = useState<HoldingKind>('etf')
  const [invested, setInvested] = useState('')
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!data || loaded) return
    const h = data.holdings.find((x) => x.id === id)
    if (h) {
      setName(h.name)
      setTicker(h.ticker ?? '')
      setKind(h.kind)
      setInvested(centsToInput(h.initialInvested))
      setValue(centsToInput(h.currentValue))
      setNote(h.note ?? '')
    }
    setLoaded(true)
  }, [data, id, loaded])

  if (!data || !loaded) return <Splash />

  async function submit(e: FormEvent) {
    e.preventDefault()
    const inv = parseAmount(invested) ?? 0
    const val = value.trim() ? parseAmount(value) : inv
    if (!name.trim()) return setError('Dai un nome all’investimento.')
    if (val === null) return setError('Il valore attuale non è un numero valido.')
    if (id) {
      const before = await db.holdings.get(id)
      await db.holdings.update(id, { name: name.trim(), ticker: ticker.trim() || undefined, kind, initialInvested: inv, note: note.trim() })
      if (before && before.currentValue !== val) await updateHoldingValue(id, val)
      navigate(-1)
    } else {
      const h = await createHolding({ name: name.trim(), ticker: ticker.trim() || undefined, kind, initialInvested: inv, currentValue: val, note: note.trim() })
      navigate(`/investimenti/${h.id}`, { replace: true })
    }
  }

  async function remove() {
    if (!id || !confirm('Eliminare questo investimento? Se ha movimenti verrà solo nascosto.')) return
    await removeHolding(id)
    navigate('/investimenti', { replace: true })
  }

  return (
    <Screen title={id ? 'Modifica investimento' : 'Nuovo investimento'} back="/investimenti">
      <form onSubmit={submit} className="space-y-4">
        <SelectField label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as HoldingKind)}>
          {(Object.keys(holdingKinds) as HoldingKind[]).map((k) => (
            <option key={k} value={k}>
              {holdingKinds[k].emoji} {holdingKinds[k].label}
            </option>
          ))}
        </SelectField>
        <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Vanguard FTSE All-World" />
        <TextField label="Sigla o ISIN (facoltativo)" value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="Es. VWCE o IE00BK5BQT80" autoCapitalize="characters" />
        <MoneyField
          label="Quanto ci hai messo finora"
          value={invested}
          onChange={(e) => setInvested(e.target.value)}
          hint={id ? 'Solo la parte versata prima di usare Gruzzolo: gli acquisti registrati qui si sommano da soli.' : 'Il totale versato fino a oggi.'}
        />
        <MoneyField label="Quanto vale oggi" value={value} onChange={(e) => setValue(e.target.value)} hint="Se lo lasci vuoto uso la cifra versata." />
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

import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, ErrorMessage, MoneyField, Segmented, SelectField, TextField, Toggle } from '../../components/ui'
import { mainAccount } from '../../lib/assistant'
import { db, newId, nowIso, type Frequency, type TxKind } from '../../lib/db'
import { addDays, today } from '../../lib/dates'
import { frequencies } from '../../lib/labels'
import { centsToInput, parseAmount } from '../../lib/money'
import { runRecurring } from '../../lib/ops'
import { useData } from '../../lib/useData'

type Mode = 'uscita' | 'entrata' | 'trasferimento' | 'investimento'

export function RecurringEditPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const data = useData()
  const [loaded, setLoaded] = useState(false)
  const [kind, setKind] = useState<Mode>((params.get('tipo') as Mode) || 'uscita')
  const [amount, setAmount] = useState(params.get('importo') ? centsToInput(Number(params.get('importo'))) : '')
  const [categoryId, setCategoryId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState(params.get('verso') ?? '')
  const [holdingId, setHoldingId] = useState(params.get('investimento') ?? '')
  const [note, setNote] = useState('')
  const [frequency, setFrequency] = useState<Frequency>('mensile')
  const [nextDate, setNextDate] = useState(addDays(today(), 1))
  const [endDate, setEndDate] = useState('')
  const [active, setActive] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!data || loaded) return
    const r = data.recurring.find((x) => x.id === id)
    if (r) {
      setKind(r.kind === 'disinvestimento' ? 'investimento' : (r.kind as Mode))
      setAmount(centsToInput(r.amount))
      setCategoryId(r.categoryId ?? '')
      setAccountId(r.accountId)
      setToAccountId(r.toAccountId ?? '')
      setHoldingId(r.holdingId ?? '')
      setNote(r.note)
      setFrequency(r.frequency)
      setNextDate(r.nextDate)
      setEndDate(r.endDate ?? '')
      setActive(r.active)
    } else {
      setAccountId(mainAccount(data)?.id ?? '')
    }
    setLoaded(true)
  }, [data, id, loaded])

  if (!data || !loaded) return <Splash />
  const accounts = data.accounts.filter((a) => !a.archived && a.kind !== 'gruppo')
  const categories = data.categories.filter((c) => !c.archived && (kind === 'entrata' ? c.group === 'entrata' : c.group !== 'entrata'))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!cents) return setError('Scrivi un importo valido.')
    if (!accountId) return setError('Scegli il conto.')
    if (kind === 'trasferimento' && (!toAccountId || toAccountId === accountId)) return setError('Scegli dove spostare i soldi.')
    if (kind === 'investimento' && !holdingId) return setError('Scegli l’investimento.')
    if (nextDate < today()) return setError('La prossima data non può essere nel passato.')
    const fields = {
      kind: kind as TxKind,
      amount: cents,
      accountId,
      toAccountId: kind === 'trasferimento' ? toAccountId : undefined,
      holdingId: kind === 'investimento' ? holdingId : undefined,
      categoryId: kind === 'uscita' || kind === 'entrata' ? categoryId || undefined : undefined,
      note: note.trim(),
      frequency,
      nextDate,
      endDate: endDate || undefined,
      active,
    }
    if (id) await db.recurring.update(id, fields)
    else await db.recurring.add({ ...fields, id: newId(), createdAt: nowIso() })
    // se la prossima data è oggi, registralo subito
    await runRecurring()
    navigate(-1)
  }

  async function remove() {
    if (!id || !confirm('Eliminare? I movimenti già registrati restano.')) return
    await db.recurring.delete(id)
    navigate(-1)
  }

  return (
    <Screen title={id ? 'Modifica ricorrente' : 'Nuovo ricorrente'} back="/impostazioni/ricorrenti">
      <form onSubmit={submit} className="space-y-4">
        <Segmented<Mode>
          label="Tipo"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'uscita', label: 'Uscita' },
            { value: 'entrata', label: 'Entrata' },
            { value: 'trasferimento', label: 'Risparmio' },
            { value: 'investimento', label: 'PAC' },
          ]}
        />
        <TextField
          label="Nome"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={kind === 'entrata' ? 'Es. Stipendio' : kind === 'uscita' ? 'Es. Affitto, Netflix, Bollo auto' : 'Es. Versamento vacanza'}
        />
        <MoneyField label="Importo" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {(kind === 'uscita' || kind === 'entrata') && (
          <SelectField label="Categoria" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Scegli…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {c.name}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField label={kind === 'entrata' ? 'Sul conto' : 'Dal conto'} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          <option value="">Scegli…</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.emoji} {a.name}
            </option>
          ))}
        </SelectField>
        {kind === 'trasferimento' && (
          <SelectField label="Verso" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
            <option value="">Scegli…</option>
            {accounts
              .filter((a) => a.id !== accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.emoji} {a.name}
                </option>
              ))}
          </SelectField>
        )}
        {kind === 'investimento' && (
          <SelectField label="Investimento" value={holdingId} onChange={(e) => setHoldingId(e.target.value)}>
            <option value="">Scegli…</option>
            {data.holdings
              .filter((h) => !h.archived)
              .map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
          </SelectField>
        )}
        <SelectField label="Ogni quanto" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
          {(Object.keys(frequencies) as Frequency[]).map((f) => (
            <option key={f} value={f}>
              {frequencies[f]}
            </option>
          ))}
        </SelectField>
        <TextField label="Prossima volta" type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
        <TextField label="Fino a (facoltativo)" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} hint="Per rate o abbonamenti che finiscono." />
        {id && <Toggle checked={active} onChange={setActive} label="Attivo" hint="Se lo spegni non verrà più registrato." />}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" className="w-full">
          Salva
        </Button>
        {id && (
          <Button variant="danger" onClick={remove} className="w-full">
            Elimina
          </Button>
        )}
      </form>
    </Screen>
  )
}

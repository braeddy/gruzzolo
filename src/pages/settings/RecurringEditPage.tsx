import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, ErrorMessage, MoneyField, Segmented, SelectField, TextField, Toggle } from '../../components/ui'
import { mainAccount } from '../../lib/assistant'
import { db, newId, nowIso, type Frequency, type FrequencyUnit, type TxKind } from '../../lib/db'
import { addDays, shortDate, today } from '../../lib/dates'
import { frequencies, frequencyUnits } from '../../lib/labels'
import { centsToInput, parseAmount } from '../../lib/money'
import { nextOccurrence, runRecurring } from '../../lib/ops'

type End = 'mai' | 'data' | 'volte'

/** date in cui il movimento scatterà (al massimo `max`), rispettando la fine */
function upcoming(rule: Parameters<typeof nextOccurrence>[0], start: string, endDate: string, max: number) {
  const out: string[] = []
  let day = start
  for (let i = 0; i < max && (!endDate || day <= endDate); i++) {
    out.push(day)
    day = nextOccurrence(rule, day)
  }
  return out
}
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
  const [every, setEvery] = useState('2')
  const [unit, setUnit] = useState<FrequencyUnit>('settimane')
  const [nextDate, setNextDate] = useState(addDays(today(), 1))
  const [end, setEnd] = useState<End>('mai')
  const [endDate, setEndDate] = useState('')
  const [times, setTimes] = useState('12')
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
      if (r.frequency === 'personalizzata') {
        setEvery(String(r.every ?? 1))
        setUnit(r.unit ?? 'mesi')
      }
      setNextDate(r.nextDate)
      setEndDate(r.endDate ?? '')
      setEnd(r.endDate ? 'data' : 'mai')
      setActive(r.active)
    } else {
      setAccountId(mainAccount(data)?.id ?? '')
    }
    setLoaded(true)
  }, [data, id, loaded])

  if (!data || !loaded) return <Splash />
  const accounts = data.accounts.filter((a) => !a.archived && a.kind !== 'gruppo')
  const categories = data.categories.filter((c) => !c.archived && (kind === 'entrata' ? c.group === 'entrata' : c.group !== 'entrata'))
  const everyN = Math.round(Number(every))
  const rule = {
    frequency,
    every: frequency === 'personalizzata' ? everyN : undefined,
    unit: frequency === 'personalizzata' ? unit : undefined,
    // il giorno del mese da rispettare (conta solo se si ripete a mesi o anni)
    anchorDay: Number(nextDate.slice(8)) || undefined,
  }
  const timesN = Math.round(Number(times))
  // "dopo N volte" diventa la data dell'ultima volta
  const lastDate =
    end === 'volte' && timesN >= 1 ? (upcoming(rule, nextDate, '', Math.min(timesN, 1000)).at(-1) ?? '') : end === 'data' ? endDate : ''
  const preview = nextDate ? upcoming(rule, nextDate, lastDate, 4) : []

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!cents) return setError('Scrivi un importo valido.')
    if (!accountId) return setError('Scegli il conto.')
    if (kind === 'trasferimento' && (!toAccountId || toAccountId === accountId)) return setError('Scegli dove spostare i soldi.')
    if (kind === 'investimento' && !holdingId) return setError('Scegli l’investimento.')
    if (nextDate < today()) return setError('La prossima data non può essere nel passato.')
    if (frequency === 'personalizzata' && !(everyN >= 1 && everyN <= 999)) return setError('Scrivi ogni quanto si ripete, per esempio ogni 10 giorni.')
    if (end === 'volte' && !(timesN >= 1)) return setError('Scrivi quante volte, per esempio 12.')
    if (end === 'data' && (!endDate || endDate < nextDate)) return setError('La data di fine deve venire dopo la prossima volta.')
    const fields = {
      kind: kind as TxKind,
      amount: cents,
      accountId,
      toAccountId: kind === 'trasferimento' ? toAccountId : undefined,
      holdingId: kind === 'investimento' ? holdingId : undefined,
      categoryId: kind === 'uscita' || kind === 'entrata' ? categoryId || undefined : undefined,
      note: note.trim(),
      ...rule,
      nextDate,
      endDate: lastDate || undefined,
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
        {frequency === 'personalizzata' && (
          <fieldset>
            <legend className="mb-1.5 text-base font-semibold">Si ripete ogni</legend>
            <div className="flex gap-2">
              <input
                value={every}
                onChange={(e) => setEvery(e.target.value)}
                inputMode="numeric"
                aria-label="Ogni quanti"
                className="h-12 w-24 rounded-xl border border-line bg-white px-4 text-center text-base outline-none focus:border-brand"
              />
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as FrequencyUnit)}
                aria-label="Unità"
                className="h-12 min-w-0 flex-1 appearance-none rounded-xl border border-line bg-white px-4 text-base outline-none focus:border-brand"
              >
                {(Object.keys(frequencyUnits) as FrequencyUnit[]).map((u) => (
                  <option key={u} value={u}>
                    {everyN === 1 ? frequencyUnits[u][0] : frequencyUnits[u][1]}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
        )}
        <TextField label={id ? 'Prossima volta' : 'Prima volta'} type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-base font-semibold">Quando finisce?</legend>
          <Segmented<End>
            label="Quando finisce"
            value={end}
            onChange={setEnd}
            options={[
              { value: 'mai', label: 'Mai' },
              { value: 'data', label: 'In una data' },
              { value: 'volte', label: 'Dopo N volte' },
            ]}
          />
          {end === 'data' && <TextField label="Ultima volta il" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />}
          {end === 'volte' && (
            <TextField
              label={id ? 'Quante volte ancora' : 'Quante volte in tutto'}
              value={times}
              onChange={(e) => setTimes(e.target.value)}
              inputMode="numeric"
              hint="Comodo per le rate: per esempio 12 rate mensili."
            />
          )}
        </fieldset>
        {preview.length > 0 && (
          <p className="rounded-xl bg-fill p-3 text-base">
            <span className="font-semibold">Prossime volte:</span> {preview.map((d) => shortDate(d)).join(' · ')}
            {lastDate ? ` … l’ultima il ${shortDate(lastDate)}` : ''}
          </p>
        )}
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

import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { DateChoice, MemberPicker } from '../../components/groupParts'
import { Button, ErrorMessage, Notice, Segmented, TextField } from '../../components/ui'
import { newId, type GroupCategory } from '../../lib/db'
import { today } from '../../lib/dates'
import { groupCategories, saveRecords, splitEqually, useGroup } from '../../lib/groups'
import { centsToInput, eur, parseAmount } from '../../lib/money'

const bigAmount =
  'h-16 w-full rounded-2xl border border-line bg-white px-4 text-center text-[2rem] font-bold tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/15'

/** aggiungi o modifica una spesa del gruppo */
export function GroupExpensePage() {
  const { id = '', eid } = useParams()
  const navigate = useNavigate()
  const view = useGroup(id)
  const [loaded, setLoaded] = useState(false)
  const [amount, setAmount] = useState('')
  const [title, setTitle] = useState('')
  const [paidBy, setPaidBy] = useState('')
  const [among, setAmong] = useState<string[]>([])
  const [mode, setMode] = useState<'uguale' | 'diverse'>('uguale')
  const [custom, setCustom] = useState<Record<string, string>>({})
  const [category, setCategory] = useState<GroupCategory>('spesa')
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!view || loaded) return
    const existing = eid ? view.state.expenses.find((x) => x.id === eid) : undefined
    if (existing) {
      setAmount(centsToInput(existing.amount))
      setTitle(existing.title)
      setPaidBy(existing.paidBy)
      setAmong(Object.keys(existing.shares).filter((m) => existing.shares[m] > 0))
      const equal = splitEqually(existing.amount, Object.keys(existing.shares))
      const isEqual = Object.entries(existing.shares).every(([m, s]) => Math.abs(equal[m] - s) <= 1)
      setMode(isEqual ? 'uguale' : 'diverse')
      setCustom(Object.fromEntries(Object.entries(existing.shares).map(([m, s]) => [m, centsToInput(s)])))
      setCategory(existing.category)
      setDate(existing.date)
    } else {
      setPaidBy(view.group.memberId)
      setAmong(view.state.members.map((m) => m.id))
    }
    setLoaded(true)
  }, [view, eid, loaded])

  if (view === undefined || !loaded) return <Splash />
  if (view === null) return <Navigate to="/gruppi" replace />
  const { group, state } = view
  const me = group.memberId
  const editing = eid ? state.expenses.find((x) => x.id === eid) : undefined
  const cents = parseAmount(amount) ?? 0
  // persone nell'ordine del gruppo, solo quelle scelte
  const chosen = state.members.map((m) => m.id).filter((m) => among.includes(m))
  const equal = splitEqually(cents, chosen)
  const customCents = Object.fromEntries(chosen.map((m) => [m, parseAmount(custom[m] ?? '') ?? 0]))
  const customTotal = Object.values(customCents).reduce((s, v) => s + v, 0)

  function toggleAmong(m: string) {
    setAmong(among.includes(m) ? among.filter((x) => x !== m) : [...among, m])
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!cents) return setError('Scrivi quanto è costato, per esempio 45,50.')
    if (!title.trim()) return setError('Scrivi per cosa è la spesa, per esempio «Spesa Esselunga».')
    if (!paidBy) return setError('Scegli chi ha pagato.')
    if (!chosen.length) return setError('Scegli tra chi va divisa la spesa.')
    const shares = mode === 'uguale' ? equal : customCents
    if (mode === 'diverse' && customTotal !== cents)
      return setError(customTotal < cents ? `Mancano ${eur(cents - customTotal)}: le cifre devono fare in tutto ${eur(cents)}.` : `Le cifre superano il totale di ${eur(customTotal - cents)}.`)
    setBusy(true)
    await saveRecords(id, [
      {
        type: 'expense',
        id: editing?.id ?? newId(),
        title: title.trim(),
        amount: cents,
        paidBy,
        shares: Object.fromEntries(Object.entries(shares).filter(([, v]) => v > 0)),
        date,
        category,
      },
    ])
    navigate(-1)
  }

  async function remove() {
    if (!editing || !confirm('Eliminare questa spesa per tutto il gruppo?')) return
    await saveRecords(id, [{ ...editing, deleted: true }])
    navigate(-1)
  }

  return (
    <Screen title={editing ? 'Modifica spesa' : 'Nuova spesa'} back={`/gruppi/${id}`}>
      <form onSubmit={submit} className="space-y-6">
        <div>
          <label htmlFor="importo" className="mb-1.5 block text-base font-semibold">
            Quanto?
          </label>
          <div className="relative">
            <input id="importo" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" autoComplete="off" className={bigAmount} />
            <span className="pointer-events-none absolute inset-y-0 right-5 grid place-items-center text-2xl text-muted">€</span>
          </div>
        </div>

        <TextField label="Per cosa?" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Es. Spesa al supermercato" />

        <fieldset>
          <legend className="mb-2 text-base font-semibold">Chi ha pagato?</legend>
          <MemberPicker label="Chi ha pagato" members={state.members} me={me} selected={[paidBy]} onToggle={setPaidBy} />
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-base font-semibold">Per chi?</legend>
          <MemberPicker label="Per chi" members={state.members} me={me} selected={among} onToggle={toggleAmong} multiple />
        </fieldset>

        {chosen.length > 1 && (
          <fieldset>
            <legend className="mb-2 text-base font-semibold">Come dividerla?</legend>
            <Segmented
              label="Come dividerla"
              value={mode}
              onChange={(v) => {
                // passando a "cifre diverse" si parte dalle parti uguali, da ritoccare
                if (v === 'diverse') setCustom(Object.fromEntries(chosen.map((m) => [m, custom[m] ?? centsToInput(equal[m] ?? 0)])))
                setMode(v)
              }}
              options={[
                { value: 'uguale', label: 'In parti uguali' },
                { value: 'diverse', label: 'Cifre diverse' },
              ]}
            />
            {mode === 'uguale' ? (
              cents > 0 && <p className="mt-2 px-1 text-base">A testa: <strong className="tabular-nums">{eur(equal[chosen[0]] ?? 0)}</strong></p>
            ) : (
              <div className="mt-3 space-y-2">
                {chosen.map((m) => (
                  <label key={m} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-base font-semibold">{m === me ? 'Tu' : state.name(m)}</span>
                    <span className="relative w-36">
                      <input
                        value={custom[m] ?? ''}
                        onChange={(e) => setCustom({ ...custom, [m]: e.target.value })}
                        inputMode="decimal"
                        placeholder="0,00"
                        className="h-12 w-full rounded-xl border border-line bg-white pr-9 pl-3 text-right text-base outline-none focus:border-brand"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">€</span>
                    </span>
                  </label>
                ))}
                <p className={`px-1 text-base font-semibold ${customTotal === cents ? 'text-good-ink' : 'text-warn-ink'}`}>
                  {customTotal === cents
                    ? '✓ Il totale torna'
                    : customTotal < cents
                      ? `Mancano ${eur(cents - customTotal)}`
                      : `Hai superato il totale di ${eur(customTotal - cents)}`}
                </p>
              </div>
            )}
          </fieldset>
        )}

        <fieldset>
          <legend className="mb-2 text-base font-semibold">Che tipo di spesa?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(groupCategories) as GroupCategory[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                aria-pressed={category === c}
                className={`flex h-12 items-center gap-2 rounded-xl border px-3 text-base font-semibold ${category === c ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-white hover:bg-fill'}`}
              >
                <span aria-hidden="true">{groupCategories[c].emoji}</span>
                {groupCategories[c].label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-base font-semibold">Quando?</legend>
          <DateChoice value={date} onChange={setDate} />
        </fieldset>

        {group.mirror && (
          <Notice>La tua parte entra da sola tra i tuoi movimenti: non serve registrarla anche in Movimenti.</Notice>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" busy={busy} className="w-full">
          Salva
        </Button>
        {editing && (
          <Button variant="danger" onClick={remove} className="w-full">
            Elimina spesa
          </Button>
        )}
        {editing && (
          <p className="text-center text-sm text-muted">
            Aggiunta da {editing.by === me ? 'te' : state.name(editing.by)}
          </p>
        )}
      </form>
    </Screen>
  )
}

/** soldi dati da una persona all'altra per pareggiare i conti */
export function GroupPaymentPage() {
  const { id = '', pid } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const view = useGroup(id)
  const [loaded, setLoaded] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!view || loaded) return
    const existing = pid ? view.state.payments.find((x) => x.id === pid) : undefined
    if (existing) {
      setFrom(existing.from)
      setTo(existing.to)
      setAmount(centsToInput(existing.amount))
      setDate(existing.date)
    } else {
      setFrom(params.get('da') ?? view.group.memberId)
      setTo(params.get('a') ?? '')
      const preset = Number(params.get('importo'))
      if (preset > 0) setAmount(centsToInput(preset))
    }
    setLoaded(true)
  }, [view, pid, loaded, params])

  if (view === undefined || !loaded) return <Splash />
  if (view === null) return <Navigate to="/gruppi" replace />
  const { group, state } = view
  const me = group.memberId
  const editing = pid ? state.payments.find((x) => x.id === pid) : undefined

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!from || !to) return setError('Scegli chi ha dato i soldi e a chi.')
    if (from === to) return setError('Chi dà i soldi e chi li riceve devono essere persone diverse.')
    if (!cents) return setError('Scrivi quanto, per esempio 20.')
    setBusy(true)
    await saveRecords(id, [{ type: 'payment', id: editing?.id ?? newId(), from, to, amount: cents, date }])
    navigate(-1)
  }

  async function remove() {
    if (!editing || !confirm('Eliminare questo pagamento?')) return
    await saveRecords(id, [{ ...editing, deleted: true }])
    navigate(-1)
  }

  return (
    <Screen title={editing ? 'Modifica pagamento' : 'Segna un pagamento'} back={`/gruppi/${id}`}>
      <form onSubmit={submit} className="space-y-6">
        <p className="text-base text-muted">Quando qualcuno restituisce dei soldi (in contanti, con bonifico, Satispay…), segnalo qui: i conti del gruppo si aggiornano per tutti.</p>
        <fieldset>
          <legend className="mb-2 text-base font-semibold">Chi ha dato i soldi?</legend>
          <MemberPicker label="Chi ha dato i soldi" members={state.members} me={me} selected={[from]} onToggle={setFrom} />
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-base font-semibold">A chi?</legend>
          <MemberPicker label="A chi" members={state.members.filter((m) => m.id !== from)} me={me} selected={[to]} onToggle={setTo} />
        </fieldset>
        <div>
          <label htmlFor="pagato" className="mb-1.5 block text-base font-semibold">
            Quanto?
          </label>
          <div className="relative">
            <input id="pagato" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" autoComplete="off" className={bigAmount} />
            <span className="pointer-events-none absolute inset-y-0 right-5 grid place-items-center text-2xl text-muted">€</span>
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-base font-semibold">Quando?</legend>
          <DateChoice value={date} onChange={setDate} />
        </fieldset>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" busy={busy} className="w-full">
          Salva
        </Button>
        {editing && (
          <Button variant="danger" onClick={remove} className="w-full">
            Elimina pagamento
          </Button>
        )}
      </form>
    </Screen>
  )
}

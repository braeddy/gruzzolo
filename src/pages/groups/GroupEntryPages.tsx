import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { DateChoice, MemberPicker } from '../../components/groupParts'
import { Button, ErrorMessage, Notice, Segmented, TextField } from '../../components/ui'
import { newId, type GroupCategory, type SplitMode } from '../../lib/db'
import { today } from '../../lib/dates'
import { computeSplit, groupCategories, guessGroupCategory, saveRecords, splitEqually, useGroup } from '../../lib/groups'
import { centsToInput, eur, parseAmount } from '../../lib/money'

const bigAmount =
  'h-16 w-full rounded-2xl border border-line bg-field px-4 text-center text-[2rem] font-extrabold tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/20'

const modes: { value: SplitMode; label: string }[] = [
  { value: 'uguale', label: 'Uguale' },
  { value: 'cifre', label: 'Cifre' },
  { value: 'percentuali', label: '%' },
  { value: 'quote', label: 'Quote' },
]

/** un numero scritto all'italiana, per percentuali e quote */
const parseNumber = (text: string) => {
  const n = Number(text.trim().replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** aggiungi o modifica una spesa del gruppo */
export function GroupExpensePage() {
  const { id = '', eid } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const view = useGroup(id)
  const [loaded, setLoaded] = useState(false)
  const [amount, setAmount] = useState('')
  const [title, setTitle] = useState('')
  const [paidBy, setPaidBy] = useState('')
  const [among, setAmong] = useState<string[]>([])
  const [mode, setMode] = useState<SplitMode>('uguale')
  // quello che è scritto nei campi: euro, percentuali o quote a seconda del modo
  const [custom, setCustom] = useState<Record<string, string>>({})
  const [category, setCategory] = useState<GroupCategory>('altro')
  const [categoryTouched, setCategoryTouched] = useState(false)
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
      setCategory(existing.category)
      setCategoryTouched(true)
      setDate(existing.date)
      if (existing.split && existing.split.mode !== 'cifre') {
        setMode(existing.split.mode)
        setCustom(Object.fromEntries(Object.entries(existing.split.values).map(([m, v]) => [m, String(v).replace('.', ',')])))
      } else {
        const equal = splitEqually(existing.amount, Object.keys(existing.shares))
        const isEqual = Object.entries(existing.shares).every(([m, v]) => Math.abs(equal[m] - v) <= 1)
        setMode(isEqual ? 'uguale' : 'cifre')
        setCustom(Object.fromEntries(Object.entries(existing.shares).map(([m, v]) => [m, centsToInput(v)])))
      }
    } else {
      setPaidBy(view.group.memberId)
      setAmong(view.state.members.map((m) => m.id))
      // arrivando da «Aggiungi»: cifra e titolo sono già scritti
      const importo = params.get('importo')
      if (importo) setAmount(importo)
      const titolo = params.get('titolo')
      if (titolo) {
        setTitle(titolo)
        const guess = guessGroupCategory(titolo)
        if (guess) setCategory(guess)
      }
      const giorno = params.get('data')
      if (giorno && /^\d{4}-\d{2}-\d{2}$/.test(giorno)) setDate(giorno)
    }
    setLoaded(true)
  }, [view, eid, loaded, params])

  if (view === undefined || !loaded) return <Splash />
  if (view === null) return <Navigate to="/gruppi" replace />
  const { group, state } = view
  const me = group.memberId
  const editing = eid ? state.expenses.find((x) => x.id === eid) : undefined
  const cents = parseAmount(amount) ?? 0
  // riaprendo una spesa vecchia ci devono essere anche le persone tolte dal gruppo che c'entrano, o i conti cambierebbero
  const people = state.allMembers.filter((m) => !m.left || (editing && (m.id === editing.paidBy || (editing.shares[m.id] ?? 0) > 0)))
  // persone nell'ordine del gruppo, solo quelle scelte
  const chosen = people.map((m) => m.id).filter((m) => among.includes(m))
  const typed = Object.fromEntries(chosen.map((m) => [m, mode === 'cifre' ? (parseAmount(custom[m] ?? '') ?? 0) : parseNumber(custom[m] ?? '')]))
  const { shares, problem } = computeSplit(cents, mode, chosen, typed)
  const allChosen = chosen.length === people.length

  function toggleAmong(m: string) {
    setAmong(among.includes(m) ? among.filter((x) => x !== m) : [...among, m])
  }

  /** cambiando modo si parte da una divisione giusta, da ritoccare */
  function changeMode(next: SplitMode) {
    const equal = splitEqually(cents, chosen)
    const n = chosen.length || 1
    if (next === 'cifre') setCustom(Object.fromEntries(chosen.map((m) => [m, centsToInput(equal[m] ?? 0)])))
    if (next === 'percentuali') setCustom(Object.fromEntries(chosen.map((m, i) => [m, String(i === n - 1 ? Math.round((100 - Math.round(10000 / n) / 100 * (n - 1)) * 100) / 100 : Math.round(10000 / n) / 100).replace('.', ',')])))
    if (next === 'quote') setCustom(Object.fromEntries(chosen.map((m) => [m, '1'])))
    setMode(next)
  }

  function writeTitle(text: string) {
    setTitle(text)
    if (categoryTouched) return
    const guess = guessGroupCategory(text)
    if (guess) setCategory(guess)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!cents) return setError('Scrivi quanto è costato, per esempio 45,50.')
    if (!title.trim()) return setError('Scrivi per cosa è la spesa, per esempio «Spesa Esselunga».')
    if (!paidBy) return setError('Scegli chi ha pagato.')
    if (problem) return setError(problem)
    setBusy(true)
    await saveRecords(id, [
      {
        type: 'expense',
        id: editing?.id ?? newId(),
        title: title.trim(),
        amount: cents,
        paidBy,
        shares: Object.fromEntries(Object.entries(shares).filter(([, v]) => v > 0)),
        split: mode === 'percentuali' || mode === 'quote' ? { mode, values: typed } : undefined,
        date,
        category,
      },
    ])
    // arrivando da «Aggiungi» si finisce nel gruppo: tornare indietro riaprirebbe un modulo vuoto
    if (params.has('importo') || params.has('titolo')) navigate(`/gruppi/${id}`, { replace: true })
    else navigate(-1)
  }

  async function remove() {
    if (!editing || !confirm('Eliminare questa spesa per tutto il gruppo?')) return
    await saveRecords(id, [{ ...editing, deleted: true }])
    navigate(-1)
  }

  // quello che cambia per gli altri: si legge prima di salvare, così un errore si vede subito
  const owedLines = cents > 0 && !problem ? chosen.filter((m) => m !== paidBy && (shares[m] ?? 0) > 0) : []

  return (
    <Screen title={editing ? 'Modifica spesa' : 'Nuova spesa'} back={`/gruppi/${id}`}>
      <form onSubmit={submit} className="space-y-6">
        <div>
          <label htmlFor="importo" className="mb-1.5 block text-base font-semibold">
            Quanto?
          </label>
          <div className="relative">
            <input id="importo" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" autoComplete="off" autoFocus={!editing && !amount} className={bigAmount} />
            <span className="pointer-events-none absolute inset-y-0 right-5 grid place-items-center text-2xl text-muted">€</span>
          </div>
        </div>

        <TextField label="Per cosa?" value={title} onChange={(e) => writeTitle(e.target.value)} placeholder="Es. Spesa al supermercato" />

        <fieldset>
          <legend className="mb-2 text-base font-semibold">Chi ha pagato?</legend>
          <MemberPicker label="Chi ha pagato" members={people} me={me} selected={[paidBy]} onToggle={setPaidBy} />
        </fieldset>

        <fieldset>
          <legend className="mb-2 flex w-full items-center justify-between gap-2 text-base font-semibold">
            Per chi?
            <button type="button" onClick={() => setAmong(allChosen ? [] : people.map((m) => m.id))} className="min-h-11 px-1 font-semibold text-brand-ink">
              {allChosen ? 'Togli tutti' : 'Tutti'}
            </button>
          </legend>
          <MemberPicker label="Per chi" members={people} me={me} selected={among} onToggle={toggleAmong} multiple />
        </fieldset>

        {chosen.length > 1 && (
          <fieldset>
            <legend className="mb-2 text-base font-semibold">Come dividerla?</legend>
            <Segmented<SplitMode> label="Come dividerla" value={mode} onChange={changeMode} options={modes} />
            {mode === 'uguale' ? (
              cents > 0 && (
                <p className="mt-2 px-1 text-base">
                  A testa: <strong className="tabular-nums">{eur(shares[chosen[0]] ?? 0)}</strong>
                </p>
              )
            ) : (
              <div className="mt-3 space-y-2">
                {chosen.map((m) => (
                  <label key={m} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-base font-semibold">{m === me ? 'Tu' : state.name(m)}</span>
                    {mode !== 'cifre' && <span className="shrink-0 text-base text-muted tabular-nums">{eur(shares[m] ?? 0)}</span>}
                    <span className="relative w-28 shrink-0">
                      <input
                        value={custom[m] ?? ''}
                        onChange={(e) => setCustom({ ...custom, [m]: e.target.value })}
                        inputMode="decimal"
                        placeholder={mode === 'quote' ? '1' : '0'}
                        aria-label={`${mode === 'cifre' ? 'Euro' : mode === 'percentuali' ? 'Percentuale' : 'Quote'} di ${state.name(m)}`}
                        className="h-12 w-full rounded-xl border border-line bg-field pr-9 pl-3 text-right text-base outline-none focus:border-brand"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">{mode === 'cifre' ? '€' : mode === 'percentuali' ? '%' : '×'}</span>
                    </span>
                  </label>
                ))}
                {mode === 'quote' && <p className="px-1 text-sm text-muted">Le quote servono per esempio per una coppia che conta doppio: chi ha 2 paga il doppio di chi ha 1.</p>}
                {cents > 0 && <p className={`px-1 text-base font-semibold ${problem ? 'text-warn-ink' : 'text-good-ink'}`}>{problem ?? '✓ Il totale torna'}</p>}
              </div>
            )}
          </fieldset>
        )}

        {owedLines.length > 0 && (
          <div className="rounded-xl bg-friends-soft p-3 text-base">
            <p className="font-semibold">Dopo questa spesa</p>
            <ul className="mt-1 space-y-0.5">
              {owedLines.map((m) => (
                <li key={m}>
                  {m === me ? (
                    <>
                      Devi <strong className="tabular-nums">{eur(shares[m])}</strong> a {state.name(paidBy)}
                    </>
                  ) : (
                    <>
                      {state.name(m)} deve <strong className="tabular-nums">{eur(shares[m])}</strong> a {paidBy === me ? 'te' : state.name(paidBy)}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <fieldset>
          <legend className="mb-2 text-base font-semibold">Che tipo di spesa?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(groupCategories) as GroupCategory[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCategory(c)
                  setCategoryTouched(true)
                }}
                aria-pressed={category === c}
                className={`flex h-12 items-center gap-2 rounded-xl border px-3 text-base font-semibold ${category === c ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-card hover:bg-fill'}`}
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

        {group.mirror && <Notice>La tua parte entra da sola tra i tuoi movimenti: non serve registrarla di nuovo.</Notice>}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" busy={busy} className="w-full">
          Salva
        </Button>
        {editing && (
          <Button variant="danger" onClick={remove} className="w-full">
            Elimina spesa
          </Button>
        )}
        {editing && <p className="text-center text-sm text-muted">Aggiunta da {editing.by === me ? 'te' : state.name(editing.by)}</p>}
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

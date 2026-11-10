import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Camera, LoaderCircle } from 'lucide-react'
import { providers, shrinkImage } from '../../lib/ai'
import { parseWithAi } from '../../lib/assistant'
import { useData } from '../../lib/useData'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { DateChoice, MemberPicker } from '../../components/groupParts'
import { Button, Disclosure, ErrorMessage, SaveButton, Segmented, TextField } from '../../components/ui'
import { newId, type GroupCategory, type SplitMode } from '../../lib/db'
import { dayLabel, today } from '../../lib/dates'
import { computeSplit, groupCategories, guessGroupCategory, saveRecords, splitEqually, useGroup } from '../../lib/groups'
import { centsToInput, eur, parseAmount } from '../../lib/money'

const bigAmount =
  'h-16 w-full rounded-2xl bg-card px-4 text-center text-[2rem] font-extrabold tabular-nums outline-none focus:ring-2 focus:ring-brand/30'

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
  // foto dello scontrino: la legge l'AI, se la chiave scelta sa guardare le immagini
  const ai = useData()?.settings.ai
  const canPhoto = !!ai && providers[ai.provider].vision
  const fileRef = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)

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

  /** cifra, cosa e giorno dalla foto dello scontrino; quello che hai già scritto tu non si tocca */
  async function readPhoto(file: File) {
    if (!ai) return
    setError('')
    setReading(true)
    try {
      const p = await parseWithAi(ai, '', await shrinkImage(file))
      if (!p) return setError('Non riesco a leggere un importo nella foto: provane una più nitida.')
      setAmount(centsToInput(Math.round(p.importo * 100)))
      if (p.nota && !title.trim()) writeTitle(p.nota)
      if (p.data && /^\d{4}-\d{2}-\d{2}$/.test(p.data) && p.data <= today()) setDate(p.data)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setReading(false)
    }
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

  return (
    <Screen title={editing ? 'Modifica spesa' : 'Nuova spesa'} back={`/gruppi/${id}`} right={<SaveButton form="spesa" busy={busy} />}>
      <form id="spesa" onSubmit={submit} className="space-y-5">
        <div className="relative">
          <input aria-label="Quanto, in euro" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" autoComplete="off" autoFocus={!editing && !amount} className={bigAmount} />
          <span className="pointer-events-none absolute inset-y-0 right-5 grid place-items-center text-2xl text-muted">€</span>
        </div>

        <div className="flex items-end gap-2">
          <TextField label="Per cosa?" value={title} onChange={(e) => writeTitle(e.target.value)} placeholder="Es. Spesa al supermercato" className="min-w-0 flex-1" />
          {canPhoto && (
            <>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={reading}
                aria-label={reading ? 'Sto leggendo lo scontrino' : 'Fotografa lo scontrino'}
                className="grid size-12 shrink-0 place-items-center rounded-xl bg-card text-ink active:bg-fill"
              >
                {reading ? <LoaderCircle className="size-5 animate-spin text-muted" aria-hidden="true" /> : <Camera className="size-5" aria-hidden="true" />}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) readPhoto(f)
                }}
              />
            </>
          )}
        </div>

        <fieldset>
          <legend className="mb-2 text-base font-semibold">Chi ha pagato?</legend>
          <MemberPicker label="Chi ha pagato" members={people} me={me} selected={[paidBy]} onToggle={setPaidBy} />
        </fieldset>

        <fieldset>
          <legend className="mb-2 flex w-full items-center justify-between gap-2 text-base font-semibold">
            Per chi?
            {cents > 0 && mode === 'uguale' && chosen.length > 1 && <span className="font-normal text-muted tabular-nums">{eur(shares[chosen[0]] ?? 0)} a testa</span>}
          </legend>
          <MemberPicker label="Per chi" members={people} me={me} selected={among} onToggle={toggleAmong} multiple />
        </fieldset>

        {chosen.length > 1 && (
          <div>
            <Segmented<SplitMode> label="Come dividerla" value={mode} onChange={changeMode} options={modes} />
            {mode !== 'uguale' && (
              <div className="mt-3 space-y-2">
                {chosen.map((m) => (
                  <label key={m} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-base">{m === me ? 'Tu' : state.name(m)}</span>
                    {mode !== 'cifre' && <span className="shrink-0 text-base text-muted tabular-nums">{eur(shares[m] ?? 0)}</span>}
                    <span className="relative w-28 shrink-0">
                      <input
                        value={custom[m] ?? ''}
                        onChange={(e) => setCustom({ ...custom, [m]: e.target.value })}
                        inputMode="decimal"
                        placeholder={mode === 'quote' ? '1' : '0'}
                        aria-label={`${mode === 'cifre' ? 'Euro' : mode === 'percentuali' ? 'Percentuale' : 'Quote'} di ${state.name(m)}`}
                        className="h-11 w-full rounded-xl bg-card pr-9 pl-3 text-right text-base outline-none focus:ring-2 focus:ring-brand/30"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">{mode === 'cifre' ? '€' : mode === 'percentuali' ? '%' : '×'}</span>
                    </span>
                  </label>
                ))}
                {cents > 0 && problem && <p className="px-1 text-base font-medium text-warn-ink">{problem}</p>}
              </div>
            )}
          </div>
        )}

        {/* il tipo si indovina dal titolo e il giorno quasi sempre è oggi: si aprono solo se serve cambiarli */}
        <div className="overflow-hidden rounded-2xl bg-card">
          <Disclosure summary={`${groupCategories[category].emoji} ${groupCategories[category].label} · ${dayLabel(date)}`}>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(groupCategories) as GroupCategory[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCategory(c)
                    setCategoryTouched(true)
                  }}
                  aria-pressed={category === c}
                  className={`flex h-11 items-center gap-1.5 rounded-full px-4 text-base font-medium ${category === c ? 'bg-brand text-white' : 'bg-ink/[.07]'}`}
                >
                  <span aria-hidden="true">{groupCategories[c].emoji}</span>
                  {groupCategories[c].label}
                </button>
              ))}
            </div>
            <div className="mt-3">
              <DateChoice value={date} onChange={setDate} />
            </div>
          </Disclosure>
        </div>

        {error && <ErrorMessage>{error}</ErrorMessage>}
        {editing && (
          <Button variant="danger" onClick={remove} className="w-full">
            Elimina spesa
          </Button>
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
    <Screen title={editing ? 'Modifica pagamento' : 'Soldi restituiti'} back={`/gruppi/${id}`} right={<SaveButton form="pagamento" busy={busy} />}>
      <form id="pagamento" onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-base font-semibold">Chi ha dato i soldi?</legend>
          <MemberPicker label="Chi ha dato i soldi" members={state.members} me={me} selected={[from]} onToggle={setFrom} />
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-base font-semibold">A chi?</legend>
          <MemberPicker label="A chi" members={state.members.filter((m) => m.id !== from)} me={me} selected={[to]} onToggle={setTo} />
        </fieldset>
        <div className="relative">
          <input aria-label="Quanto, in euro" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" autoComplete="off" className={bigAmount} />
          <span className="pointer-events-none absolute inset-y-0 right-5 grid place-items-center text-2xl text-muted">€</span>
        </div>
        <fieldset>
          <legend className="mb-2 text-base font-semibold">Quando?</legend>
          <DateChoice value={date} onChange={setDate} />
        </fieldset>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {editing && (
          <Button variant="danger" onClick={remove} className="w-full">
            Elimina pagamento
          </Button>
        )}
      </form>
    </Screen>
  )
}

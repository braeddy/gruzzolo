import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { NewCategory } from '../../components/NewCategory'
import { FileEditor } from '../../components/GroupFiles'
import { deleteAttachment, maxFiles, uploadAttachment } from '../../lib/attachments'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { providers } from '../../lib/ai'
import { readReceipt } from '../../lib/assistant'
import { receiptFromFile } from '../../lib/receipt'
import { ReceiptButton } from '../../components/ReceiptButton'
import { useData } from '../../lib/useData'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { DateChoice, MemberPicker } from '../../components/groupParts'
import { Button, Disclosure, ErrorMessage, SaveButton, Segmented, TextField } from '../../components/ui'
import { db, newId, type GroupCategory, type GroupFile, type GroupMember, type SplitMode } from '../../lib/db'
import { dayLabel, today } from '../../lib/dates'
import { computeSplit, expenseCategory, fixedCategoryNamed, groupFixedCategories, groupLabels, guessGroupCategory, saveRecords, splitByItems, splitEqually, useGroup, type ReceiptItem } from '../../lib/groups'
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
  // una categoria scritta da voi («Palestra»): se c'è, vale lei e non quella fissa
  const [ownCategory, setOwnCategory] = useState<{ name: string; emoji: string } | null>(null)
  const [creating, setCreating] = useState(false)
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // foto dello scontrino: la legge l'AI, se la chiave scelta sa guardare le immagini
  const ai = useData()?.settings.ai
  const canPhoto = !!ai && providers[ai.provider].vision
  const [reading, setReading] = useState(false)
  const [status, setStatus] = useState('')
  // le righe dello scontrino, finché si sta dividendo voce per voce
  const [items, setItems] = useState<ReceiptItem[] | null>(null)
  // allegati: partono appena scelti; se poi non salvi, quelli caricati adesso si cancellano dal server
  const [files, setFiles] = useState<GroupFile[]>([])
  const [attaching, setAttaching] = useState(false)
  const uploaded = useRef(new Set<string>())
  const saved = useRef(false)
  useEffect(
    () => () => {
      if (!saved.current) for (const f of uploaded.current) deleteAttachment(id, f)
    },
    [id],
  )

  useEffect(() => {
    if (!view || loaded) return
    const existing = eid ? view.state.expenses.find((x) => x.id === eid) : undefined
    if (existing) {
      setAmount(centsToInput(existing.amount))
      setTitle(existing.title)
      setPaidBy(existing.paidBy)
      setAmong(Object.keys(existing.shares).filter((m) => existing.shares[m] > 0))
      setCategory(existing.category)
      setOwnCategory(existing.custom ?? null)
      setCategoryTouched(true)
      setDate(existing.date)
      setFiles(existing.files ?? [])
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
  const shown = expenseCategory({ category, custom: ownCategory ?? undefined }, state.info)
  // le fisse con i nomi scelti dal gruppo; quelle nascoste no, a meno che questa spesa la usi già
  const fixedList = groupFixedCategories(state.info, []).filter((c) => !c.hidden || (!ownCategory && category === c.key))
  const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  // quelle già usate nel gruppo, più quella di questa spesa se è nuova
  const ownList: { name: string; emoji: string }[] = groupLabels(state.info, state.expenses).map(({ name, emoji }) => ({ name, emoji }))
  if (ownCategory && !ownList.some((c) => sameName(c.name, ownCategory.name))) ownList.unshift(ownCategory)

  function pickCategory(c: GroupCategory, own: { name: string; emoji: string } | null) {
    setCategory(c)
    setOwnCategory(own)
    setCategoryTouched(true)
  }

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
    setStatus('Leggo lo scontrino…')
    try {
      const p = await readReceipt(ai, await receiptFromFile(file), { onStatus: setStatus })
      if (!p) return setError('Non riesco a leggere il totale: prova con una foto più nitida, dritta e con tutto lo scontrino.')
      setAmount(centsToInput(Math.round(p.totale * 100)))
      if (p.negozio && !title.trim()) writeTitle(p.negozio)
      if (p.data && /^\d{4}-\d{2}-\d{2}$/.test(p.data) && p.data <= today()) setDate(p.data)
      // più righe e più persone: si può dividere voce per voce (all'inizio ogni voce è di tutti)
      if (p.voci.length >= 2 && chosen.length > 1) setItems(p.voci.map((v) => ({ name: v.nome, price: Math.round(v.prezzo * 100), who: [...chosen] })))
      // lo scontrino letto resta anche come allegato, così gli altri lo vedono (si toglie con la ×)
      if (files.length < maxFiles) attachRead(file)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setReading(false)
      setStatus('')
    }
  }

  async function attachRead(file: File) {
    setAttaching(true)
    try {
      const meta = await uploadAttachment(id, file)
      uploaded.current.add(meta.id)
      setFiles((now) => [...now, meta])
    } catch {
      // l'allegato è un di più: se non parte, la spesa si salva lo stesso e lo si può riallegare a mano
    } finally {
      setAttaching(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!cents) return setError('Scrivi quanto è costato, per esempio 45,50.')
    if (!title.trim()) return setError('Scrivi per cosa è la spesa, per esempio «Spesa Esselunga».')
    if (!paidBy) return setError('Scegli chi ha pagato.')
    if (problem) return setError(problem)
    if (attaching) return setError('Aspetta un attimo: sto ancora allegando il file.')
    setBusy(true)
    saved.current = true
    // gli allegati tolti da questa spesa si cancellano anche dal server
    for (const f of editing?.files ?? []) if (!files.some((x) => x.id === f.id)) deleteAttachment(id, f.id)
    for (const f of uploaded.current) if (!files.some((x) => x.id === f)) deleteAttachment(id, f)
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
        // con una categoria scritta da voi quella fissa resta «altro»: è ciò che vede chi ha una versione vecchia
        category: ownCategory ? 'altro' : category,
        custom: ownCategory ?? undefined,
        files: files.length ? files : undefined,
      },
    ])
    // arrivando da «Aggiungi» si finisce nel gruppo: tornare indietro riaprirebbe un modulo vuoto
    if (params.has('importo') || params.has('titolo')) navigate(`/gruppi/${id}`, { replace: true })
    else navigate(-1)
  }

  async function remove() {
    if (!editing || !confirm('Eliminare questa spesa per tutto il gruppo?')) return
    await saveRecords(id, [{ ...editing, deleted: true }])
    for (const f of [...(editing.files ?? []), ...files]) deleteAttachment(id, f.id)
    saved.current = true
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
          {canPhoto && <ReceiptButton busy={reading} onFile={readPhoto} className="grid size-12 shrink-0 place-items-center rounded-xl bg-card text-ink active:bg-fill" />}
        </div>
        {reading && status && (
          <p role="status" className="-mt-3 px-1 text-sm text-muted">
            {status}
          </p>
        )}

        <FileEditor groupId={id} files={files} onChange={setFiles} onUpload={(f) => uploaded.current.add(f.id)} busyExternal={attaching} />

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

        {items && cents > 0 && (
          <ItemSplit
            items={items}
            people={people}
            me={me}
            total={cents}
            onChange={setItems}
            onClose={() => setItems(null)}
            onApply={(byItem) => {
              setAmong(Object.keys(byItem))
              setMode('cifre')
              setCustom(Object.fromEntries(Object.entries(byItem).map(([m, v]) => [m, centsToInput(v)])))
              setItems(null)
            }}
          />
        )}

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
          <Disclosure summary={`${shown.emoji} ${shown.label} · ${dayLabel(date)}`}>
            <div className="flex flex-wrap gap-2">
              {fixedList.map((c) => (
                <CategoryChip key={c.key} on={!ownCategory && category === c.key} onClick={() => pickCategory(c.key, null)} emoji={c.emoji}>
                  {c.label}
                </CategoryChip>
              ))}
              {ownList.map((c) => (
                <CategoryChip key={c.name} on={!!ownCategory && sameName(ownCategory.name, c.name)} onClick={() => pickCategory('altro', c)} emoji={c.emoji}>
                  {c.name}
                </CategoryChip>
              ))}
              {/* la categoria che manca si crea qui, come in «Aggiungi»: la vedono tutti nel gruppo */}
              {!creating && (
                <CategoryChip on={false} onClick={() => setCreating(true)}>
                  <Plus className="size-5" aria-hidden="true" />
                  Nuova
                </CategoryChip>
              )}
            </div>
            {creating && (
              <NewCategory
                income={false}
                // se il titolo è una parola o due («palestra»), è probabilmente il nome che cerchi
                initialName={/\d/.test(title) || title.trim().split(/\s+/).length > 2 ? '' : title.trim().charAt(0).toUpperCase() + title.trim().slice(1)}
                onCreated={async (cid) => {
                  // la stessa categoria entra anche tra le tue, così la tua parte nel mese finisce lì
                  const c = await db.categories.get(cid)
                  if (c) {
                    const fixed = fixedCategoryNamed(c.name, state.info)
                    if (fixed) pickCategory(fixed, null)
                    else pickCategory('altro', { name: c.name, emoji: c.emoji })
                  }
                  setCreating(false)
                }}
                onCancel={() => setCreating(false)}
              />
            )}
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

/** lo scontrino letto voce per voce: per ogni riga chi l'ha presa, e sotto quanto tocca a ciascuno */
function ItemSplit({
  items,
  people,
  me,
  total,
  onChange,
  onApply,
  onClose,
}: {
  items: ReceiptItem[]
  people: GroupMember[]
  me: string
  total: number
  onChange: (items: ReceiptItem[]) => void
  onApply: (shares: Record<string, number>) => void
  onClose: () => void
}) {
  const shares = splitByItems(total, items)
  const nobody = items.filter((it) => it.price > 0 && !it.who.length).length
  // le righe lette non fanno il totale: può essere una riga letta male (o il servizio non scritto), meglio dirlo
  const itemsSum = items.reduce((s, it) => s + it.price, 0)
  const gap = Math.abs(itemsSum - total) > Math.max(10, Math.round(total / 100))
  const name = (id: string) => (id === me ? 'Tu' : (people.find((m) => m.id === id)?.name ?? 'Qualcuno'))
  const toggle = (i: number, id: string) => onChange(items.map((it, j) => (j === i ? { ...it, who: it.who.includes(id) ? it.who.filter((x) => x !== id) : [...it.who, id] } : it)))
  return (
    <div className="rounded-2xl bg-card">
      <div className="flex items-baseline justify-between gap-3 px-4 pt-4">
        <p className="text-base font-semibold">Dividi voce per voce</p>
        <button type="button" onClick={onClose} className="min-h-11 text-base text-muted">
          Lascia perdere
        </button>
      </div>
      <p className="px-4 text-sm text-muted">Tocca chi ha preso cosa. Sconti e differenze dello scontrino si dividono in proporzione.</p>
      {gap && (
        <p className="mx-4 mt-2 rounded-xl bg-warn-soft px-3 py-2 text-sm">
          Le voci fanno {eur(itemsSum)}, il totale è {eur(total)}: controlla che la cifra in alto sia giusta.
        </p>
      )}
      <ul className="mt-2 divide-y divide-line">
        {items.map((it, i) => (
          <li key={`${it.name}-${i}`} className="px-4 py-3">
            <p className="flex items-baseline justify-between gap-3 text-base">
              <span className="min-w-0 truncate">{it.name}</span>
              <span className={`shrink-0 font-semibold tabular-nums ${it.price < 0 ? 'text-saved-ink' : ''}`}>{eur(it.price)}</span>
            </p>
            {it.price > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Chi ha preso ${it.name}`}>
                {people.map((m) => {
                  const on = it.who.includes(m.id)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(i, m.id)}
                      className={`min-h-11 rounded-full px-3.5 text-base font-medium ${on ? 'bg-brand text-white' : 'bg-ink/[.07]'}`}
                    >
                      {m.id === me ? 'Tu' : m.name}
                    </button>
                  )
                })}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="border-t border-line px-4 py-3">
        <ul className="space-y-1 text-base">
          {Object.entries(shares).map(([id, v]) => (
            <li key={id} className="flex justify-between gap-3">
              <span>{name(id)}</span>
              <span className="font-semibold tabular-nums">{eur(v)}</span>
            </li>
          ))}
        </ul>
        {nobody > 0 && <p className="mt-2 text-sm text-warn-ink">{nobody === 1 ? 'Una voce non ha nessuno: la sua cifra si divide tra gli altri.' : `${nobody} voci non hanno nessuno: la loro cifra si divide tra gli altri.`}</p>}
        <Button onClick={() => onApply(shares)} disabled={!Object.keys(shares).length} className="mt-3 w-full">
          Usa questa divisione
        </Button>
      </div>
    </div>
  )
}

function CategoryChip({ on, onClick, emoji, children }: { on: boolean; onClick: () => void; emoji?: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={`flex h-11 items-center gap-1.5 rounded-full px-4 text-base font-medium ${on ? 'bg-brand text-white' : 'bg-ink/[.07]'}`}>
      {emoji && <span aria-hidden="true">{emoji}</span>}
      {children}
    </button>
  )
}

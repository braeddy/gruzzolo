import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { LoaderCircle, Plus, Sparkles, Trash2 } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { Button, ButtonLink, Chip, ErrorMessage, Notice, SaveButton, Segmented, SelectField } from '../components/ui'
import { TxAdvice } from '../components/TxAdvice'
import { describeTx } from '../components/TxRow'
import { groupOfTransaction } from '../lib/groups'
import { eur } from '../lib/money'
import { providers } from '../lib/ai'
import { receiptFromFile } from '../lib/receipt'
import { ReceiptButton } from '../components/ReceiptButton'
import { NewCategory } from '../components/NewCategory'
import { parseWithAi } from '../lib/assistant'
import { db, newId, nowIso, type Frequency, type Transaction, type TxKind } from '../lib/db'
import { addDays, today } from '../lib/dates'
import { balances, isLiquid } from '../lib/finance'
import { findCategory, frequencies, mainAccount } from '../lib/labels'
import { centsToInput, parseAmount } from '../lib/money'
import { deleteTransaction, nextOccurrence, saveTransaction } from '../lib/ops'
import { guessCategory, quickParse } from '../lib/quickParse'
import { useData } from '../lib/useData'

type Mode = 'uscita' | 'entrata' | 'trasferimento'

// Il modulo più usato dell'app: cifra, per cosa, fatto. Un campo solo per la descrizione: capisce la categoria mentre scrivi
// e, se scrivi tutta la frase («benzina 50 € ieri»), riempie da solo il resto. Quello che serve di rado sta in «Altre opzioni».
export function TransactionEditPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const data = useData()
  const [loaded, setLoaded] = useState(false)
  const [kind, setKind] = useState<TxKind>((params.get('tipo') as TxKind) || 'uscita')
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState<string | undefined>()
  const [categoryTouched, setCategoryTouched] = useState(false)
  const [allCategories, setAllCategories] = useState(false)
  const [creating, setCreating] = useState(false)
  const [accountId, setAccountId] = useState(params.get('conto') ?? '')
  const [toAccountId, setToAccountId] = useState(params.get('verso') ?? '')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [repeat, setRepeat] = useState<Frequency | ''>('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [thinking, setThinking] = useState(false)
  /** a che punto è l'AI («Leggo lo scontrino…»): uno scontrino può prendere qualche secondo */
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  // modifica: carica il movimento una sola volta
  useEffect(() => {
    if (!data || loaded) return
    if (id) {
      const t = data.transactions.find((x) => x.id === id)
      if (!t) {
        navigate('/movimenti', { replace: true })
        return
      }
      setKind(t.kind)
      setAmount(centsToInput(t.amount))
      setCategoryId(t.categoryId)
      setCategoryTouched(true)
      setAccountId(t.accountId)
      setToAccountId(t.toAccountId ?? '')
      setDate(t.date)
      setNote(t.note)
    } else {
      // valori arrivati dall'indirizzo (scorciatoia di Siri, widget, link): ?importo=12,50&categoria=spesa&nota=...
      const importo = params.get('importo')
      if (importo && !amount) setAmount(importo.replace('.', ','))
      const nota = params.get('nota')
      if (nota && !note) setNote(nota)
      const cat = params.get('categoria')
      if (cat && !categoryId) {
        const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
        const found = data.categories.find((c) => !c.archived && norm(c.name) === norm(cat)) ?? data.categories.find((c) => !c.archived && norm(c.name).includes(norm(cat)))
        if (found) {
          setCategoryId(found.id)
          setCategoryTouched(true)
        }
      }
      const giorno = params.get('data')
      if (giorno && /^\d{4}-\d{2}-\d{2}$/.test(giorno)) setDate(giorno)
      if (!accountId) {
        // un trasferimento verso un salvadanaio parte dal conto principale
        setAccountId(mainAccount(data)?.id ?? '')
      }
      if (!params.get('verso') && kind === 'trasferimento') setToAccountId('')
    }
    setLoaded(true)
  }, [data, id, loaded, navigate, accountId, kind, params, amount, note, categoryId])

  if (!data || !loaded) return <Splash />

  // la tua parte di una spesa di gruppo: si cambia solo dal gruppo, altrimenti verrebbe riscritta
  const fromGroup = id ? groupOfTransaction(data.groups, id) : undefined
  const groupTx = fromGroup ? data.transactions.find((t) => t.id === id) : undefined
  if (fromGroup && groupTx) {
    const d = describeTx(data, groupTx)
    return (
      <Screen title="Movimento del gruppo" back="/movimenti">
        <div className="rounded-2xl bg-card p-4 text-center">
          <p className="text-3xl" aria-hidden="true">
            {d.emoji}
          </p>
          <p className="mt-2 text-lg font-bold">{d.title}</p>
          <p className="text-[2rem] font-bold tabular-nums">{eur(groupTx.amount)}</p>
          <p className="text-base text-muted">{d.detail}</p>
        </div>
        <Notice className="mt-4">
          Arriva dal gruppo «{fromGroup.emoji} {fromGroup.name}» e si aggiorna da solo: per cambiarlo, modifica la spesa nel gruppo.
        </Notice>
        <ButtonLink to={`/gruppi/${fromGroup.id}`} className="mt-4 w-full">
          Apri il gruppo
        </ButtonLink>
      </Screen>
    )
  }

  // un movimento di quando gli investimenti passavano dal mese: resta in elenco, si può solo eliminare
  if (id && (kind === 'investimento' || kind === 'disinvestimento')) {
    const old = data.transactions.find((t) => t.id === id)
    return (
      <Screen title="Movimento" back="/movimenti">
        <div className="rounded-2xl bg-card p-4 text-center">
          <p className="text-lg font-bold">{old?.note || (kind === 'investimento' ? 'Investimento' : 'Disinvestimento')}</p>
          <p className="text-[2rem] font-extrabold">{eur(old?.amount ?? 0)}</p>
          <p className="text-base text-muted">{date}</p>
        </div>
        <Notice className="mt-4">È un movimento di una versione precedente e conta tra i soldi messi da parte in quel mese. Adesso gli investimenti stanno nella loro pagina, fuori dal mese.</Notice>
        <Button
          variant="danger"
          className="mt-4 w-full"
          onClick={async () => {
            if (!confirm('Eliminare questo movimento?')) return
            await deleteTransaction(id)
            navigate(-1)
          }}
        >
          <Trash2 className="size-5" aria-hidden="true" />
          Elimina movimento
        </Button>
      </Screen>
    )
  }

  const ai = data.settings.ai
  const canPhoto = !!ai && providers[ai.provider].vision
  const accounts = data.accounts.filter((a) => a.kind !== 'gruppo' && (!a.archived || a.id === accountId || a.id === toAccountId))
  const mode = kind as Mode
  const categories = data.categories.filter((c) => !c.archived && (kind === 'entrata' ? c.group === 'entrata' : c.group !== 'entrata'))

  // prima le categorie che usi di più: con una mano si arriva quasi sempre alla giusta senza scorrere
  const used = new Map<string, number>()
  for (const t of data.transactions.slice(0, 300)) if (t.categoryId) used.set(t.categoryId, (used.get(t.categoryId) ?? 0) + 1)
  const ranked = [...categories].sort((a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0) || a.order - b.order)
  const shown = allCategories ? ranked : ranked.filter((c, i) => i < 7 || c.id === categoryId)

  const liquidFirst = [...accounts].sort((a, b) => Number(isLiquid(b)) - Number(isLiquid(a)))
  // le entrate arrivano su conti e contanti; una spesa può anche uscire da un salvadanaio (le monete del salvadanaio vero,
  // prese per un piccolo acquisto): è una spesa come le altre e il salvadanaio scende
  const sources =
    kind === 'trasferimento'
      ? liquidFirst
      : liquidFirst.filter((a) => isLiquid(a) || (kind === 'uscita' && a.kind === 'salvadanaio') || a.id === accountId)
  const saved = id ? data.transactions.find((t) => t.id === id) : undefined
  const fromPot = kind === 'uscita' ? sources.find((a) => a.id === accountId && a.kind === 'salvadanaio') : undefined
  // dentro il salvadanaio non c'è abbastanza: lo si dice, ma si può salvare lo stesso (magari non avevi segnato tutto)
  const potLeft = fromPot ? (balances(data).get(fromPot.id) ?? 0) + (saved?.accountId === fromPot.id && saved.kind === 'uscita' ? saved.amount : 0) : 0
  const potShort = fromPot && (parseAmount(amount) ?? 0) > potLeft

  function setMode(m: Mode) {
    setKind(m)
    setCategoryId(undefined)
    setCategoryTouched(false)
    setError('')
  }

  function applyParsed(p: { kind: 'uscita' | 'entrata'; amount: number; categoryId?: string; accountId?: string; date?: string; note?: string }) {
    setKind(p.kind)
    setAmount(centsToInput(p.amount))
    if (p.categoryId) setCategoryId(p.categoryId)
    if (p.accountId) setAccountId(p.accountId)
    if (p.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && p.date <= today()) setDate(p.date)
    if (p.note !== undefined) setNote(p.note)
  }

  function writeNote(text: string) {
    setNote(text)
    setMessage('')
    if (categoryTouched || kind !== 'uscita' || !data) return
    const guess = guessCategory(text, data.categories)
    if (guess) setCategoryId(guess.id)
  }

  /** «benzina 50 € ieri» scritto nella descrizione: se la cifra manca ancora, riempie da solo cifra, giorno e categoria */
  function readSentence() {
    if (!data || amount.trim() || !/\d/.test(note)) return
    const q = quickParse(note, data.categories)
    if (q) applyParsed(q)
  }

  /** frasi più difficili e scontrini: li legge l'AI */
  async function askAi(file?: File) {
    if (!ai || !data) return
    setMessage('')
    setThinking(true)
    setStatus(file ? 'Leggo lo scontrino…' : 'Leggo la frase…')
    try {
      const p = await parseWithAi(ai, note, file ? await receiptFromFile(file) : undefined, { onStatus: setStatus })
      if (!p) {
        setMessage(file ? 'Non riesco a leggere il totale: prova con una foto più nitida, dritta e con tutto lo scontrino.' : 'Non ho trovato un importo in questa frase.')
        return
      }
      const parsedKind = p.tipo === 'entrata' ? 'entrata' : 'uscita'
      const account = p.conto ? data.accounts.find((a) => !a.archived && a.name.toLowerCase() === String(p.conto).toLowerCase()) : undefined
      applyParsed({ kind: parsedKind, amount: Math.round(p.importo * 100), categoryId: findCategory(data, p.categoria, parsedKind)?.id, accountId: account?.id, date: p.data, note: p.nota })
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setThinking(false)
      setStatus('')
    }
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!data) return
    setError('')
    const cents = parseAmount(amount)
    if (!cents) return setError('Scrivi quanto, per esempio 12,50.')
    if (!accountId) return setError('Scegli il conto.')
    if (kind === 'trasferimento' && (!toAccountId || toAccountId === accountId)) return setError('Scegli dove spostare i soldi.')
    setBusy(true)
    const tx: Omit<Transaction, 'id' | 'createdAt'> & { id?: string } = {
      id,
      kind,
      amount: cents,
      accountId,
      toAccountId: kind === 'trasferimento' ? toAccountId : undefined,
      categoryId: kind === 'uscita' || kind === 'entrata' ? (categoryId ?? findCategory(data, kind === 'entrata' ? 'Altre entrate' : 'Altro', kind)?.id) : undefined,
      date,
      note: note.trim(),
      recurringId: id ? data.transactions.find((t) => t.id === id)?.recurringId : undefined,
      debtId: id ? data.transactions.find((t) => t.id === id)?.debtId : undefined,
    }
    if (repeat && !id) {
      const recurringId = newId()
      await db.recurring.add({
        id: recurringId,
        kind: tx.kind,
        amount: tx.amount,
        accountId: tx.accountId,
        toAccountId: tx.toAccountId,
        categoryId: tx.categoryId,
        note: tx.note,
        frequency: repeat,
        anchorDay: Number(date.slice(8)),
        nextDate: nextOccurrence({ frequency: repeat, anchorDay: Number(date.slice(8)) }, date),
        active: true,
        createdAt: nowIso(),
      })
      tx.recurringId = recurringId
    }
    await saveTransaction(tx)
    navigate(-1)
  }

  async function remove() {
    if (!id || !confirm('Eliminare questo movimento?')) return
    await deleteTransaction(id)
    navigate(-1)
  }

  return (
    <Screen title={id ? 'Modifica' : 'Nuovo movimento'} back="/" right={<SaveButton form="movimento" busy={busy} />}>
      <form id="movimento" onSubmit={submit} className="space-y-5">
        <Segmented<Mode>
          label="Tipo di movimento"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'uscita', label: 'Uscita' },
            { value: 'entrata', label: 'Entrata' },
            { value: 'trasferimento', label: 'Sposta' },
          ]}
        />

        {/* tutta la riga apre il campo dell'importo: il campo vuoto è largo quanto lo «0», e toccando lì accanto
            si finiva nella descrizione qui sotto, con la tastiera completa invece di quella dei numeri */}
        <label htmlFor="importo" className="flex min-h-20 cursor-text items-baseline justify-center gap-1 py-3">
          <input
            id="importo"
            inputMode="decimal"
            enterKeyHint="next"
            autoComplete="off"
            placeholder="0"
            aria-label="Importo in euro"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
            autoFocus={!id}
            style={{ width: `${Math.max(1, amount.length) + 0.6}ch` }}
            className="max-w-[80%] bg-transparent text-center text-[3.25rem] leading-none font-extrabold tracking-tight outline-none placeholder:text-muted/40"
          />
          <span className="text-3xl font-bold text-muted">€</span>
        </label>

        {kind !== 'trasferimento' && (
          <div>
            <div className="flex items-center gap-1 rounded-xl bg-card pr-1 focus-within:ring-2 focus-within:ring-brand/30">
              <input
                value={note}
                onChange={(e) => writeNote(e.target.value)}
                onBlur={readSentence}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    readSentence()
                  }
                }}
                placeholder="Per cosa? Es. benzina 50 € ieri"
                aria-label="Per cosa"
                className="h-12 min-w-0 flex-1 bg-transparent pl-4 text-base outline-none placeholder:text-muted"
              />
              {thinking && <LoaderCircle className="mr-2 size-5 shrink-0 animate-spin text-muted" aria-hidden="true" />}
              {!thinking && !!ai && note.trim().length > 2 && !amount && (
                <button type="button" onClick={() => askAi()} aria-label="Fatti aiutare dall’AI a capire la frase" className="grid size-11 shrink-0 place-items-center rounded-full text-brand-ink active:bg-fill">
                  <Sparkles className="size-5" aria-hidden="true" />
                </button>
              )}
              {!thinking && canPhoto && <ReceiptButton busy={false} onFile={(f) => askAi(f)} className="grid size-11 shrink-0 place-items-center rounded-full text-ink active:bg-fill" />}
            </div>
            {thinking && status && (
              <p role="status" className="mt-2 px-1 text-sm text-muted">
                {status}
              </p>
            )}
            {message && <p className="mt-2 px-1 text-sm text-bad-ink">{message}</p>}
          </div>
        )}

        {(kind === 'uscita' || kind === 'entrata') && (
          <fieldset>
            <legend className="sr-only">Categoria</legend>
            <div className="flex flex-wrap gap-2">
              {shown.map((c) => (
                <Chip
                  key={c.id}
                  active={categoryId === c.id}
                  onClick={() => {
                    setCategoryId(c.id)
                    setCategoryTouched(true)
                  }}
                >
                  <span aria-hidden="true">{c.emoji}</span>
                  {c.name}
                </Chip>
              ))}
              {ranked.length > 7 && !allCategories && <Chip onClick={() => setAllCategories(true)}>Altre…</Chip>}
              {/* la categoria che manca si crea qui, senza lasciare la spesa a metà */}
              {!creating && (
                <Chip onClick={() => setCreating(true)}>
                  <Plus className="size-5" aria-hidden="true" />
                  Nuova
                </Chip>
              )}
            </div>
            {creating && (
              <NewCategory
                income={kind === 'entrata'}
                // se la descrizione è una parola o due («palestra»), è probabilmente il nome che cerchi
                initialName={/\d/.test(note) || note.trim().split(/\s+/).length > 2 ? '' : note.trim().charAt(0).toUpperCase() + note.trim().slice(1)}
                onCreated={(newId) => {
                  setCategoryId(newId)
                  setCategoryTouched(true)
                  setCreating(false)
                }}
                onCancel={() => setCreating(false)}
              />
            )}
          </fieldset>
        )}

        {/* da dove escono i soldi, subito sotto la categoria: conto, contanti o (per le spese) un salvadanaio */}
        {kind !== 'trasferimento' && sources.length > 1 && (
          <fieldset>
            <legend className="mb-2 text-base font-medium">{kind === 'entrata' ? 'Sul conto' : sources.some((a) => a.kind === 'salvadanaio') ? 'Da dove li prendi' : 'Dal conto'}</legend>
            <div className="flex flex-wrap gap-2">
              {sources.map((a) => (
                <Chip key={a.id} active={accountId === a.id} onClick={() => setAccountId(a.id)}>
                  {a.emoji} {a.name}
                </Chip>
              ))}
            </div>
            {potShort && fromPot && (
              <p className="mt-2 text-sm text-warn-ink">
                In «{fromPot.name}» risultano {eur(Math.max(0, potLeft))}: se ci sono più monete, puoi salvare lo stesso.
              </p>
            )}
          </fieldset>
        )}

        {kind === 'trasferimento' && (
          <>
            <fieldset>
              <legend className="mb-2 text-base font-medium">Da</legend>
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
                {sources.map((a) => (
                  <Chip key={a.id} active={accountId === a.id} onClick={() => setAccountId(a.id)}>
                    {a.emoji} {a.name}
                  </Chip>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-base font-medium">Verso</legend>
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
                {accounts
                  .filter((a) => a.id !== accountId)
                  .sort((a, b) => Number(b.kind === 'salvadanaio') - Number(a.kind === 'salvadanaio'))
                  .map((a) => (
                    <Chip key={a.id} active={toAccountId === a.id} onClick={() => setToAccountId(a.id)}>
                      {a.emoji} {a.name}
                    </Chip>
                  ))}
              </div>
            </fieldset>
          </>
        )}

        <fieldset>
          <legend className="mb-2 text-base font-medium">Quando</legend>
          <div className="flex flex-wrap items-center gap-2">
            <Chip active={date === today()} onClick={() => setDate(today())}>
              Oggi
            </Chip>
            <Chip active={date === addDays(today(), -1)} onClick={() => setDate(addDays(today(), -1))}>
              Ieri
            </Chip>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Altro giorno" className="h-11 rounded-full bg-ink/[.07] px-3 text-base" />
          </div>
        </fieldset>

        {/* la scorciatoia per i gruppi: cifra e nota già scritte passano con te */}
        {!id && kind === 'uscita' && data.groups.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base text-muted">Da dividere con</span>
            {data.groups.map((g) => (
              <Link
                key={g.id}
                to={`/gruppi/${g.id}/spesa?${new URLSearchParams({ importo: amount, titolo: note, data: date })}`}
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-friends-soft px-4 text-base font-medium text-friends-ink"
              >
                <span aria-hidden="true">{g.emoji}</span>
                {g.name}
              </Link>
            ))}
          </div>
        )}

        {/* una volta stava in «Altre opzioni»: si vede sempre, così non si dimentica (scelta del proprietario) */}
        {!id && (
          <SelectField label="Si ripete" value={repeat} onChange={(e) => setRepeat(e.target.value as Frequency | '')}>
            <option value="">Mai</option>
            {(Object.keys(frequencies) as Frequency[])
              .filter((f) => f !== 'personalizzata')
              .map((f) => (
                <option key={f} value={f}>
                  {frequencies[f]}
                </option>
              ))}
          </SelectField>
        )}

        {error && <ErrorMessage>{error}</ErrorMessage>}
      </form>

      {id && kind === 'uscita' && <TxAdvice data={data} txId={id} />}
      {id && (
        <Button variant="danger" onClick={remove} className="mt-5 w-full">
          <Trash2 className="size-5" aria-hidden="true" />
          Elimina movimento
        </Button>
      )}
    </Screen>
  )
}

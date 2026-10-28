import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Camera, Sparkles, Trash2 } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { Button, ButtonLink, Chip, ErrorMessage, Notice, Segmented, SelectField, TextField } from '../components/ui'
import { TxAdvice } from '../components/TxAdvice'
import { describeTx } from '../components/TxRow'
import { groupOfTransaction } from '../lib/groups'
import { eur } from '../lib/money'
import { providers, shrinkImage } from '../lib/ai'
import { findCategory, mainAccount, parseWithAi } from '../lib/assistant'
import { db, newId, nowIso, type Frequency, type Transaction, type TxKind } from '../lib/db'
import { addDays, today } from '../lib/dates'
import { isLiquid } from '../lib/finance'
import { frequencies } from '../lib/labels'
import { centsToInput, parseAmount } from '../lib/money'
import { deleteTransaction, nextOccurrence, saveTransaction } from '../lib/ops'
import { quickParse } from '../lib/quickParse'
import { useData } from '../lib/useData'

type Mode = 'uscita' | 'entrata' | 'trasferimento' | 'investimento'

export function TransactionEditPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const data = useData()
  const [loaded, setLoaded] = useState(false)
  const [kind, setKind] = useState<TxKind>((params.get('tipo') as TxKind) || 'uscita')
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState<string | undefined>()
  const [accountId, setAccountId] = useState(params.get('conto') ?? '')
  const [toAccountId, setToAccountId] = useState(params.get('verso') ?? '')
  const [quantity, setQuantity] = useState('')
  const [holdingId, setHoldingId] = useState(params.get('investimento') ?? '')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [repeat, setRepeat] = useState<Frequency | ''>('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)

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
      setAccountId(t.accountId)
      setToAccountId(t.toAccountId ?? '')
      setHoldingId(t.holdingId ?? '')
      setQuantity(t.quantity ? String(t.quantity).replace('.', ',') : '')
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
        if (found) setCategoryId(found.id)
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
        <div className="rounded-2xl border border-line bg-card p-4 text-center shadow-card">
          <p className="text-3xl" aria-hidden="true">
            {d.emoji}
          </p>
          <p className="mt-2 text-lg font-bold">{d.title}</p>
          <p className="text-[2rem] font-bold tabular-nums">{eur(groupTx.amount)}</p>
          <p className="text-base text-muted">{d.detail}</p>
        </div>
        <Notice className="mt-4">
          Questo movimento arriva dal gruppo «{fromGroup.emoji} {fromGroup.name}»: si aggiorna da solo. Per cambiarlo, modifica la spesa nel gruppo.
        </Notice>
        <ButtonLink to={`/gruppi/${fromGroup.id}`} className="mt-4 w-full">
          Apri il gruppo
        </ButtonLink>
      </Screen>
    )
  }

  const accounts = data.accounts.filter((a) => a.kind !== 'gruppo' && (!a.archived || a.id === accountId || a.id === toAccountId))
  const holdings = data.holdings.filter((h) => !h.archived || h.id === holdingId)
  const mode: Mode = kind === 'disinvestimento' ? 'investimento' : (kind as Mode)
  const holding = data.holdings.find((h) => h.id === holdingId)
  /** investimento con prezzo automatico: servono le quote */
  const tracked = (kind === 'investimento' || kind === 'disinvestimento') && !!holding?.symbol
  const cents = parseAmount(amount)
  const catGroup = kind === 'entrata' ? 'entrata' : 'uscita'
  const categories = data.categories.filter((c) => !c.archived && (catGroup === 'entrata' ? c.group === 'entrata' : c.group !== 'entrata'))

  function setMode(m: Mode) {
    setKind(m)
    setCategoryId(undefined)
    setError('')
  }

  function applyParsed(p: { kind: 'uscita' | 'entrata'; amount: number; categoryId?: string; accountId?: string; date?: string; note?: string }) {
    setKind(p.kind)
    setAmount(centsToInput(p.amount))
    setCategoryId(p.categoryId)
    if (p.accountId) setAccountId(p.accountId)
    if (p.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && p.date <= today()) setDate(p.date)
    if (p.note) setNote(p.note)
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!data) return
    setError('')
    const cents = parseAmount(amount)
    if (!cents) return setError('Scrivi un importo valido, per esempio 12,50.')
    if (!accountId) return setError('Scegli il conto.')
    if (kind === 'trasferimento' && (!toAccountId || toAccountId === accountId)) return setError('Scegli un conto di destinazione diverso.')
    if ((kind === 'investimento' || kind === 'disinvestimento') && !holdingId) return setError('Scegli l’investimento (o crealo prima in Investimenti).')
    const qty = quantity.trim() ? Number(quantity.trim().replace(/\./g, '').replace(',', '.')) : undefined
    if (qty !== undefined && !(qty > 0)) return setError('Il numero di quote non è valido (es. 2 oppure 0,015).')
    if (tracked && qty === undefined) return setError('Scrivi quante quote hai comprato o venduto: serve per calcolare il valore.')
    setBusy(true)
    const tx: Omit<Transaction, 'id' | 'createdAt'> & { id?: string } = {
      id,
      kind,
      amount: cents,
      accountId,
      toAccountId: kind === 'trasferimento' ? toAccountId : undefined,
      holdingId: kind === 'investimento' || kind === 'disinvestimento' ? holdingId : undefined,
      quantity: tracked ? qty : undefined,
      categoryId: kind === 'uscita' || kind === 'entrata' ? (categoryId ?? findCategory(data, kind === 'entrata' ? 'Altre entrate' : 'Altro', kind)?.id) : undefined,
      date,
      note: note.trim(),
      recurringId: id ? data.transactions.find((t) => t.id === id)?.recurringId : undefined,
    }
    if (repeat && !id) {
      const recurringId = newId()
      await db.recurring.add({
        id: recurringId,
        kind: tx.kind,
        amount: tx.amount,
        accountId: tx.accountId,
        toAccountId: tx.toAccountId,
        holdingId: tx.holdingId,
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

  const liquidFirst = [...accounts].sort((a, b) => Number(isLiquid(b)) - Number(isLiquid(a)))

  return (
    <Screen
      title={id ? 'Modifica movimento' : 'Nuovo movimento'}
      back="/"
      right={
        <button type="button" onClick={() => submit()} disabled={busy} className="px-3 text-lg font-semibold text-brand disabled:opacity-40">
          Salva
        </button>
      }
    >
      {!id && <SmartInput onParsed={applyParsed} />}
      {id && kind === 'uscita' && <TxAdvice data={data} txId={id} />}

      <form onSubmit={submit} className="space-y-5">
        <Segmented<Mode>
          label="Tipo di movimento"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'uscita', label: 'Uscita' },
            { value: 'entrata', label: 'Entrata' },
            { value: 'trasferimento', label: 'Sposta' },
            { value: 'investimento', label: 'Investi' },
          ]}
        />

        <div className="text-center">
          <label htmlFor="importo" className="text-sm font-semibold text-muted">
            Importo
          </label>
          <div className="mt-1 flex items-baseline justify-center gap-1">
            <input
              id="importo"
              ref={amountRef}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
              autoFocus={!id}
              className="w-full max-w-[240px] bg-transparent text-center text-5xl font-bold tracking-tight outline-none placeholder:text-fill-strong"
            />
            <span className="text-3xl font-bold text-muted">€</span>
          </div>
        </div>

        {(kind === 'uscita' || kind === 'entrata') && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Categoria</legend>
            <div className="grid grid-cols-4 gap-2">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryId(c.id)}
                  aria-pressed={categoryId === c.id}
                  className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center transition ${categoryId === c.id ? 'border-brand bg-brand-soft ring-2 ring-brand' : 'border-line bg-card hover:bg-fill active:bg-fill'}`}
                >
                  <span className="text-2xl" aria-hidden="true">
                    {c.emoji}
                  </span>
                  <span className="line-clamp-2 text-xs leading-tight">{c.name}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {kind === 'investimento' || kind === 'disinvestimento' ? (
          <>
            <Segmented
              label="Compri o vendi"
              value={kind}
              onChange={(v) => setKind(v)}
              options={[
                { value: 'investimento', label: 'Compro / verso' },
                { value: 'disinvestimento', label: 'Vendo / ritiro' },
              ]}
            />
            <SelectField label="Investimento" value={holdingId} onChange={(e) => setHoldingId(e.target.value)}>
              <option value="">Scegli…</option>
              {holdings.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </SelectField>
            {tracked && (
              <TextField
                label={kind === 'investimento' ? 'Quote comprate' : 'Quote vendute'}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                inputMode="decimal"
                placeholder="Es. 2 oppure 0,015"
                hint={
                  holding?.price
                    ? `Prezzo attuale ${holding.price.toLocaleString('it-IT', { maximumFractionDigits: 2 })} €${cents ? ` → circa ${(cents / 100 / holding.price).toLocaleString('it-IT', { maximumFractionDigits: 4 })} quote` : ''}`
                    : undefined
                }
              />
            )}
          </>
        ) : null}

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">
            {kind === 'trasferimento' ? 'Da' : kind === 'entrata' || kind === 'disinvestimento' ? 'Sul conto' : 'Dal conto'}
          </legend>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {liquidFirst.map((a) => (
              <Chip key={a.id} active={accountId === a.id} onClick={() => setAccountId(a.id)}>
                {a.emoji} {a.name}
              </Chip>
            ))}
          </div>
        </fieldset>

        {kind === 'trasferimento' && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Verso</legend>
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
        )}

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Quando</legend>
          <div className="flex flex-wrap items-center gap-2">
            <Chip active={date === today()} onClick={() => setDate(today())}>
              Oggi
            </Chip>
            <Chip active={date === addDays(today(), -1)} onClick={() => setDate(addDays(today(), -1))}>
              Ieri
            </Chip>
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Altra data"
              className="h-9 rounded-full border border-line bg-card px-3 text-base"
            />
          </div>
        </fieldset>

        <TextField label="Nota" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Es. Pizza con Marco" />

        {!id && (
          <SelectField label="Ripeti" value={repeat} onChange={(e) => setRepeat(e.target.value as Frequency | '')} hint="Per stipendio, affitto, abbonamenti, PAC: si registrerà da solo.">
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
        <Button type="submit" busy={busy} className="w-full">
          Salva
        </Button>
        {id && (
          <Button variant="danger" onClick={remove} className="w-full">
            <Trash2 className="size-5" aria-hidden="true" />
            Elimina movimento
          </Button>
        )}
      </form>
    </Screen>
  )
}

/** "scrivi o fotografa": compila il modulo da una frase o da uno scontrino */
function SmartInput({
  onParsed,
}: {
  onParsed: (p: { kind: 'uscita' | 'entrata'; amount: number; categoryId?: string; accountId?: string; date?: string; note?: string }) => void
}) {
  const data = useData()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  if (!data) return null
  const ai = data.settings.ai
  const canPhoto = !!ai && providers[ai.provider].vision

  async function run(image?: string) {
    if (!data) return
    setMessage('')
    if (!text.trim() && !image) return
    setBusy(true)
    try {
      if (ai) {
        const p = await parseWithAi(ai, text, image)
        if (!p) {
          setMessage(image ? 'Non riesco a leggere un importo nella foto. Prova con una foto più nitida.' : 'Non ho trovato un importo. Prova con «pizza 12 € ieri».')
          return
        }
        const kind = p.tipo === 'entrata' ? 'entrata' : 'uscita'
        const account = p.conto ? data.accounts.find((a) => !a.archived && a.name.toLowerCase() === String(p.conto).toLowerCase()) : undefined
        onParsed({
          kind,
          amount: Math.round(p.importo * 100),
          categoryId: findCategory(data, p.categoria, kind)?.id,
          accountId: account?.id,
          date: p.data,
          note: p.nota,
        })
        setText('')
        return
      }
      const q = quickParse(text, data.categories)
      if (!q) setMessage('Non ho trovato un importo. Prova con «pizza 12 € ieri».')
      else {
        onParsed(q)
        setText('')
      }
    } catch (e) {
      // se l'AI non risponde, prova almeno a capire da solo
      const q = text ? quickParse(text, data.categories) : null
      if (q) onParsed(q)
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-5 rounded-2xl bg-gradient-to-br from-brand-soft to-info-soft p-3">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 shrink-0 text-brand" aria-hidden="true" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              run()
            }
          }}
          placeholder="Scrivi: «benzina 50 € ieri»"
          aria-label="Descrivi il movimento"
          className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        {canPhoto && (
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Fotografa lo scontrino"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-card active:bg-fill"
            >
              <Camera className="size-5" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) run(await shrinkImage(f))
              }}
            />
          </>
        )}
        <Button size="sm" onClick={() => run()} busy={busy} disabled={!text.trim() && !busy}>
          Compila
        </Button>
      </div>
      {message && <p className="mt-2 text-sm text-bad-ink">{message}</p>}
      {!ai && !message && <p className="mt-1 text-sm text-muted">Con l’AI collegata capisco frasi più complesse e leggo gli scontrini.</p>}
    </div>
  )
}

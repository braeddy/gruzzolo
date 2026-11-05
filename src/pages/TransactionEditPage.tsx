import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Camera, ChevronRight, Sparkles, Trash2 } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { Button, ButtonLink, Chip, ErrorMessage, IconTile, Notice, Segmented, SelectField, TextField } from '../components/ui'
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

type Mode = 'uscita' | 'entrata' | 'trasferimento'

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

  // un movimento di quando l'app seguiva anche gli investimenti: resta in elenco, si può solo eliminare
  if (id && (kind === 'investimento' || kind === 'disinvestimento')) {
    const old = data.transactions.find((t) => t.id === id)
    return (
      <Screen title="Movimento" back="/movimenti">
        <div className="rounded-2xl border border-line bg-card p-4 text-center shadow-card">
          <p className="text-lg font-bold">{old?.note || (kind === 'investimento' ? 'Investimento' : 'Disinvestimento')}</p>
          <p className="text-[2rem] font-extrabold">{eur(old?.amount ?? 0)}</p>
          <p className="text-base text-muted">{date}</p>
        </div>
        <Notice className="mt-4">L’app non segue più gli investimenti: questo movimento conta tra i soldi messi da parte in quel mese. Se non ti serve puoi eliminarlo.</Notice>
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

  const accounts = data.accounts.filter((a) => a.kind !== 'gruppo' && (!a.archived || a.id === accountId || a.id === toAccountId))
  const mode = kind as Mode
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

  const liquidFirst = [...accounts].sort((a, b) => Number(isLiquid(b)) - Number(isLiquid(a)))
  // spese ed entrate passano da conti e contanti: i salvadanai si scelgono solo per spostare i soldi
  const sources = kind === 'trasferimento' ? liquidFirst : liquidFirst.filter((a) => isLiquid(a) || a.id === accountId)

  return (
    <Screen
      title={id ? 'Modifica movimento' : 'Nuovo movimento'}
      back="/"
      right={
        <button type="button" onClick={() => submit()} disabled={busy} className="px-3 text-lg font-semibold text-brand-ink disabled:opacity-40">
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
              style={{ width: `${Math.max(1, amount.length) + 0.6}ch` }}
              className="max-w-[80%] bg-transparent text-center text-5xl font-extrabold tracking-tight outline-none placeholder:text-muted/40"
            />
            <span className="text-3xl font-bold text-muted">€</span>
          </div>
        </div>

        {/* la scorciatoia per i gruppi: cifra e nota già scritte passano con te */}
        {!id && kind === 'uscita' && data.groups.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-base font-semibold">È da dividere con un gruppo?</legend>
            <div className="space-y-2">
              {data.groups.map((g) => (
                <Link
                  key={g.id}
                  to={`/gruppi/${g.id}/spesa?${new URLSearchParams({ importo: amount, titolo: note, data: date })}`}
                  className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-card px-3 py-2 hover:bg-fill"
                >
                  <IconTile icon={g.emoji} tone="friends" size="sm" />
                  <span className="min-w-0 flex-1 truncate text-base font-semibold">Dividila con {g.name}</span>
                  <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </fieldset>
        )}

        {(kind === 'uscita' || kind === 'entrata') && (
          <fieldset>
            <legend className="mb-2 text-base font-semibold">Categoria</legend>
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
                  <span className="line-clamp-2 text-[0.8125rem] leading-tight">{c.name}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {/* con un conto solo non c'è niente da scegliere: si salta la domanda */}
        {(sources.length > 1 || kind === 'trasferimento') && (
          <fieldset>
            <legend className="mb-2 text-base font-semibold">{kind === 'trasferimento' ? 'Da' : kind === 'entrata' ? 'Sul conto' : 'Dal conto'}</legend>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {sources.map((a) => (
                <Chip key={a.id} active={accountId === a.id} onClick={() => setAccountId(a.id)}>
                  {a.emoji} {a.name}
                </Chip>
              ))}
            </div>
          </fieldset>
        )}

        {kind === 'trasferimento' && (
          <fieldset>
            <legend className="mb-2 text-base font-semibold">Verso</legend>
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
          <legend className="mb-2 text-base font-semibold">Quando</legend>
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
              className="h-11 rounded-full border border-line bg-card px-3 text-base"
            />
          </div>
        </fieldset>

        <TextField label="Nota" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Es. Pizza con Marco" />

        {!id && (
          <SelectField label="Ripeti" value={repeat} onChange={(e) => setRepeat(e.target.value as Frequency | '')} hint="Per stipendio, affitto, abbonamenti: si registrerà da solo.">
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
    <div className="mb-5 rounded-2xl bg-brand-soft p-3">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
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

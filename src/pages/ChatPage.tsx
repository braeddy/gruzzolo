import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowUp, Brain, Camera, RefreshCw, Square, Trash2, Undo2, X } from 'lucide-react'
import { HeaderButton, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { RichText } from '../components/RichText'
import { VerdictBadge } from '../components/VerdictBadge'
import { AppIcon } from '../components/Logo'
import { ButtonLink } from '../components/ui'
import { providers, shrinkImage } from '../lib/ai'
import { askAssistant } from '../lib/assistant'
import { db, newId, nowIso, type ChatCard, type ChatMessage, type GroupRecord } from '../lib/db'
import { saveRecords } from '../lib/groups'
import { eur } from '../lib/money'
import { deleteTransaction } from '../lib/ops'
import { useData } from '../lib/useData'

const suggestions = [
  'Come sta andando questo mese?',
  'Quanto posso ancora spendere?',
  'Dove spendo di più rispetto a quanto guadagno?',
  'Posso permettermi un iPhone da 1.000 €?',
  'Come posso risparmiare 200 € al mese?',
  'Chi mi deve dei soldi nei gruppi?',
]

// Chat con il consulente: le risposte possono contenere schede (movimento registrato, verdetto, memoria)
export function ChatPage() {
  const data = useData()
  const messages = useLiveQuery(() => db.chat.orderBy('createdAt').toArray())
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const stopper = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const sentInitial = useRef(false)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length, busy])

  // domanda arrivata da un'altra pagina (es. "Parlane in chat")
  useEffect(() => {
    const q = params.get('q')
    if (q && data?.settings.ai && messages && !sentInitial.current) {
      sentInitial.current = true
      setParams({}, { replace: true })
      send(q)
    }
  }, [params, data, messages])

  if (!data || !messages) return <Splash />
  const ai = data.settings.ai

  async function send(raw: string) {
    const content = raw.trim()
    if ((!content && !image) || busy || !ai) return
    const userMsg: ChatMessage = { id: newId(), role: 'user', content, image: image ?? undefined, createdAt: nowIso() }
    await db.chat.add(userMsg)
    setText('')
    setImage(null)
    await answer()
  }

  async function answer() {
    if (!ai) return
    setBusy(true)
    setStatus('')
    const controller = new AbortController()
    stopper.current = controller
    try {
      const history = await db.chat.orderBy('createdAt').toArray()
      const reply = await askAssistant(ai, history, { signal: controller.signal, onStatus: setStatus })
      await db.chat.add({ id: newId(), role: 'assistant', content: reply.content, cards: reply.cards, notes: reply.notes, followUps: reply.followUps, offline: reply.offline, createdAt: nowIso() })
    } catch (e) {
      // fermata da chi chiede: nessun errore da mostrare
      if ((e as Error).name !== 'AbortError') await db.chat.add({ id: newId(), role: 'assistant', content: (e as Error).message, error: true, createdAt: nowIso() })
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  /** riprova l'ultima domanda al posto di una risposta andata male */
  async function retry(messageId: string) {
    if (busy) return
    await db.chat.delete(messageId)
    await answer()
  }

  async function clear() {
    if (confirm('Cancellare la conversazione? Le memorie dell’AI restano.')) await db.chat.clear()
  }

  return (
    <div className="flex flex-1 flex-col">
      <Screen
        back="/consulente"
        title={
          <span className="flex items-center justify-center gap-2">
            <AppIcon className="size-7" />
            <span>
              <span className="block text-base leading-tight">Gruzzolo AI</span>
              <span className="block text-xs leading-tight font-normal text-muted">{ai ? providers[ai.provider].label : 'non collegata'}</span>
            </span>
          </span>
        }
        right={
          <>
            <Link to="/impostazioni/memorie" aria-label="Memorie dell’AI" className="grid size-10 place-items-center rounded-full active:bg-ink/5">
              <Brain className="size-6" strokeWidth={1.8} />
            </Link>
            {messages.length > 0 && (
              <HeaderButton onClick={clear} label="Cancella conversazione">
                <Trash2 className="size-5" strokeWidth={1.8} />
              </HeaderButton>
            )}
          </>
        }
      >
        {!ai ? (
          <div className="flex flex-col items-center py-10 text-center">
            <AppIcon className="size-20" />
            <h2 className="mt-4 text-xl font-bold">Collega l’AI per iniziare</h2>
            <p className="mt-1 max-w-xs text-muted">È gratis: ti serve solo una chiave di Google Gemini o Groq. Ti guido passo passo.</p>
            <ButtonLink to="/impostazioni/ai" className="mt-5">
              Collega ora
            </ButtonLink>
          </div>
        ) : (
          <div className="space-y-3 pb-28">
            {messages.length === 0 && (
              <div className="flex flex-col items-center pt-6 pb-2 text-center">
                <AppIcon className="size-20" />
                <h2 className="mt-3 text-xl font-bold">Ciao{data.settings.profile.name ? ` ${data.settings.profile.name}` : ''}! 👋</h2>
                <p className="mt-1 max-w-xs text-sm text-muted">
                  Conosco le tue entrate, le spese del mese, gli obiettivi e i conti con gli amici. Chiedimi quello che vuoi, oppure raccontami una spesa e la registro io, anche se è da dividere con un gruppo.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-line bg-card px-3.5 py-2 text-sm hover:bg-fill active:bg-fill">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <Bubble key={m.id} message={m} onRetry={!busy && i === messages.length - 1 && (m.error || m.offline) ? () => retry(m.id) : undefined} />
            ))}
            {!busy && messages.at(-1)?.role === 'assistant' && !messages.at(-1)?.error && (messages.at(-1)?.followUps?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-2 pl-9">
                {messages.at(-1)!.followUps!.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="min-h-11 rounded-full border border-line bg-card px-3.5 py-2 text-left text-sm hover:bg-fill active:bg-fill">
                    {s}
                  </button>
                ))}
              </div>
            )}
            {busy && (
              <div className="flex items-end gap-2">
                <AppIcon className="size-7 shrink-0" />
                <div className="min-w-0 rounded-2xl border border-line bg-card px-4 py-3" role="status">
                  <span className="flex h-5 items-center gap-1" aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="size-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />
                    ))}
                  </span>
                  <span className={status ? 'mt-1 block text-sm text-muted' : 'sr-only'}>{status || 'Sto pensando'}</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </Screen>

      {ai && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(text)
          }}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop-blur lg:left-64"
        >
          <div className="mx-auto max-w-2xl">
            {image && (
              <div className="relative mb-2 inline-block">
                <img src={image} alt="Foto allegata" className="h-20 rounded-xl object-cover" />
                <button
                  type="button"
                  onClick={() => setImage(null)}
                  aria-label="Togli foto"
                  className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-ink text-white"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2 rounded-[24px] border border-line bg-card p-1.5 pl-2">
              {providers[ai.provider].vision && (
                <>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    aria-label="Allega foto di uno scontrino"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-fill text-ink active:bg-fill-strong"
                  >
                    <Camera className="size-5" />
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f) setImage(await shrinkImage(f))
                    }}
                  />
                </>
              )}
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
                    e.preventDefault()
                    send(text)
                  }
                }}
                rows={1}
                placeholder="Scrivi un messaggio…"
                aria-label="Messaggio"
                className="max-h-32 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-base outline-none [field-sizing:content]"
              />
              {busy ? (
                <button type="button" onClick={() => stopper.current?.abort()} aria-label="Ferma la risposta" className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-canvas">
                  <Square className="size-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!text.trim() && !image}
                  aria-label="Invia"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-white transition disabled:opacity-30"
                >
                  <ArrowUp className="size-5" />
                </button>
              )}
            </div>
          </div>
        </form>
      )}
    </div>
  )
}

function Bubble({ message: m, onRetry }: { message: ChatMessage; onRetry?: () => void }) {
  if (m.role === 'user')
    return (
      <div className="flex flex-col items-end gap-1">
        {m.image && <img src={m.image} alt="Foto inviata" className="max-h-48 rounded-2xl" />}
        {m.content && (
          <div className="max-w-[80%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-base whitespace-pre-wrap text-white">{m.content}</div>
        )}
      </div>
    )
  return (
    <div className="flex items-end gap-2">
      <AppIcon className="size-7 shrink-0" />
      <div className="min-w-0 max-w-[85%] space-y-2">
        {m.cards?.map((c, i) => <CardView key={i} card={c} messageId={m.id} index={i} />)}
        {m.content && (
          <div className={`rounded-2xl rounded-bl-md px-4 py-2.5 text-base ${m.error ? 'bg-bad-soft text-bad-ink' : 'border border-line bg-card shadow-card'}`}>
            <RichText text={m.content} />
            {m.error && /chiave|modello/.test(m.content) && (
              <Link to="/impostazioni/ai" className="mt-1 block font-semibold underline">
                Apri le impostazioni dell’AI
              </Link>
            )}
            {onRetry && (
              <button type="button" onClick={onRetry} className="mt-2 flex min-h-11 items-center gap-1.5 font-semibold underline">
                <RefreshCw className="size-4" aria-hidden="true" />
                Riprova con l’AI
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function CardView({ card, messageId, index }: { card: ChatCard; messageId: string; index: number }) {
  if (card.type === 'verdetto')
    return (
      <div className="rounded-2xl border border-line bg-card p-3">
        <p className="text-sm text-muted">
          {card.item} · {eur(card.price)}
        </p>
        <div className="mt-1.5">
          <VerdictBadge verdict={card.verdict} />
        </div>
      </div>
    )
  if (card.type === 'memoria')
    return (
      <div className="flex gap-2 rounded-2xl border border-line bg-card p-3 text-sm">
        <Brain className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
        <span>
          <span className="font-semibold">Me lo ricorderò:</span> {card.text}
        </span>
      </div>
    )
  if (card.type === 'gruppo') {
    async function undo() {
      const c = card as Extract<ChatCard, { type: 'gruppo' }>
      const row = await db.groupRecords.get([c.groupId, c.recordId])
      const record = row?.data as GroupRecord | undefined
      if (record?.type === 'expense' || record?.type === 'payment') {
        const { at: _at, by: _by, ...draft } = record
        await saveRecords(c.groupId, [{ ...draft, deleted: true }])
      }
      const msg = await db.chat.get(messageId)
      if (!msg?.cards) return
      await db.chat.update(messageId, { cards: msg.cards.map((x, i) => (i === index && x.type === 'gruppo' ? { ...x, undone: true } : x)) })
    }
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-friends-soft p-3 text-sm">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{card.undone ? '↩︎ Annullato' : '✓ Segnato nel gruppo'}</span>
          <span className={`block truncate ${card.undone ? 'text-muted line-through' : ''}`}>{card.label}</span>
        </span>
        {!card.undone && (
          <button type="button" onClick={undo} className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-card px-3 py-1.5 font-semibold">
            <Undo2 className="size-4" aria-hidden="true" />
            Annulla
          </button>
        )}
      </div>
    )
  }
  if (card.type === 'movimento') {
    async function undo() {
      await deleteTransaction((card as Extract<ChatCard, { type: 'movimento' }>).transactionId)
      const msg = await db.chat.get(messageId)
      if (!msg?.cards) return
      const cards = msg.cards.map((c, i) => (i === index && c.type === 'movimento' ? { ...c, undone: true } : c))
      await db.chat.update(messageId, { cards })
    }
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-card p-3 text-sm">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{card.undone ? '↩︎ Annullato' : '✓ Registrato'}</span>
          <span className={`block truncate ${card.undone ? 'text-muted line-through' : ''}`}>{card.label}</span>
        </span>
        {!card.undone && (
          <button type="button" onClick={undo} className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-fill px-3 py-1.5 font-semibold active:bg-fill-strong">
            <Undo2 className="size-4" aria-hidden="true" />
            Annulla
          </button>
        )}
      </div>
    )
  }
  return <div className="rounded-2xl border border-line bg-card p-3 text-sm">✓ {card.text}</div>
}

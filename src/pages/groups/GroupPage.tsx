import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowRight, ChevronRight, Pencil, Plus, Settings, Share2 } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { SwipeRow } from '../../components/SwipeRow'
import { Avatar, AvatarStack, BalanceBars, InviteCard, LiveBadge, shareText, toneBg } from '../../components/groupParts'
import { groupReport } from '../../lib/report'
import { Button, ButtonLink, buttonClass, Notice, Segmented } from '../../components/ui'
import { newId, type GroupExpense, type GroupPayment } from '../../lib/db'
import { monthLabel, monthOf, shortDate, today } from '../../lib/dates'
import { formatIban, groupCategories, leaveGroup, markSeen, paypalLink, reminderText, removeGroupEntry, saveRecords, useGroup, useGroupLive, useGroupStatus, type GroupState, type GroupView, type Transfer } from '../../lib/groups'
import { eur } from '../../lib/money'
import { safePhoto } from '../../lib/photo'
import { FileList } from '../../components/GroupFiles'
import { icons } from '../../components/icons'

const Clip = icons.allegato
import { offerUndo } from '../../lib/undo'

type Entry = { kind: 'spesa'; item: GroupExpense } | { kind: 'pagamento'; item: GroupPayment }
type Tab = 'spese' | 'saldi'

/** pagina di un gruppo: a che punto sei e, sotto, le spese o i saldi. Le modifiche degli altri arrivano da sole */
export function GroupPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const view = useGroup(id)
  const status = useGroupStatus(id)
  useGroupLive(id)
  const [tab, setTab] = useState<Tab>('spese')

  // le novità restano evidenziate finché sei nella pagina
  const seenAtOpen = useRef<number | null>(null)
  if (view && seenAtOpen.current === null) seenAtOpen.current = view.seen
  const last = view?.state.lastActivity
  useEffect(() => {
    if (id && last) markSeen(id)
  }, [id, last])

  if (view === undefined) return <Splash />
  if (view === null) return <Navigate to="/gruppi" replace />
  const { group, state } = view
  const me = group.memberId
  const seen = seenAtOpen.current ?? 0
  const mine = state.transfers.filter((t) => t.from === me || t.to === me)
  // con la foto del gruppo il simbolo lascia il posto alla foto, in cima al riquadro
  const groupPhoto = safePhoto(state.info.photo)

  /** un tocco solo: la cifra è già quella giusta. Se era diversa si annulla, o si tocca la riga per scriverla */
  async function settle(t: Transfer) {
    const draft = { type: 'payment' as const, id: newId(), from: t.from, to: t.to, amount: t.amount, date: today() }
    await saveRecords(id, [draft])
    offerUndo(`${state.name(t.from)} → ${state.name(t.to)}: ${eur(t.amount)} segnati`, () => saveRecords(id, [{ ...draft, deleted: true }]))
  }

  return (
    <Screen
      title={<span className="font-poster font-bold">{groupPhoto ? state.info.name : `${state.info.emoji} ${state.info.name}`}</span>}
      back="/gruppi"
      right={
        <Link to={`/gruppi/${id}/impostazioni`} aria-label="Persone e impostazioni del gruppo" title="Persone e impostazioni" className="grid size-11 place-items-center rounded-full hover:bg-ink/5">
          <Settings className="size-6" strokeWidth={1.9} />
        </Link>
      }
    >
      <LiveBadge status={status} pending={view.pending} />

      {status === 'eliminato' && (
        <Notice tone="warn" className="mb-3">
          Questo gruppo è stato eliminato da uno dei membri.{' '}
          <button
            type="button"
            className="font-semibold underline"
            onClick={async () => {
              await leaveGroup(id)
              navigate('/gruppi', { replace: true })
            }}
          >
            Toglilo dalla lista
          </button>
        </Notice>
      )}

      {(params.get('invita') || state.members.length <= 1) && (
        <div className="mb-3">
          <InviteCard group={group} />
        </div>
      )}

      {/* a che punto sei e, se c'è da sistemare qualcosa, il modo di farlo: è la prima cosa che si cerca aprendo un gruppo */}
      <GroupHero view={view} />
      {mine.length > 0 && (
        <section className="mt-3 divide-y divide-line rounded-2xl bg-card px-4 pb-3">
          {mine.map((t) => (
            <TransferRow key={`${t.from}-${t.to}`} t={t} view={view} onSettle={settle} short showAmount={mine.length > 1} />
          ))}
        </section>
      )}

      <div className="mt-4">
        <Segmented<Tab>
          label="Cosa guardare"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'spese', label: 'Spese' },
            { value: 'saldi', label: 'Saldi' },
          ]}
        />
      </div>

      {tab === 'spese' ? <ExpenseList id={id} me={me} state={state} seen={seen} /> : <Balances view={view} onSettle={settle} />}

      {/* spazio per il pulsante fisso qui sotto */}
      <div aria-hidden="true" className="h-[calc(5rem+env(safe-area-inset-bottom))]" />
      <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-canvas from-60% to-transparent px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:left-64">
        <div className="mx-auto max-w-2xl">
          <ButtonLink to={`/gruppi/${id}/spesa`} className="w-full">
            <Plus className="size-6" aria-hidden="true" />
            Aggiungi una spesa
          </ButtonLink>
        </div>
      </div>
    </Screen>
  )
}

/**
 * il riquadro viola in cima al gruppo, stile poster: il tuo saldo enorme, le facce di tutti, poi chi ha pagato quanto
 * (una striscia, un colore per persona) e quanto ha speso il gruppo
 */
function GroupHero({ view }: { view: GroupView }) {
  const { group, state } = view
  const me = group.memberId
  const b = state.myBalance
  const payers = state.stats.filter((m) => m.paid > 0).sort((x, y) => y.paid - x.paid)
  const paidTotal = Math.max(1, payers.reduce((s, m) => s + m.paid, 0))
  const photo = safePhoto(state.info.photo)
  return (
    <section className="rounded-3xl bg-poster p-5 font-poster text-white">
      <div className="flex items-center gap-3">
        {photo && <img src={photo} alt={`Foto del gruppo ${state.info.name}`} className="size-16 shrink-0 rounded-2xl object-cover ring-2 ring-white/20" />}
        <div className={photo ? 'min-w-0 space-y-1' : 'flex flex-1 items-center justify-between gap-3'}>
          <AvatarStack members={state.members} me={me} tone={state.tone} max={6} ring="ring-2 ring-poster" />
          <p className="text-base text-white/75">
            {state.members.length} {state.members.length === 1 ? 'persona' : 'persone'}
          </p>
        </div>
      </div>
      <p className="mt-4 text-lg text-white/75">{b > 0 ? 'Ti devono' : b < 0 ? 'Devi' : 'Sei in pari'}</p>
      {b !== 0 && <p className={`text-[3.75rem] leading-[0.95] font-extrabold tracking-[-0.035em] tabular-nums ${b > 0 ? 'text-hero-saved' : 'text-hero-out'}`}>{eur(Math.abs(b))}</p>}
      {payers.length > 1 && (
        <div className="mt-5">
          <p className="text-sm text-white/75">Chi ha pagato quanto</p>
          <div className="mt-1.5 flex h-3.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            {payers.map((m) => (
              <span key={m.id} className={`h-full ${toneBg[state.tone(m.id)]}`} style={{ width: `${(m.paid / paidTotal) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
            {payers.map((m) => (
              <li key={m.id} className="flex items-center gap-1.5 text-base">
                <Avatar name={m.name} me={m.id === me} tone={state.tone(m.id)} photo={state.photo(m.id)} size="xs" />
                <span className="text-white/85">{m.id === me ? 'Tu' : m.name}</span>
                <span className="font-bold tabular-nums">{eur(m.paid, { round: true })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3">
        <div>
          <p className="text-sm text-white/75">Spese del gruppo</p>
          <p className="text-[1.625rem] leading-tight font-extrabold tracking-tight tabular-nums">{eur(state.total, { round: true })}</p>
        </div>
        <div>
          <p className="text-sm text-white/75">La tua parte</p>
          <p className="text-[1.625rem] leading-tight font-extrabold tracking-tight tabular-nums">{eur(state.myShare, { round: true })}</p>
        </div>
      </div>
    </section>
  )
}

/** in cosa ha speso il gruppo, in una striscia sola: le tinte di viola dicono «gruppo», la legenda dice cosa */
const shades = [1, 0.72, 0.5, 0.34, 0.22]
function SpendingStrip({ state, me }: { state: GroupState; me: string }) {
  const cats = groupReport(state, me).categories
  if (cats.length < 2) return null
  const top = cats.slice(0, 4)
  const rest = cats.slice(4).reduce((s, c) => s + c.amount, 0)
  const parts = [...top.map((c) => ({ key: c.key, label: c.label, emoji: c.emoji, amount: c.amount })), ...(rest ? [{ key: 'altro-resto', label: 'Il resto', emoji: '➕', amount: rest }] : [])]
  const total = Math.max(1, parts.reduce((s, p) => s + p.amount, 0))
  return (
    <section className="mt-4 rounded-2xl bg-card p-4">
      <h2 className="font-poster text-lg font-extrabold tracking-tight">In cosa avete speso</h2>
      <div className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {parts.map((p, i) => (
          <span key={p.key} className="h-full bg-friends first:rounded-l-full last:rounded-r-full" style={{ width: `${(p.amount / total) * 100}%`, opacity: shades[i] }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {parts.map((p, i) => (
          <li key={p.key} className="flex min-w-0 items-center gap-1.5 text-sm">
            <span className="size-2.5 shrink-0 rounded-full bg-friends" style={{ opacity: shades[i] }} aria-hidden="true" />
            <span aria-hidden="true">{p.emoji}</span>
            <span className="min-w-0 truncate">{p.label}</span>
            <span className="ml-auto shrink-0 font-semibold tabular-nums">{Math.round((p.amount / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** un passaggio di soldi da fare: il tocco sul pulsante lo segna, il tocco sulla frase permette di scrivere un'altra cifra */
function TransferRow({ t, view, onSettle, short = false, showAmount = true }: { t: Transfer; view: GroupView; onSettle: (t: Transfer) => void; short?: boolean; showAmount?: boolean }) {
  const { group, state } = view
  const me = group.memberId
  const [note, setNote] = useState('')
  const iOwe = t.from === me
  const owesMe = t.to === me
  const payOf = (id: string) => state.allMembers.find((m) => m.id === id)?.pay
  // chi deve ricevere i soldi ha scritto come: PayPal con la cifra già pronta, o l'IBAN da copiare
  const theirs = iOwe ? payOf(t.to) : undefined

  async function copyIban(iban: string) {
    try {
      await navigator.clipboard.writeText(iban)
      setNote(`IBAN copiato: ${formatIban(iban)}`)
    } catch {
      setNote(`IBAN: ${formatIban(iban)}`)
    }
  }

  async function remind() {
    const how = await shareText(reminderText(state.fullName(t.from), t.amount, { name: state.info.name, emoji: state.info.emoji }, payOf(me)))
    if (how === 'copiato') setNote('Messaggio copiato: incollalo dove vuoi.')
    if (how === 'errore') setNote('Non riesco a preparare il messaggio.')
  }

  return (
    <div className="py-3 last:pb-0">
      <Link to={`/gruppi/${group.id}/pagamento?${new URLSearchParams({ da: t.from, a: t.to, importo: String(t.amount) })}`} className="flex min-h-11 items-center gap-3">
        <Avatar name={iOwe ? state.fullName(t.to) : state.fullName(t.from)} tone={state.tone(iOwe ? t.to : t.from)} photo={state.photo(iOwe ? t.to : t.from)} />
        <span className="min-w-0 flex-1 font-poster text-lg">
          {short ? (
            <>
              {iOwe ? 'a ' : 'da '}
              <strong className="font-semibold">{state.fullName(iOwe ? t.to : t.from)}</strong>
              {showAmount && <span className="ml-1.5 tabular-nums">{eur(t.amount)}</span>}
            </>
          ) : iOwe ? (
            <>
              Devi <strong className="font-semibold tabular-nums">{eur(t.amount)}</strong> a <strong className="font-semibold">{state.name(t.to)}</strong>
            </>
          ) : (
            <>
              <strong className="font-semibold">{state.name(t.from)}</strong> deve <strong className="font-semibold tabular-nums">{eur(t.amount)}</strong> a{' '}
              <strong className="font-semibold">{owesMe ? 'te' : state.name(t.to)}</strong>
            </>
          )}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
      </Link>
      <div className="mt-1 flex gap-2">
        <Button size="sm" variant={iOwe ? 'primary' : 'secondary'} onClick={() => onSettle(t)} className="flex-1">
          {iOwe ? 'Ho pagato' : owesMe ? 'Mi ha pagato' : 'Segna pagato'}
        </Button>
        {owesMe && (
          <Button size="sm" variant="secondary" onClick={remind} className="flex-1">
            <Share2 className="size-4" aria-hidden="true" />
            Ricordaglielo
          </Button>
        )}
        {theirs?.paypal && (
          <a href={paypalLink(theirs.paypal, t.amount)} target="_blank" rel="noreferrer" className={buttonClass({ variant: 'secondary', size: 'sm' }, 'flex-1')}>
            PayPal
          </a>
        )}
        {theirs?.iban && (
          <Button size="sm" variant="secondary" onClick={() => copyIban(theirs.iban!)} className="flex-1">
            Copia IBAN
          </Button>
        )}
      </div>
      {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    </div>
  )
}

/** i saldi di tutti: chi deve a chi con il numero minimo di passaggi, e quanto ha pagato ognuno */
function Balances({ view, onSettle }: { view: GroupView; onSettle: (t: Transfer) => void }) {
  const { group, state } = view
  const me = group.memberId
  const others = state.transfers.filter((t) => t.from !== me && t.to !== me)
  return (
    <>
      {others.length > 0 && (
        <section className="mt-4 divide-y divide-line rounded-2xl bg-card px-4 pb-3">
          {others.map((t) => (
            <TransferRow key={`${t.from}-${t.to}`} t={t} view={view} onSettle={onSettle} />
          ))}
        </section>
      )}
      <section className="mt-4 overflow-hidden rounded-2xl bg-card">
        <BalanceBars stats={state.stats} me={me} tone={state.tone} photo={state.photo} />
      </section>
      {state.total > 0 && (
        <>
          <ButtonLink to={`/gruppi/${group.id}/resoconto`} variant="secondary" className="mt-3 w-full">
            Resoconto del gruppo
          </ButtonLink>
        </>
      )}
    </>
  )
}

/** le spese divise per mese. Si trascinano a sinistra per eliminarle, si toccano per vedere chi paga quanto */
function ExpenseList({ id, me, state, seen }: { id: string; me: string; state: GroupState; seen: number }) {
  const [open, setOpen] = useState<string | null>(null)
  const entries: Entry[] = [...state.expenses.map((item) => ({ kind: 'spesa' as const, item })), ...state.payments.map((item) => ({ kind: 'pagamento' as const, item }))].sort(
    (a, b) => b.item.date.localeCompare(a.item.date) || b.item.at - a.item.at,
  )
  const months: { month: string; items: Entry[]; total: number }[] = []
  for (const e of entries) {
    const month = monthOf(e.item.date)
    let row = months[months.length - 1]
    if (row?.month !== month) {
      row = { month, items: [], total: 0 }
      months.push(row)
    }
    row.items.push(e)
    if (e.kind === 'spesa') row.total += e.item.amount
  }

  if (!months.length) return <p className="mt-4 px-1 text-base text-muted">Ancora nessuna spesa. Quando qualcuno paga qualcosa per il gruppo, segnatelo qui: tutti la vedono subito.</p>

  return (
    <>
      <SpendingStrip state={state} me={me} />
      {months.map((m) => (
        <section key={m.month} className="mt-4">
          <h2 className="flex items-baseline justify-between gap-2 px-1 pb-1.5 font-poster">
            <span className="text-[1.375rem] leading-tight font-extrabold tracking-tight capitalize">{monthLabel(m.month)}</span>
            {m.total > 0 && <span className="text-base font-bold text-muted tabular-nums">{eur(m.total, { round: true })}</span>}
          </h2>
          <div className="overflow-hidden rounded-2xl bg-card">
            {m.items.map((e) => {
              const fresh = e.item.by !== me && e.item.at > seen
              if (e.kind === 'pagamento') {
                const p = e.item
                return (
                  <SwipeRow key={p.id} label={`pagamento di ${state.name(p.from)}`} onDelete={() => removeGroupEntry(id, p)}>
                    <Link to={`/gruppi/${id}/pagamento/${p.id}`} draggable={false} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-fill/50">
                      {/* la faccia di chi ha dato i soldi e, nell'angolo, la stretta di mano */}
                      <span className="relative shrink-0" aria-hidden="true">
                        <Avatar name={state.fullName(p.from)} me={p.from === me} tone={state.tone(p.from)} photo={state.photo(p.from)} size="lg" />
                        <span className="absolute -right-1.5 -bottom-1 text-base leading-none">🤝</span>
                      </span>
                      <span className="min-w-0 flex-1 font-poster text-lg font-semibold">
                        <span className="flex flex-wrap items-center gap-1">
                          {fresh && <New />}
                          {state.name(p.from)}
                          <ArrowRight className="size-4 text-muted" aria-label="ha dato a" />
                          {state.name(p.to)}
                        </span>
                        <span className="block text-sm font-normal text-muted">{shortDate(p.date)} · soldi restituiti</span>
                      </span>
                      <span className="font-poster text-lg font-bold text-muted tabular-nums">{eur(p.amount)}</span>
                    </Link>
                  </SwipeRow>
                )
              }
              return <ExpenseRow key={e.item.id} id={id} me={me} x={e.item} state={state} fresh={fresh} open={open === e.item.id} onToggle={() => setOpen(open === e.item.id ? null : e.item.id)} />
            })}
          </div>
        </section>
      ))}
    </>
  )
}

/** una spesa: toccandola si vede quanto tocca a ciascuno, e da lì si può modificare */
function ExpenseRow({ id, me, x, state, fresh, open, onToggle }: { id: string; me: string; x: GroupExpense; state: GroupState; fresh: boolean; open: boolean; onToggle: () => void }) {
  const share = x.shares[me] ?? 0
  const paidByMe = x.paidBy === me
  const lent = paidByMe ? x.amount - share : 0
  const shares = Object.entries(x.shares).filter(([, v]) => v > 0)
  return (
    <SwipeRow label={x.title} onDelete={() => removeGroupEntry(id, x)}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-fill/50">
        {/* la faccia di chi ha pagato, nel suo colore, e nell'angolo il tipo di spesa */}
        <span className="relative shrink-0" aria-hidden="true">
          <Avatar name={state.fullName(x.paidBy)} me={paidByMe} tone={state.tone(x.paidBy)} photo={state.photo(x.paidBy)} size="lg" />
          <span className="absolute -right-1.5 -bottom-1 text-base leading-none">{groupCategories[x.category]?.emoji ?? '📦'}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-poster text-lg leading-snug font-semibold">
            {fresh && <New />}
            {x.title}
          </span>
          <span className="block text-sm text-muted">
            {shortDate(x.date)} · {paidByMe ? 'hai pagato tu' : `ha pagato ${state.name(x.paidBy)}`}
            {!!x.files?.length && <Clip className="ml-1.5 inline size-3.5 align-[-2px]" aria-label={x.files.length === 1 ? 'con un allegato' : `con ${x.files.length} allegati`} />}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-poster text-xl leading-tight font-extrabold tracking-tight tabular-nums">{eur(x.amount)}</span>
          <span className={`block text-sm tabular-nums ${lent > 0 ? 'text-saved-ink' : 'text-muted'}`}>{lent > 0 ? `+${eur(lent)}` : share ? `tua parte ${eur(share)}` : 'non ti tocca'}</span>
          {/* la barretta: quanta parte della spesa è tua */}
          {share > 0 && share < x.amount && (
            <span className="mt-1 ml-auto block h-1.5 w-16 rounded-full bg-fill" aria-hidden="true">
              <span className="block h-full rounded-full bg-friends" style={{ width: `${Math.max(6, (share / x.amount) * 100)}%` }} />
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className="px-4 pb-3 pl-14">
          {!!x.files?.length && (
            <div className="mb-3">
              <FileList groupId={id} files={x.files} />
            </div>
          )}
          <ul className="space-y-1 text-base">
            {shares.map(([who, v]) => (
              <li key={who} className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-muted">{state.name(who)}</span>
                <span className="font-medium tabular-nums">{eur(v)}</span>
              </li>
            ))}
          </ul>
          <Link to={`/gruppi/${id}/spesa/${x.id}`} className="mt-1 flex min-h-11 w-fit items-center gap-1.5 text-base font-semibold text-brand-ink">
            <Pencil className="size-4" aria-hidden="true" />
            Modifica
          </Link>
        </div>
      )}
    </SwipeRow>
  )
}

function New() {
  return <span className="mr-1.5 inline-block size-2 rounded-full bg-friends align-middle" aria-label="nuova" />
}

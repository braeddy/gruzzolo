import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowRight, ChevronDown, Pencil, Plus, Settings, Share2, UserPlus } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Avatar, BalanceText, InviteCard, LiveBadge, shareText } from '../../components/groupParts'
import { Button, ButtonLink, IconTile, Notice, Segmented } from '../../components/ui'
import { newId, type GroupExpense, type GroupPayment } from '../../lib/db'
import { dayLabel, monthLabel, monthOf, shortDate, today } from '../../lib/dates'
import { groupCategories, leaveGroup, markSeen, reminderText, saveRecords, useGroup, useGroupLive, useGroupStatus, type GroupState, type GroupView, type Transfer } from '../../lib/groups'
import { eur } from '../../lib/money'

type Entry = { kind: 'spesa'; item: GroupExpense } | { kind: 'pagamento'; item: GroupPayment }
type Tab = 'spese' | 'saldi'

/** pagina di un gruppo: a che punto sei, chi deve a chi e tutte le spese, aggiornate in tempo reale */
export function GroupPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const view = useGroup(id)
  const status = useGroupStatus(id)
  useGroupLive(id)
  const [tab, setTab] = useState<Tab>('spese')
  // dopo "Ho pagato": si può tornare indietro per qualche secondo
  const [undo, setUndo] = useState<{ payment: GroupPayment; text: string } | null>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // le novità restano evidenziate finché sei nella pagina
  const seenAtOpen = useRef<number | null>(null)
  if (view && seenAtOpen.current === null) seenAtOpen.current = view.seen
  const last = view?.state.lastActivity
  useEffect(() => {
    if (id && last) markSeen(id)
  }, [id, last])
  useEffect(() => () => clearTimeout(undoTimer.current), [])

  if (view === undefined) return <Splash />
  if (view === null) return <Navigate to="/gruppi" replace />
  const { group, state } = view
  const me = group.memberId
  const seen = seenAtOpen.current ?? 0
  const mine = state.transfers.filter((t) => t.from === me || t.to === me)

  /** un tocco solo: la cifra è già quella giusta. Se era diversa si può annullare o scrivere a mano */
  async function settle(t: Transfer) {
    const payment: GroupPayment = { type: 'payment', id: newId(), from: t.from, to: t.to, amount: t.amount, date: today(), at: 0, by: me }
    await saveRecords(id, [{ type: 'payment', id: payment.id, from: t.from, to: t.to, amount: t.amount, date: today() }])
    clearTimeout(undoTimer.current)
    setUndo({ payment, text: `Segnato: ${state.name(t.from)} ${t.from === me ? 'hai dato' : 'ha dato'} ${eur(t.amount)} a ${t.to === me ? 'te' : state.name(t.to)}` })
    undoTimer.current = setTimeout(() => setUndo(null), 8000)
  }

  async function undoSettle() {
    if (!undo) return
    const { at: _at, by: _by, ...draft } = undo.payment
    await saveRecords(id, [{ ...draft, deleted: true }])
    setUndo(null)
  }

  return (
    <Screen
      title={`${state.info.emoji} ${state.info.name}`}
      back="/gruppi"
      right={
        <Link to={`/gruppi/${id}/impostazioni`} aria-label="Persone e impostazioni del gruppo" title="Persone e impostazioni" className="grid size-11 place-items-center rounded-full hover:bg-ink/5">
          <Settings className="size-6" />
        </Link>
      }
    >
      <LiveBadge status={status} pending={view.pending} />

      {status === 'eliminato' && (
        <Notice tone="warn" className="mt-3">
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
        <div className="mt-3">
          <InviteCard group={group} />
        </div>
      )}

      {/* a che punto sei: è la prima cosa che si vuole sapere aprendo un gruppo */}
      <section className="mt-3 rounded-2xl border border-line bg-card p-4 shadow-card">
        <BalanceText balance={state.myBalance} big />
        {state.myBalance === 0 && <p className="mt-1 text-base text-muted">Nessuno ti deve niente e non devi niente a nessuno.</p>}
        {state.total > 0 && (
          <p className="mt-2 border-t border-line pt-2 text-base text-muted">
            Il gruppo ha speso <strong className="text-ink tabular-nums">{eur(state.total, { round: true })}</strong>, la tua parte è{' '}
            <strong className="text-ink tabular-nums">{eur(state.myShare, { round: true })}</strong>
          </p>
        )}
        <ButtonLink to={`/gruppi/${id}/spesa`} className="mt-3 w-full">
          <Plus className="size-6" aria-hidden="true" />
          Aggiungi una spesa
        </ButtonLink>
      </section>

      <div className="mt-4">
        <Segmented<Tab>
          label="Cosa guardare"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'spese', label: 'Spese' },
            { value: 'saldi', label: 'Chi deve a chi' },
          ]}
        />
      </div>

      {tab === 'spese' ? (
        <>
          {/* i tuoi conti da sistemare stanno sopra le spese: non serve cambiare scheda per pagare */}
          {mine.length > 0 && (
            <section className="mt-4">
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card shadow-card">
                {mine.map((t) => (
                  <TransferRow key={`${t.from}-${t.to}`} t={t} view={view} onSettle={settle} />
                ))}
              </div>
            </section>
          )}
          <ExpenseList id={id} me={me} state={state} seen={seen} />
        </>
      ) : (
        <Balances view={view} onSettle={settle} />
      )}

      {state.members.length > 1 && !params.get('invita') && (
        <Button variant="secondary" className="mt-4 w-full" onClick={() => navigate(`/gruppi/${id}/impostazioni#invita`)}>
          <UserPlus className="size-5" aria-hidden="true" />
          Invita qualcun altro
        </Button>
      )}

      {undo && (
        <div role="status" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-40 mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-base text-canvas shadow-card lg:left-64">
          <span className="min-w-0 flex-1">{undo.text}</span>
          <button type="button" onClick={undoSettle} className="min-h-11 shrink-0 px-2 font-bold underline">
            Annulla
          </button>
        </div>
      )}
    </Screen>
  )
}

/** un passaggio di soldi da fare: chi deve a chi, e il modo più veloce per sistemarlo */
function TransferRow({ t, view, onSettle }: { t: Transfer; view: GroupView; onSettle: (t: Transfer) => void }) {
  const { group, state } = view
  const me = group.memberId
  const [note, setNote] = useState('')
  const iOwe = t.from === me
  const owesMe = t.to === me

  async function remind() {
    const how = await shareText(reminderText(state.fullName(t.from), t.amount, { name: state.info.name, emoji: state.info.emoji }))
    if (how === 'copiato') setNote('Messaggio copiato: incollalo dove vuoi.')
    if (how === 'errore') setNote('Non riesco a preparare il messaggio.')
  }

  return (
    <div className={`p-4 ${iOwe ? 'bg-out-soft/40' : owesMe ? 'bg-saved-soft/40' : ''}`}>
      <div className="flex items-center gap-3">
        <Avatar name={iOwe ? state.fullName(t.to) : state.fullName(t.from)} />
        <p className="min-w-0 flex-1 text-base">
          {iOwe ? (
            <>
              Devi <strong className="tabular-nums">{eur(t.amount)}</strong> a <strong>{state.name(t.to)}</strong>
            </>
          ) : (
            <>
              <strong>{state.name(t.from)}</strong> deve <strong className="tabular-nums">{eur(t.amount)}</strong> a <strong>{owesMe ? 'te' : state.name(t.to)}</strong>
            </>
          )}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant={iOwe ? 'primary' : 'secondary'} onClick={() => onSettle(t)} className="flex-1">
          {iOwe ? 'Ho pagato' : owesMe ? 'Mi ha pagato' : 'Segna pagato'}
        </Button>
        {owesMe && (
          <Button size="sm" variant="secondary" onClick={remind} className="flex-1">
            <Share2 className="size-4" aria-hidden="true" />
            Ricordaglielo
          </Button>
        )}
        <Link to={`/gruppi/${group.id}/pagamento?${new URLSearchParams({ da: t.from, a: t.to, importo: String(t.amount) })}`} className="flex min-h-11 items-center px-2 text-base font-semibold text-brand-ink">
          Altra cifra
        </Link>
      </div>
      {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    </div>
  )
}

/** chi deve a chi, il numero minimo di passaggi, e persona per persona quanto ha pagato e quanto le toccava */
function Balances({ view, onSettle }: { view: GroupView; onSettle: (t: Transfer) => void }) {
  const { group, state } = view
  const me = group.memberId
  return (
    <>
      <section className="mt-4">
        {state.transfers.length === 0 ? (
          <p className="rounded-2xl border border-line bg-card p-4 text-base text-muted shadow-card">Tutti in pari: nessuno deve niente a nessuno.</p>
        ) : (
          <>
            <p className="mb-2 px-1 text-base text-muted">Il numero minimo di passaggi per mettere tutti in pari.</p>
            <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card shadow-card">
              {state.transfers.map((t) => (
                <TransferRow key={`${t.from}-${t.to}`} t={t} view={view} onSettle={onSettle} />
              ))}
            </div>
          </>
        )}
      </section>
      <section className="mt-6">
        <h2 className="mb-2 px-1 text-lg font-bold">Persona per persona</h2>
        <div className="divide-y divide-line rounded-2xl border border-line bg-card shadow-card">
          {state.stats.map((m) => (
            <div key={m.id} className="flex items-center gap-3 p-4">
              <Avatar name={m.name} me={m.id === me} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold">{m.id === me ? `${m.name} (tu)` : m.name}</p>
                <p className="text-sm text-muted tabular-nums">
                  {m.id === me ? 'hai pagato' : 'ha pagato'} {eur(m.paid, { round: true })} · {m.id === me ? 'la tua parte' : 'la sua parte'} {eur(m.share, { round: true })}
                </p>
              </div>
              <p className={`shrink-0 text-right text-base font-bold tabular-nums ${m.balance > 0 ? 'text-saved-ink' : m.balance < 0 ? 'text-out-ink' : 'text-muted'}`}>
                {m.balance === 0 ? 'in pari' : eur(m.balance, { sign: true })}
              </p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

/** le spese divise per mese, con quanto ha speso il gruppo e quanto tocca a te */
function ExpenseList({ id, me, state, seen }: { id: string; me: string; state: GroupState; seen: number }) {
  const [open, setOpen] = useState<string | null>(null)
  const entries: Entry[] = [...state.expenses.map((item) => ({ kind: 'spesa' as const, item })), ...state.payments.map((item) => ({ kind: 'pagamento' as const, item }))].sort(
    (a, b) => b.item.date.localeCompare(a.item.date) || b.item.at - a.item.at,
  )
  const months: { month: string; items: Entry[]; total: number; share: number }[] = []
  for (const e of entries) {
    const month = monthOf(e.item.date)
    let row = months[months.length - 1]
    if (row?.month !== month) {
      row = { month, items: [], total: 0, share: 0 }
      months.push(row)
    }
    row.items.push(e)
    if (e.kind === 'spesa') {
      row.total += e.item.amount
      row.share += e.item.shares[me] ?? 0
    }
  }

  if (!months.length)
    return (
      <p className="mt-4 rounded-2xl border border-dashed border-line bg-card p-4 text-base text-muted">
        Ancora nessuna spesa. Quando qualcuno paga qualcosa per il gruppo, segnatelo qui: tutti la vedono subito.
      </p>
    )

  return (
    <>
      {months.map((m) => (
        <section key={m.month} className="mt-5">
          <h2 className="flex items-baseline justify-between gap-2 px-1 pb-1.5">
            <span className="text-lg font-bold capitalize">{monthLabel(m.month)}</span>
            {m.total > 0 && (
              <span className="text-sm text-muted tabular-nums">
                {eur(m.total, { round: true })} · tua parte {eur(m.share, { round: true })}
              </span>
            )}
          </h2>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card shadow-card">
            {m.items.map((e) => {
              const fresh = e.item.by !== me && e.item.at > seen
              if (e.kind === 'pagamento') {
                const p = e.item
                return (
                  <Link key={p.id} to={`/gruppi/${id}/pagamento/${p.id}`} className="flex items-center gap-3 p-3.5 hover:bg-fill/50">
                    <IconTile icon="🤝" tone="saved" />
                    <span className="min-w-0 flex-1 text-base">
                      <span className="flex flex-wrap items-center gap-1">
                        <strong>{state.name(p.from)}</strong>
                        <ArrowRight className="size-4 text-muted" aria-label="ha dato a" />
                        <strong>{state.name(p.to)}</strong>
                        {fresh && <New />}
                      </span>
                      <span className="block text-sm text-muted">{dayLabel(p.date)} · soldi restituiti</span>
                    </span>
                    <span className="text-base font-bold tabular-nums">{eur(p.amount)}</span>
                  </Link>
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
    <div>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-3.5 text-left hover:bg-fill/50">
        <IconTile icon={groupCategories[x.category]?.emoji ?? '📦'} tone="friends" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 text-base font-semibold">
              {x.title} {fresh && <New />}
            </span>
            <span className="shrink-0 text-base font-bold tabular-nums">{eur(x.amount)}</span>
          </span>
          <span className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-sm text-muted">
            <span>
              {shortDate(x.date)} · {paidByMe ? 'hai pagato tu' : `ha pagato ${state.name(x.paidBy)}`}
            </span>
            <span className={`tabular-nums ${lent > 0 ? 'font-semibold text-saved-ink' : ''}`}>{lent > 0 ? `ti devono ${eur(lent)}` : share ? `tua parte ${eur(share)}` : 'non ti riguarda'}</span>
          </span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="border-t border-line bg-fill/50 px-4 py-3">
          <ul className="space-y-1.5 text-base">
            {shares.map(([who, v]) => (
              <li key={who} className="flex items-center gap-2">
                <Avatar name={state.fullName(who)} me={who === me} size="sm" />
                <span className="min-w-0 flex-1 truncate">{state.name(who)}</span>
                <span className="font-semibold tabular-nums">{eur(v)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-sm text-muted">Aggiunta da {x.by === me ? 'te' : state.name(x.by)}</p>
            <Link to={`/gruppi/${id}/spesa/${x.id}`} className="flex min-h-11 items-center gap-1.5 text-base font-semibold text-brand-ink">
              <Pencil className="size-4" aria-hidden="true" />
              Modifica
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

function New() {
  return <span className="ml-1 inline-block rounded-full bg-friends px-2 py-0.5 align-middle text-xs font-bold text-white">nuova</span>
}

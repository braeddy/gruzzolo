import { useEffect, useRef } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowRight, Plus, Settings, UserPlus } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { BalanceText, InviteCard, LiveBadge } from '../../components/groupParts'
import { Button, ButtonLink, Notice } from '../../components/ui'
import type { GroupExpense, GroupPayment } from '../../lib/db'
import { dayLabel } from '../../lib/dates'
import { groupCategories, leaveGroup, markSeen, useGroup, useGroupLive, useGroupStatus } from '../../lib/groups'
import { eur } from '../../lib/money'

/** pagina di un gruppo: il tuo saldo, chi deve a chi e tutte le spese, aggiornate in tempo reale */
export function GroupPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const view = useGroup(id)
  const status = useGroupStatus(id)
  useGroupLive(id)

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

  type Entry = { kind: 'spesa'; item: GroupExpense } | { kind: 'pagamento'; item: GroupPayment }
  const entries: Entry[] = [
    ...state.expenses.map((item) => ({ kind: 'spesa' as const, item })),
    ...state.payments.map((item) => ({ kind: 'pagamento' as const, item })),
  ].sort((a, b) => b.item.date.localeCompare(a.item.date) || b.item.at - a.item.at)
  const days: { day: string; items: Entry[] }[] = []
  for (const e of entries) {
    const lastDay = days[days.length - 1]
    if (lastDay?.day === e.item.date) lastDay.items.push(e)
    else days.push({ day: e.item.date, items: [e] })
  }

  return (
    <Screen
      title={`${state.info.emoji} ${state.info.name}`}
      back="/gruppi"
      right={
        <Link
          to={`/gruppi/${id}/impostazioni`}
          aria-label="Persone e impostazioni del gruppo"
          title="Persone e impostazioni"
          className="grid size-11 place-items-center rounded-full hover:bg-black/5"
        >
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

      <section className="mt-3 rounded-2xl border border-line bg-white p-4 shadow-card">
        <BalanceText balance={state.myBalance} big />
        {state.myBalance === 0 && <p className="mt-1 text-base text-muted">Nessuno ti deve niente e non devi niente a nessuno.</p>}
      </section>

      <ButtonLink to={`/gruppi/${id}/spesa`} className="mt-4 w-full">
        <Plus className="size-6" aria-hidden="true" />
        Aggiungi una spesa
      </ButtonLink>

      {state.transfers.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 px-1 text-lg font-bold">Chi deve a chi</h2>
          <div className="divide-y divide-line rounded-2xl border border-line bg-white shadow-card">
            {state.transfers.map((t) => {
              const mine = t.from === me || t.to === me
              return (
                <div key={`${t.from}-${t.to}`} className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-4 ${mine ? 'bg-brand-soft/40' : ''}`}>
                  <p className="min-w-0 flex-1 text-base">
                    <strong>{state.name(t.from)}</strong> {t.from === me ? 'devi' : 'deve'} <strong className="tabular-nums">{eur(t.amount)}</strong> a{' '}
                    <strong>{t.to === me ? 'te' : state.name(t.to)}</strong>
                  </p>
                  <ButtonLink
                    size="sm"
                    variant="secondary"
                    to={`/gruppi/${id}/pagamento?${new URLSearchParams({ da: t.from, a: t.to, importo: String(t.amount) })}`}
                  >
                    Segna pagato
                  </ButtonLink>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 px-1 text-lg font-bold">Spese</h2>
        {days.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line bg-white p-4 text-base text-muted">
            Ancora nessuna spesa. Quando qualcuno paga qualcosa per il gruppo, segnatelo qui: tutti la vedono subito.
          </p>
        ) : (
          days.map((d) => (
            <div key={d.day} className="mb-4">
              <h3 className="px-1 pb-1.5 text-sm font-semibold text-muted">{dayLabel(d.day)}</h3>
              <div className="divide-y divide-line rounded-2xl border border-line bg-white shadow-card">
                {d.items.map((e) => {
                  const fresh = e.item.by !== me && e.item.at > seen
                  if (e.kind === 'pagamento') {
                    const p = e.item
                    return (
                      <Link key={p.id} to={`/gruppi/${id}/pagamento/${p.id}`} className="flex items-center gap-3 p-4 hover:bg-fill/50">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
                          💸
                        </span>
                        <span className="min-w-0 flex-1 text-base">
                          <span className="flex flex-wrap items-center gap-1">
                            <strong>{state.name(p.from)}</strong>
                            <ArrowRight className="size-4 text-muted" aria-label="ha dato a" />
                            <strong>{state.name(p.to)}</strong>
                            {fresh && <New />}
                          </span>
                          <span className="block text-sm text-muted">Soldi dati per pareggiare</span>
                        </span>
                        <span className="text-base font-semibold tabular-nums">{eur(p.amount)}</span>
                      </Link>
                    )
                  }
                  const x = e.item
                  const share = x.shares[me] ?? 0
                  return (
                    <Link key={x.id} to={`/gruppi/${id}/spesa/${x.id}`} className="flex items-center gap-3 p-4 hover:bg-fill/50">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
                        {groupCategories[x.category]?.emoji ?? '📦'}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-base font-semibold">{x.title}</span>
                          {fresh && <New />}
                        </span>
                        <span className="block truncate text-sm text-muted">Pagato da {x.paidBy === me ? 'te' : state.name(x.paidBy)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-base font-semibold tabular-nums">{eur(x.amount)}</span>
                        <span className="block text-sm text-muted tabular-nums">{share ? `tua parte ${eur(share)}` : 'non ti riguarda'}</span>
                      </span>
                    </Link>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </section>

      {state.members.length > 1 && !params.get('invita') && (
        <Button variant="secondary" className="mt-2 w-full" onClick={() => navigate(`/gruppi/${id}/impostazioni#invita`)}>
          <UserPlus className="size-5" aria-hidden="true" />
          Invita qualcun altro
        </Button>
      )}
    </Screen>
  )
}

function New() {
  return <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">nuova</span>
}

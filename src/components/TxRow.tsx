import { Link } from 'react-router'
import { Repeat } from 'lucide-react'
import type { Transaction } from '../lib/db'
import type { Data } from '../lib/finance'
import { eur } from '../lib/money'
import { txKinds } from '../lib/labels'

/** descrizione e icona di un movimento, uguali ovunque */
export function describeTx(d: Data, t: Transaction) {
  const account = d.accounts.find((a) => a.id === t.accountId)
  const to = d.accounts.find((a) => a.id === t.toAccountId)
  const holding = d.holdings.find((h) => h.id === t.holdingId)
  const category = d.categories.find((c) => c.id === t.categoryId)
  let emoji = category?.emoji ?? '🔹'
  let title = t.note || category?.name || txKinds[t.kind]
  let detail = category && t.note ? category.name : (account?.name ?? '')
  if (t.kind === 'trasferimento') {
    emoji = to?.kind === 'salvadanaio' ? (to.emoji ?? '🐷') : '🔁'
    title = t.note || `Verso ${to?.name ?? '?'}`
    detail = `${account?.name ?? '?'} → ${to?.name ?? '?'}`
  } else if (t.kind === 'investimento' || t.kind === 'disinvestimento') {
    emoji = t.kind === 'investimento' ? '📈' : '💸'
    title = t.note || holding?.name || txKinds[t.kind]
    detail = `${txKinds[t.kind]} · ${account?.name ?? ''}`
  } else if (account && t.note && category) {
    detail = `${category.name} · ${account.name}`
  }
  const sign = t.kind === 'entrata' || t.kind === 'disinvestimento' ? 1 : t.kind === 'trasferimento' ? 0 : -1
  return { emoji, title, detail, sign }
}

export function TxRow({ data, tx }: { data: Data; tx: Transaction }) {
  const { emoji, title, detail, sign } = describeTx(data, tx)
  return (
    <Link to={`/movimento/${tx.id}`} className="-mx-4 flex items-center gap-3 px-4 py-2.5 hover:bg-fill/60 active:bg-fill">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
        {emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 truncate text-[15px] font-semibold">
          <span className="truncate">{title}</span>
          {tx.recurringId && <Repeat className="size-3.5 shrink-0 text-muted" aria-label="ricorrente" />}
        </span>
        <span className="block truncate text-[13px] text-muted">{detail}</span>
      </span>
      <span className={`shrink-0 text-[15px] font-semibold tabular-nums ${sign > 0 ? 'text-brand' : sign === 0 ? 'text-muted' : ''}`}>
        {sign > 0 ? '+' : sign < 0 ? '−' : ''}
        {eur(tx.amount)}
      </span>
    </Link>
  )
}

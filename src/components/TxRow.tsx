import { Link } from 'react-router'
import { Repeat, UsersRound } from 'lucide-react'
import { SwipeRow } from './SwipeRow'
import type { Transaction } from '../lib/db'
import type { Data } from '../lib/finance'
import { eur } from '../lib/money'
import { dayLabel } from '../lib/dates'
import { txKinds } from '../lib/labels'
import { removeTransaction } from '../lib/ops'
import { removeGroupMovement } from '../lib/groups'

/** descrizione e icona di un movimento, uguali ovunque */
export function describeTx(d: Data, t: Transaction) {
  const account = d.accounts.find((a) => a.id === t.accountId)
  const to = d.accounts.find((a) => a.id === t.toAccountId)
  const category = d.categories.find((c) => c.id === t.categoryId)
  // con un conto solo il nome del conto non dice niente: si mostra solo se ce ne sono più di uno
  const manyAccounts = d.accounts.filter((a) => !a.archived && a.kind !== 'gruppo' && a.kind !== 'salvadanaio').length > 1
  const fromGroup = t.id.startsWith('g-')
  let emoji = category?.emoji ?? '🔹'
  let title = t.note || category?.name || txKinds[t.kind]
  let detail = category && t.note ? category.name : manyAccounts ? (account?.name ?? '') : ''
  if (t.kind === 'trasferimento') {
    emoji = to?.kind === 'salvadanaio' ? (to.emoji ?? '🐷') : fromGroup ? '🤝' : '🔁'
    title = t.note || `Verso ${to?.name ?? '?'}`
    detail = fromGroup ? 'Con il gruppo' : `${account?.name ?? '?'} → ${to?.name ?? '?'}`
  } else if (t.kind === 'investimento' || t.kind === 'disinvestimento') {
    // movimenti di quando l'app seguiva anche gli investimenti
    emoji = '📦'
    title = t.note || txKinds[t.kind]
    detail = txKinds[t.kind]
  } else if (account && t.note && category && manyAccounts) {
    detail = `${category.name} · ${account.name}`
  }
  const sign = t.kind === 'entrata' ? 1 : t.kind === 'uscita' ? -1 : 0
  return { emoji, title, detail, sign, fromGroup }
}

/** withDay: dove i movimenti non sono già divisi per giorno, il giorno sta nella riga. Si trascina a sinistra per eliminare */
export function TxRow({ data, tx, withDay = false, peek = false }: { data: Data; tx: Transaction; withDay?: boolean; peek?: boolean }) {
  const { emoji, title, detail, sign, fromGroup } = describeTx(data, tx)
  const line = [withDay ? dayLabel(tx.date) : '', detail].filter(Boolean).join(' · ')
  const row = (
    <Link to={`/movimento/${tx.id}`} draggable={false} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-fill/60 active:bg-fill">
      <span className="w-7 shrink-0 text-center text-[1.375rem] leading-none" aria-hidden="true">
        {emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-base font-medium">
          <span className="truncate">{title}</span>
          {tx.recurringId && <Repeat className="size-3.5 shrink-0 text-muted" aria-label="si ripete" />}
          {fromGroup && <UsersRound className="size-3.5 shrink-0 text-muted" aria-label="dal gruppo" />}
        </span>
        {line && <span className="block truncate text-sm text-muted">{line}</span>}
      </span>
      <span className={`shrink-0 text-base font-semibold tabular-nums ${sign > 0 ? 'text-in-ink' : sign === 0 ? 'text-muted' : ''}`}>
        {sign > 0 ? '+' : sign < 0 ? '−' : ''}
        {eur(tx.amount)}
      </span>
    </Link>
  )
  // la tua parte di una spesa di gruppo si cambia solo dal gruppo: trascinandola si elimina la spesa nel gruppo, per tutti
  if (fromGroup)
    return (
      <SwipeRow label={`${title} per tutto il gruppo`} peek={peek} onDelete={() => removeGroupMovement(tx.id)}>
        {row}
      </SwipeRow>
    )
  return (
    <SwipeRow label={title} peek={peek} onDelete={() => removeTransaction(tx)}>
      {row}
    </SwipeRow>
  )
}

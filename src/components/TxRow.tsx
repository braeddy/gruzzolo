import { Link } from 'react-router'
import { Repeat, UsersRound } from 'lucide-react'
import { IconTile, type Tone } from './ui'
import type { Transaction } from '../lib/db'
import type { Data } from '../lib/finance'
import { eur } from '../lib/money'
import { dayLabel } from '../lib/dates'
import { txKinds } from '../lib/labels'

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
  let tone: Tone = t.kind === 'entrata' ? 'in' : fromGroup ? 'friends' : 'neutral'
  if (t.kind === 'trasferimento') {
    emoji = to?.kind === 'salvadanaio' ? (to.emoji ?? '🐷') : fromGroup ? '🤝' : '🔁'
    title = t.note || `Verso ${to?.name ?? '?'}`
    detail = fromGroup ? 'Con il gruppo' : `${account?.name ?? '?'} → ${to?.name ?? '?'}`
    tone = fromGroup ? 'friends' : 'saved'
  } else if (t.kind === 'investimento' || t.kind === 'disinvestimento') {
    // movimenti di quando l'app seguiva anche gli investimenti
    emoji = '📦'
    title = t.note || txKinds[t.kind]
    detail = txKinds[t.kind]
    tone = 'saved'
  } else if (account && t.note && category && manyAccounts) {
    detail = `${category.name} · ${account.name}`
  }
  const sign = t.kind === 'entrata' ? 1 : t.kind === 'uscita' ? -1 : 0
  return { emoji, title, detail, sign, tone, fromGroup }
}

/** withDay: dove i movimenti non sono già divisi per giorno, il giorno sta nella riga */
export function TxRow({ data, tx, withDay = false }: { data: Data; tx: Transaction; withDay?: boolean }) {
  const { emoji, title, detail, sign, tone, fromGroup } = describeTx(data, tx)
  const line = [withDay ? dayLabel(tx.date) : '', detail].filter(Boolean).join(' · ')
  return (
    <Link to={`/movimento/${tx.id}`} className="-mx-4 flex items-center gap-3 px-4 py-2.5 hover:bg-fill/60 active:bg-fill">
      <IconTile icon={emoji} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-base font-semibold">
          <span className="truncate">{title}</span>
          {tx.recurringId && <Repeat className="size-3.5 shrink-0 text-muted" aria-label="si ripete" />}
          {fromGroup && <UsersRound className="size-3.5 shrink-0 text-muted" aria-label="dal gruppo" />}
        </span>
        {line && <span className="block truncate text-sm text-muted">{line}</span>}
      </span>
      <span className={`shrink-0 text-base font-bold tabular-nums ${sign > 0 ? 'text-in-ink' : sign === 0 ? 'text-muted' : ''}`}>
        {sign > 0 ? '+' : sign < 0 ? '−' : ''}
        {eur(tx.amount)}
      </span>
    </Link>
  )
}

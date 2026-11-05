import { useState } from 'react'
import { Check, CloudOff, Copy, LoaderCircle, Share2 } from 'lucide-react'
import { Button } from './ui'
import type { GroupMember, GroupRow } from '../lib/db'
import { formatCode } from '../lib/crypto'
import { inviteText, type LiveStatus } from '../lib/groups'
import { addDays, today } from '../lib/dates'
import { eur } from '../lib/money'

/** "Ti devono 40 €" / "Devi 23 €" / "In pari", sempre con parola + colore */
export function BalanceText({ balance, big }: { balance: number; big?: boolean }) {
  const label = balance > 0 ? 'Ti devono' : balance < 0 ? 'Devi' : 'Sei in pari'
  const tone = balance > 0 ? 'text-saved-ink' : balance < 0 ? 'text-out-ink' : 'text-muted'
  if (big)
    return (
      <div>
        <p className="text-base font-semibold text-muted">{label}</p>
        {balance !== 0 && <p className={`text-[2.75rem] leading-tight font-extrabold tracking-tight ${tone}`}>{eur(Math.abs(balance))}</p>}
      </div>
    )
  return (
    <span className="shrink-0 text-right">
      <span className="block text-sm text-muted">{label}</span>
      {balance !== 0 && <span className={`block text-lg font-bold tabular-nums ${tone}`}>{eur(Math.abs(balance), { round: Math.abs(balance) >= 10000 })}</span>}
    </span>
  )
}

/** l'iniziale di una persona in un cerchietto: si riconosce a colpo d'occhio chi è chi */
export function Avatar({ name, me, size = 'md' }: { name: string; me?: boolean; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'size-7 text-sm' : 'size-10 text-base'
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-bold uppercase ${box} ${me ? 'bg-friends text-white' : 'bg-friends-soft text-friends-ink'}`} aria-hidden="true">
      {name.trim().charAt(0) || '?'}
    </span>
  )
}

/** lo stato della connessione: si fa notare solo quando c'è qualcosa da sapere */
export function LiveBadge({ status, pending }: { status: LiveStatus; pending: number }) {
  if (status === 'offline')
    return (
      <p className="flex items-center gap-1.5 text-sm text-warn-ink">
        <CloudOff className="size-4" aria-hidden="true" />
        Offline{pending ? `: ${pending} ${pending === 1 ? 'modifica partirà' : 'modifiche partiranno'} appena torna internet` : ''}
      </p>
    )
  if (status === 'carico' || pending > 0)
    return (
      <p className="flex items-center gap-1.5 text-sm text-muted">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        {pending ? 'Invio le modifiche…' : 'Aggiorno…'}
      </p>
    )
  if (status === 'errore') return <p className="text-sm text-warn-ink">Il server non risponde: riprovo tra poco.</p>
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted">
      <span className="size-2 rounded-full bg-good" aria-hidden="true" />
      Aggiornato
    </p>
  )
}

/** scelta di una o più persone del gruppo, con pulsanti grandi */
export function MemberPicker({
  members,
  me,
  selected,
  onToggle,
  multiple,
  label,
}: {
  members: GroupMember[]
  me: string
  selected: string[]
  onToggle: (id: string) => void
  multiple?: boolean
  label: string
}) {
  return (
    <div role={multiple ? 'group' : 'radiogroup'} aria-label={label} className="flex flex-wrap gap-2">
      {members.map((m) => {
        const on = selected.includes(m.id)
        return (
          <button
            key={m.id}
            type="button"
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={on}
            onClick={() => onToggle(m.id)}
            className={`flex h-12 items-center gap-2 rounded-xl border pr-3.5 pl-2 text-base font-semibold transition ${on ? 'border-brand bg-brand-soft text-ink ring-1 ring-brand' : 'border-line bg-card hover:bg-fill'}`}
          >
            <Avatar name={m.name} me={m.id === me} size="sm" />
            {m.id === me ? `${m.name} (tu)` : m.name}
            {multiple && on && <Check className="size-4 text-brand-ink" strokeWidth={3} aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

/** Oggi / Ieri / un altro giorno */
export function DateChoice({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = today()
  const y = addDays(t, -1)
  const chip = (on: boolean) =>
    `flex h-12 items-center rounded-xl border px-4 text-base font-semibold ${on ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-card hover:bg-fill'}`
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={chip(value === t)} onClick={() => onChange(t)}>
        Oggi
      </button>
      <button type="button" className={chip(value === y)} onClick={() => onChange(y)}>
        Ieri
      </button>
      <input
        type="date"
        value={value}
        max={t}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        aria-label="Un altro giorno"
        className={`${chip(value !== t && value !== y)} min-w-0 bg-card`}
      />
    </div>
  )
}

/** manda un testo con il foglio di condivisione del telefono; dove non c'è, lo copia */
export async function shareText(text: string): Promise<'condiviso' | 'copiato' | 'errore' | 'annullato'> {
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return 'condiviso'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'annullato'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copiato'
  } catch {
    return 'errore'
  }
}

/** invito pronto da mandare (WhatsApp, messaggi...): dentro c'è un link che porta dritto nel gruppo */
export function InviteCard({ group }: { group: GroupRow }) {
  const [copied, setCopied] = useState('')
  const formatted = formatCode(group.code)

  function flash(what: string) {
    setCopied(what)
    setTimeout(() => setCopied(''), 2000)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(formatted)
      flash('codice')
    } catch {
      setCopied('errore')
    }
  }

  async function share() {
    const how = await shareText(inviteText(group, formatted))
    if (how === 'copiato') flash('invito')
    if (how === 'errore') setCopied('errore')
  }

  return (
    <section className="rounded-2xl border border-line bg-friends-soft p-4">
      <h2 className="text-lg font-bold">Invita gli altri</h2>
      <p className="mt-1 text-base">Manda l’invito su WhatsApp: chi lo riceve tocca il link e sceglie il suo nome.</p>
      <Button onClick={share} className="mt-3 w-full">
        <Share2 className="size-5" aria-hidden="true" />
        {copied === 'invito' ? 'Invito copiato' : 'Manda l’invito'}
      </Button>
      <details className="mt-3 text-base">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Ha già l’app installata? Serve il codice</summary>
        <p className="mt-1 rounded-xl bg-card p-3 font-mono text-lg font-bold tracking-wider select-all">{formatted.replace(/-/g, ' ')}</p>
        <Button variant="secondary" onClick={copy} className="mt-2 w-full">
          {copied === 'codice' ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
          {copied === 'codice' ? 'Copiato' : 'Copia il codice'}
        </Button>
      </details>
      {copied === 'errore' && <p className="mt-2 text-sm text-bad-ink">Non riesco a copiare: tieni premuto sul codice e copialo a mano.</p>}
      <p className="mt-2 text-sm text-muted">Chi ha il codice vede e modifica le spese del gruppo, mai i tuoi conti personali.</p>
    </section>
  )
}

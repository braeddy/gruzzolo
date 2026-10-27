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
  const tone = balance > 0 ? 'text-good-ink' : balance < 0 ? 'text-bad-ink' : 'text-muted'
  if (big)
    return (
      <div>
        <p className="text-base font-semibold text-muted">{label}</p>
        {balance !== 0 && <p className={`text-[2.5rem] leading-tight font-bold tabular-nums ${tone}`}>{eur(Math.abs(balance))}</p>}
      </div>
    )
  return (
    <span className="shrink-0 text-right">
      <span className="block text-sm text-muted">{label}</span>
      {balance !== 0 && <span className={`block text-lg font-bold tabular-nums ${tone}`}>{eur(Math.abs(balance), { round: Math.abs(balance) >= 10000 })}</span>}
    </span>
  )
}

/** pallino di stato: le modifiche degli altri arrivano da sole */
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
    <p className="flex items-center gap-1.5 text-sm text-good-ink">
      <span className="relative flex size-2.5" aria-hidden="true">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-60" />
        <span className="relative inline-flex size-2.5 rounded-full bg-good" />
      </span>
      Aggiornato in tempo reale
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
            className={`flex h-12 items-center gap-2 rounded-xl border px-4 text-base font-semibold transition ${on ? 'border-brand bg-brand-soft text-ink ring-1 ring-brand' : 'border-line bg-white hover:bg-fill'}`}
          >
            {multiple && (
              <span className={`grid size-5 place-items-center rounded-md border ${on ? 'border-brand bg-brand text-white' : 'border-line'}`} aria-hidden="true">
                {on && <Check className="size-3.5" strokeWidth={3} />}
              </span>
            )}
            {m.id === me ? `${m.name} (tu)` : m.name}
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
    `flex h-12 items-center rounded-xl border px-4 text-base font-semibold ${on ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-white hover:bg-fill'}`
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
        className={`${chip(value !== t && value !== y)} min-w-0 bg-white`}
      />
    </div>
  )
}

/** codice del gruppo e invito pronto da mandare (WhatsApp, messaggi...) */
export function InviteCard({ group }: { group: GroupRow }) {
  const [copied, setCopied] = useState('')
  const formatted = formatCode(group.code)

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      setTimeout(() => setCopied(''), 2000)
    } catch {
      setCopied('errore')
    }
  }

  async function share() {
    const text = inviteText(group, formatted)
    if (navigator.share) {
      try {
        await navigator.share({ text })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    copy(text, 'invito')
  }

  return (
    <section className="rounded-2xl border border-brand/30 bg-brand-soft/60 p-4">
      <h2 className="text-lg font-bold">Invita gli altri</h2>
      <p className="mt-1 text-base text-muted">Manda l’invito su WhatsApp: chi lo riceve apre Gruzzolo, va su Gruppi → «Ho un codice» e sceglie il suo nome.</p>
      <p className="mt-3 rounded-xl bg-white p-3 font-mono text-xl font-bold tracking-wider select-all">{formatted.replace(/-/g, ' ')}</p>
      <div className="mt-3 grid gap-2">
        <Button onClick={share}>
          <Share2 className="size-5" aria-hidden="true" />
          {copied === 'invito' ? 'Copiato' : 'Invia invito'}
        </Button>
        <Button variant="secondary" onClick={() => copy(formatted, 'codice')}>
          {copied === 'codice' ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
          {copied === 'codice' ? 'Copiato' : 'Copia codice'}
        </Button>
      </div>
      {copied === 'errore' && <p className="mt-2 text-sm text-bad-ink">Non riesco a copiare: tieni premuto sul codice e copialo a mano.</p>}
      <p className="mt-3 text-sm text-muted">Chi ha il codice vede e modifica le spese del gruppo (non i tuoi conti personali).</p>
    </section>
  )
}

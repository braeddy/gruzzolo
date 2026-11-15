import { useRef, useState, type ReactNode } from 'react'
import { Check, CloudOff, Copy, LoaderCircle, Share2 } from 'lucide-react'
import { Button } from './ui'
import type { GroupMember, GroupRow } from '../lib/db'
import { formatCode } from '../lib/crypto'
import { inviteText, type LiveStatus } from '../lib/groups'
import { addDays, today } from '../lib/dates'
import { eur } from '../lib/money'
import { photoFromFile, safePhoto } from '../lib/photo'
import { offerUndo } from '../lib/undo'
import { icons } from './icons'

const balanceLabel = (b: number) => (b > 0 ? 'Ti devono' : b < 0 ? 'Devi' : 'Sei in pari')
const balanceTone = (b: number) => (b > 0 ? 'text-saved-ink' : b < 0 ? 'text-out-ink' : 'text-muted')

/** "Ti devono 40 €" / "Devi 23 €" / "Sei in pari" in grande, sempre con parola + colore */
export function BalanceText({ balance, big }: { balance: number; big?: boolean }) {
  if (big)
    return (
      <div>
        <p className="text-base text-muted">{balanceLabel(balance)}</p>
        {balance !== 0 && <p className={`text-[2.75rem] leading-tight font-extrabold tracking-tight ${balanceTone(balance)}`}>{eur(Math.abs(balance))}</p>}
      </div>
    )
  return <BalanceInline balance={balance} />
}

/** la stessa cosa su una riga, per gli elenchi */
export function BalanceInline({ balance }: { balance: number }) {
  if (balance === 0) return <span className="shrink-0 text-base text-muted">in pari</span>
  return (
    <span className="shrink-0 text-right text-base">
      <span className="text-muted">{balanceLabel(balance).toLowerCase()} </span>
      <span className={`font-semibold tabular-nums ${balanceTone(balance)}`}>{eur(Math.abs(balance), { round: Math.abs(balance) >= 10000 })}</span>
    </span>
  )
}

/** i colori delle persone (index.css, p1…p6): scritti per intero perché Tailwind li trovi */
const tones = ['bg-p1 text-p1-on', 'bg-p2 text-p2-on', 'bg-p3 text-p3-on', 'bg-p4 text-p4-on', 'bg-p5 text-p5-on', 'bg-p6 text-p6-on']
export const toneBg = ['bg-p1', 'bg-p2', 'bg-p3', 'bg-p4', 'bg-p5', 'bg-p6']
const toneRing = ['ring-p1', 'ring-p2', 'ring-p3', 'ring-p4', 'ring-p5', 'ring-p6']

/** la foto della persona o, se non l'ha messa, l'iniziale in un cerchietto del suo colore: si riconosce a colpo d'occhio chi è chi */
export function Avatar({ name, me, tone, photo, size = 'md', ring = '' }: { name: string; me?: boolean; tone?: number; photo?: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; ring?: string }) {
  const box = size === 'xs' ? 'size-5 text-[0.6875rem]' : size === 'sm' ? 'size-7 text-sm' : size === 'lg' ? 'size-11 text-lg' : size === 'xl' ? 'size-24 text-[2.5rem]' : 'size-10 text-base'
  const src = safePhoto(photo)
  // sulla foto resta un bordo del colore della persona: così la striscia «chi ha pagato quanto» si legge lo stesso
  const edge = ring || (tone !== undefined ? `ring-2 ${toneRing[tone % toneRing.length]}` : '')
  if (src) return <img src={src} alt="" aria-hidden="true" draggable={false} className={`shrink-0 rounded-full bg-fill object-cover ${box} ${edge}`} />
  const color = tone !== undefined ? tones[tone % tones.length] : me ? 'bg-friends text-white' : 'bg-friends-soft text-friends-ink'
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-poster font-extrabold uppercase ${box} ${color} ${ring}`} aria-hidden="true">
      {name.trim().charAt(0) || '?'}
    </span>
  )
}

/** le facce del gruppo una sopra l'altra, come nelle chat di gruppo; oltre `max` un «+N» */
export function AvatarStack({ members, me, tone, max = 4, ring = 'ring-2 ring-card' }: { members: { id: string; name: string; photo?: string }[]; me: string; tone?: (id: string) => number; max?: number; ring?: string }) {
  const shown = members.slice(0, max)
  const more = members.length - shown.length
  return (
    <span className="flex items-center" aria-label={`${members.length} ${members.length === 1 ? 'persona' : 'persone'}`}>
      {shown.map((m, i) => (
        <span key={m.id} className={i ? "-ml-1.5" : ""}>
          <Avatar name={m.name} me={m.id === me} tone={tone?.(m.id)} photo={m.photo} size="sm" ring={ring} />
        </span>
      ))}
      {more > 0 && (
        <span className={`-ml-1.5 grid size-7 place-items-center rounded-full bg-fill font-poster text-sm font-bold text-muted ${ring}`} aria-hidden="true">
          +{more}
        </span>
      )}
    </span>
  )
}

/** il saldo in una pastiglia colorata: verde acqua se ti devono, arancione se devi */
export function BalancePill({ balance }: { balance: number }) {
  const tone = balance > 0 ? 'bg-saved-soft text-saved-ink' : balance < 0 ? 'bg-out-soft text-out-ink' : 'bg-fill text-muted'
  return (
    <span className={`inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 font-poster text-base font-bold tabular-nums ${tone}`}>
      {balance === 0 ? 'in pari' : `${balanceLabel(balance).toLowerCase()} ${eur(Math.abs(balance), { round: Math.abs(balance) >= 10000 })}`}
    </span>
  )
}

/**
 * persona per persona, una barra che parte dal centro: a destra chi deve ricevere (verde acqua), a sinistra chi deve
 * dare (arancione). Sotto il nome quanto ha pagato e quanto gli toccava: da lì nasce la barra.
 */
export function BalanceBars({ stats, me, tone, photo }: { stats: { id: string; name: string; paid: number; share: number; balance: number }[]; me: string; tone?: (id: string) => number; photo?: (id: string) => string | undefined }) {
  const max = Math.max(1, ...stats.map((s) => Math.abs(s.balance)))
  return (
    <ul className="divide-y divide-line">
      {stats.map((m) => {
        const w = `${Math.max(m.balance ? 3 : 0, (Math.abs(m.balance) / max) * 50)}%`
        return (
          <li key={m.id} className="flex items-center gap-3 px-4 py-3">
            <Avatar name={m.name} me={m.id === me} tone={tone?.(m.id)} photo={photo?.(m.id)} />
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline justify-between gap-2">
                <span className="truncate font-poster text-lg font-bold">{m.id === me ? 'Tu' : m.name}</span>
                <span className={`shrink-0 font-poster text-lg font-extrabold tabular-nums ${balanceTone(m.balance)}`}>
                  {m.balance === 0 ? 'in pari' : `${m.balance > 0 ? (m.id === me ? 'ricevi' : 'riceve') : m.id === me ? 'dai' : 'dà'} ${eur(Math.abs(m.balance))}`}
                </span>
              </p>
              <span className="relative mt-1.5 block h-2 rounded-full bg-fill" aria-hidden="true">
                <span className="absolute inset-y-[-3px] left-1/2 w-px bg-line" />
                {m.balance !== 0 && <span className={`absolute inset-y-0 rounded-full ${m.balance > 0 ? 'left-1/2 bg-saved' : 'right-1/2 bg-out'}`} style={{ width: w }} />}
              </span>
              <p className="mt-1 text-sm text-muted tabular-nums">
                {m.id === me ? 'hai pagato' : 'ha pagato'} {eur(m.paid, { round: true })} su {eur(m.share, { round: true })}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * scegli, cambi o togli una foto (la tua o quella del gruppo). Un solo pulsante senza `capture`: il telefono propone
 * fotocamera o galleria. Togliere si fa subito, con «Annulla».
 */
export function PhotoPicker({ photo, fallback, square, what, onChange }: { photo?: string; fallback: ReactNode; square?: boolean; what: string; onChange: (photo: string | null) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const src = safePhoto(photo)
  const Icon = icons.foto

  async function pick(file?: File) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      await onChange(await photoFromFile(file))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    const old = src
    await onChange(null)
    offerUndo(`${what[0].toUpperCase()}${what.slice(1)} tolta`, () => onChange(old ?? null))
  }

  return (
    <div>
      <div className="flex items-center gap-4">
        {src ? <img src={src} alt={what} className={`size-20 shrink-0 object-cover ${square ? 'rounded-2xl' : 'rounded-full'}`} /> : fallback}
        <div className="min-w-0 flex-1 space-y-2">
          <Button variant="secondary" size="sm" busy={busy} onClick={() => input.current?.click()} className="w-full">
            <Icon className="size-5" aria-hidden="true" />
            {src ? 'Cambia foto' : 'Scegli una foto'}
          </Button>
          {src && (
            <button type="button" onClick={remove} className="flex min-h-11 w-full items-center justify-center text-base font-semibold text-muted">
              Togli la foto
            </button>
          )}
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} aria-label={`Scegli ${what}`} />
      {error && <p className="mt-2 text-sm text-bad-ink">{error}</p>}
    </div>
  )
}

/** lo stato della connessione: si fa vedere solo quando c'è qualcosa da sapere */
export function LiveBadge({ status, pending }: { status: LiveStatus; pending: number }) {
  if (status === 'offline')
    return (
      <p className="mb-2 flex items-center gap-1.5 px-1 text-sm text-warn-ink">
        <CloudOff className="size-4" aria-hidden="true" />
        Offline{pending ? `: ${pending} ${pending === 1 ? 'modifica partirà' : 'modifiche partiranno'} appena torna internet` : ''}
      </p>
    )
  if (status === 'errore') return <p className="mb-2 px-1 text-sm text-warn-ink">Il server non risponde: riprovo tra poco.</p>
  if (status === 'carico' || pending > 0)
    return (
      <p className="mb-2 flex items-center gap-1.5 px-1 text-sm text-muted">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        {pending ? 'Invio le modifiche…' : 'Aggiorno…'}
      </p>
    )
  return null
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
            className={`flex h-11 items-center gap-1.5 rounded-full px-4 text-base font-medium transition ${on ? 'bg-brand text-white' : 'bg-ink/[.07] hover:bg-ink/10'}`}
          >
            {multiple && on && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
            {m.id === me ? 'Tu' : m.name}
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
  const chip = (on: boolean) => `flex h-11 items-center rounded-full px-4 text-base font-medium ${on ? 'bg-brand text-white' : 'bg-ink/[.07] hover:bg-ink/10'}`
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={chip(value === t)} onClick={() => onChange(t)}>
        Oggi
      </button>
      <button type="button" className={chip(value === y)} onClick={() => onChange(y)}>
        Ieri
      </button>
      <input type="date" value={value} max={t} onChange={(e) => e.target.value && onChange(e.target.value)} aria-label="Un altro giorno" className="h-11 min-w-0 rounded-full bg-ink/[.07] px-3 text-base" />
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
    <section className="rounded-2xl bg-card p-4">
      <p className="text-base">Manda l’invito: chi lo riceve tocca il link e sceglie il suo nome.</p>
      <Button onClick={share} className="mt-3 w-full">
        <Share2 className="size-5" aria-hidden="true" />
        {copied === 'invito' ? 'Invito copiato' : 'Manda l’invito'}
      </Button>
      <details className="mt-1 text-base">
        <summary className="flex min-h-11 cursor-pointer items-center text-muted">Ha già l’app installata? Serve il codice</summary>
        <p className="rounded-xl bg-fill p-3 font-mono text-lg font-bold tracking-wider select-all">{formatted.replace(/-/g, ' ')}</p>
        <Button variant="secondary" size="sm" onClick={copy} className="mt-2 w-full">
          {copied === 'codice' ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
          {copied === 'codice' ? 'Copiato' : 'Copia il codice'}
        </Button>
      </details>
      {copied === 'errore' && <p className="mt-2 text-sm text-bad-ink">Non riesco a copiare: tieni premuto sul codice e copialo a mano.</p>}
    </section>
  )
}

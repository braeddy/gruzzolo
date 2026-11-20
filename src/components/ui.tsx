import {
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Link, type LinkProps } from 'react-router'
import { ChevronDown, ChevronLeft, ChevronRight, Info, LoaderCircle, type LucideIcon } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'brand' | 'danger'
type Size = 'md' | 'sm'
type Look = { variant?: Variant; size?: Size }

// Pulsanti a pillola come in iOS: il principale è verde «vetro colorato», il secondario grigio chiaro
const variants: Record<Variant, string> = {
  primary: 'glass-tint hover:brightness-105',
  secondary: 'bg-ink/[.07] text-ink hover:bg-ink/10 active:bg-ink/10',
  brand: 'bg-ink text-canvas active:opacity-90',
  danger: 'bg-bad-soft text-bad-ink active:bg-bad-soft',
}

const sizes: Record<Size, string> = {
  md: 'min-h-13 rounded-full px-6 py-2 text-lg',
  sm: 'min-h-11 rounded-full px-4 py-1.5 text-base',
}

export function buttonClass({ variant = 'primary', size = 'md' }: Look, className = '') {
  return `inline-flex items-center justify-center gap-2 text-center leading-tight font-semibold transition-[transform,background-color,filter] duration-300 ease-spring active:scale-[.97] disabled:pointer-events-none disabled:opacity-50 ${sizes[size]} ${variants[variant]} ${className}`
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & Look & { busy?: boolean }

export function Button({ variant, size, busy = false, className, disabled, children, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={buttonClass({ variant, size }, className)} disabled={disabled || busy} {...props}>
      {busy && <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function ButtonLink({ variant, size, className, ...props }: LinkProps & Look) {
  return <Link className={buttonClass({ variant, size }, className)} {...props} />
}

// ---------- campi ----------

const inputClass =
  'h-12 w-full rounded-xl border border-line bg-field px-4 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20'

function Field({ id, label, hint, className, children }: { id: string; label: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-base font-semibold">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }

export function TextField({ label, hint, className, ...props }: FieldProps) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} className={inputClass} />
    </Field>
  )
}

/** campo per importi in euro: tastiera numerica dell'iPhone */
export function MoneyField({ label, hint, className, ...props }: FieldProps) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...props}
          className={`${inputClass} pr-10`}
        />
        <span className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-muted">€</span>
      </div>
    </Field>
  )
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string }

export function SelectField({ label, hint, className, children, ...props }: SelectProps) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <select id={id} {...props} className={`${inputClass} appearance-none`}>
        {children}
      </select>
    </Field>
  )
}

type AreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }

export function TextArea({ label, hint, className, ...props }: AreaProps) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <textarea
        id={id}
        rows={3}
        {...props}
        className="w-full rounded-xl border border-line bg-field px-4 py-3 text-base outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
      />
    </Field>
  )
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-3 py-1 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-fill-strong transition-colors duration-300 peer-checked:bg-brand after:absolute after:top-[2px] after:left-[2px] after:size-[27px] after:rounded-full after:bg-white after:shadow-[0_2px_6px_rgba(0,0,0,.18),0_0_0_.5px_rgba(0,0,0,.06)] after:transition-transform after:duration-300 after:ease-spring peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-ink"
      />
    </label>
  )
}

/** scelta tra poche opzioni (interruttore a segmenti) */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  label: string
}) {
  const index = options.findIndex((o) => o.value === value)
  return (
    <div role="radiogroup" aria-label={label} className="relative flex rounded-full bg-ink/[.07] p-1">
      {/* la scelta è una pillola che scivola sotto l'opzione toccata */}
      {index >= 0 && (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 left-1 rounded-full bg-thumb shadow-[0_1px_2px_rgba(0,0,0,.1),0_4px_12px_-4px_rgba(0,0,0,.16)] transition-transform duration-500 ease-spring"
          style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
        />
      )}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`relative min-h-10 flex-1 basis-0 rounded-full px-2 text-base font-semibold transition-colors duration-300 ${value === o.value ? 'text-ink' : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-base font-medium transition-[transform,background-color] duration-300 ease-spring active:scale-95 ${active ? 'bg-brand text-white' : 'bg-ink/[.07] hover:bg-ink/10 active:bg-ink/10'}`}
    >
      {children}
    </button>
  )
}

// ---------- piastrine ----------

/** di cosa parla un riquadro: il colore è sempre lo stesso per la stessa cosa (vedi index.css) */
export type Tone = 'brand' | 'in' | 'out' | 'saved' | 'friends' | 'warn' | 'bad' | 'neutral' | 'plain'

const tileTones: Record<Tone, string> = {
  brand: 'bg-brand-soft text-brand-ink',
  in: 'bg-in-soft text-in-ink',
  out: 'bg-out-soft text-out-ink',
  saved: 'bg-saved-soft text-saved-ink',
  friends: 'bg-friends-soft text-friends-ink',
  warn: 'bg-warn-soft text-warn-ink',
  bad: 'bg-bad-soft text-bad-ink',
  neutral: 'bg-fill text-ink',
  // senza piastrina: nelle righe degli elenchi basta l'icona
  plain: 'text-ink',
}

const tileSizes = {
  sm: { box: 'size-8 rounded-[0.625rem] text-lg', icon: 'size-[18px]' },
  // nelle righe degli elenchi: senza piastrina, grande come le emoji e le facce delle impostazioni dei gruppi
  row: { box: 'size-8 text-[1.375rem]', icon: 'size-[22px]' },
  md: { box: 'size-11 rounded-xl text-[1.375rem]', icon: 'size-[22px]' },
  lg: { box: 'size-14 rounded-2xl text-3xl', icon: 'size-7' },
}

export type TileIcon = LucideIcon | string

/** la piastrina con dentro un'icona o un'emoji: tutta la gerarchia delle icone passa da qui (vedi icons.ts) */
export function IconTile({ icon: Icon, tone = 'neutral', size = 'md', className = '' }: { icon: TileIcon; tone?: Tone; size?: keyof typeof tileSizes; className?: string }) {
  const look = tileSizes[size]
  return (
    <span className={`grid shrink-0 place-items-center leading-none ${look.box} ${tileTones[tone]} ${className}`} aria-hidden="true">
      {typeof Icon === 'string' ? Icon : <Icon className={look.icon} strokeWidth={2.2} />}
    </span>
  )
}

// ---------- blocchi ----------

export function Notice({ children, className = '', tone = 'brand' }: { children: ReactNode; className?: string; tone?: 'brand' | 'warn' }) {
  return (
    <div className={`flex gap-3 rounded-xl p-3 text-base ${tone === 'warn' ? 'bg-warn-soft' : 'bg-brand-soft'} ${className}`}>
      <Info className={`mt-0.5 size-5 shrink-0 ${tone === 'warn' ? 'text-warn-ink' : 'text-brand-ink'}`} aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-bad-soft p-3 text-base text-bad-ink">
      {children}
    </p>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-card p-4 ${className}`}>{children}</div>
}

/** titolo di una sezione della pagina, con link facoltativo a destra ("Vedi tutti") */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex items-baseline justify-between gap-3 px-1">
      <h2 className="text-lg font-bold">{children}</h2>
      {action}
    </div>
  )
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="shrink-0 py-1 text-[0.9375rem] font-semibold text-brand-ink">
      {children}
    </Link>
  )
}

// Gruppo di righe dentro un riquadro bianco, con il titolo sopra: grande come nelle impostazioni dei gruppi e nei riquadri del mese
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      {title && <h2 className="px-1 pb-2 text-lg leading-tight font-bold">{title}</h2>}
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">{children}</div>
    </section>
  )
}

const rowClass = 'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-base'

type RowIcon = TileIcon

function RowContent({ icon, tone, children, detail, trailing }: { icon?: RowIcon; tone?: Tone; children: ReactNode; detail?: ReactNode; trailing?: ReactNode }) {
  return (
    <>
      {icon && <IconTile icon={icon} tone={tone ?? 'plain'} size={tone && tone !== 'plain' ? 'sm' : 'row'} />}
      {/* niente testo tagliato: con il testo grande le righe vanno a capo */}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{children}</span>
        {detail && <span className="block text-sm text-muted">{detail}</span>}
      </span>
      {trailing}
    </>
  )
}

export function Row({ icon, tone, children, detail, trailing }: { icon?: RowIcon; tone?: Tone; children: ReactNode; detail?: ReactNode; trailing?: ReactNode }) {
  return (
    <div className={rowClass}>
      <RowContent icon={icon} tone={tone} detail={detail} trailing={trailing}>
        {children}
      </RowContent>
    </div>
  )
}

export function RowLink({ to, icon, tone, children, detail, value }: { to: string; icon?: RowIcon; tone?: Tone; children: ReactNode; detail?: ReactNode; value?: ReactNode }) {
  return (
    <Link to={to} className={`${rowClass} hover:bg-fill/60 active:bg-fill`}>
      <RowContent
        icon={icon}
        tone={tone}
        detail={detail}
        trailing={
          <>
            {value !== undefined && <span className="shrink-0 text-base text-muted tabular-nums">{value}</span>}
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </>
        }
      >
        {children}
      </RowContent>
    </Link>
  )
}

type RowButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: RowIcon; tone?: Tone; trailing?: ReactNode; detail?: ReactNode }

export function RowButton({ icon, tone, trailing, detail, className = '', children, ...props }: RowButtonProps) {
  return (
    <button type="button" className={`${rowClass} hover:bg-fill/60 active:bg-fill ${className}`} {...props}>
      <RowContent icon={icon} tone={tone} detail={detail} trailing={trailing}>
        {children}
      </RowContent>
    </button>
  )
}

export function Empty({ emoji, title, tone = 'brand', children }: { emoji: TileIcon; title: string; tone?: Tone; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <IconTile icon={emoji} tone={tone} size="lg" className="mb-3" />
      <p className="text-lg font-bold">{title}</p>
      {children && <div className="mt-1 max-w-sm text-base text-muted">{children}</div>}
    </div>
  )
}

/** barra di avanzamento: verde finché va bene, poi ambra e rossa */
export function Meter({ ratio, label }: { ratio: number; label: string }) {
  const tone = ratio >= 1 ? 'bg-bad' : ratio >= 0.85 ? 'bg-warn' : 'bg-brand'
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} className="h-2.5 overflow-hidden rounded-full bg-brand-soft">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(2, ratio * 100))}%` }} />
    </div>
  )
}

/** riquadro con valore grande, etichetta piccola grigia */
export function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className="truncate text-lg font-bold tabular-nums">{value}</p>
      {detail && <p className="truncate text-sm text-muted">{detail}</p>}
    </div>
  )
}

/**
 * una sezione della pagina: il titolo sta fuori, sullo sfondo, il contenuto in un riquadro piatto.
 * flush: niente margine interno, per gli elenchi che arrivano fino al bordo.
 * break-inside-avoid: su schermi larghi le sezioni si dispongono in colonne
 */
export function Widget({ title, action, flush = false, children, className = '' }: { title: ReactNode; action?: ReactNode; flush?: boolean; children: ReactNode; className?: string }) {
  return (
    <section className={`mb-6 break-inside-avoid ${className}`}>
      <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
        <h2 className="min-w-0 text-lg leading-tight font-bold">{title}</h2>
        {action}
      </div>
      <div className={`rounded-2xl bg-card ${flush ? 'overflow-hidden' : 'p-4'}`}>{children}</div>
    </section>
  )
}

/** una riga che si apre: i dettagli stanno lì, senza riempire la pagina */
export function Disclosure({
  summary,
  detail,
  icon,
  defaultOpen = false,
  children,
}: {
  summary: ReactNode
  detail?: ReactNode
  icon?: TileIcon
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`${rowClass} hover:bg-fill/60 active:bg-fill`}>
        {icon && <IconTile icon={icon} tone="plain" size="row" />}
        <span className="min-w-0 flex-1">
          <span className="block break-words">{summary}</span>
          {detail && <span className="block text-sm text-muted">{detail}</span>}
        </span>
        <ChevronDown className={`size-5 shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  )
}

/** l'unico «Salva» di un modulo: in alto a destra, sempre raggiungibile anche con la tastiera aperta */
export function SaveButton({ form, onClick, busy, children = 'Salva' }: { form?: string; onClick?: () => void; busy?: boolean; children?: ReactNode }) {
  return (
    <button
      type={form ? 'submit' : 'button'}
      form={form}
      onClick={onClick}
      disabled={busy}
      className="glass-tint grid min-h-11 place-items-center rounded-full px-5 text-base font-semibold transition-transform duration-300 ease-spring active:scale-95 disabled:opacity-50"
    >
      {children}
    </button>
  )
}

/** il mese da guardare, con le frecce per andare avanti e indietro (mai oltre il mese in corso) */
export function MonthSwitch({ label, canGoForward, onBack, onForward, light = false }: { label: string; canGoForward: boolean; onBack: () => void; onForward: () => void; light?: boolean }) {
  const button = `grid size-11 place-items-center rounded-full transition-transform duration-300 ease-spring active:scale-90 disabled:opacity-25 ${light ? 'text-white hover:bg-white/10 active:bg-white/15' : 'bg-ink/[.06] hover:bg-ink/10'}`
  return (
    <div className="flex items-center justify-between">
      <button type="button" onClick={onBack} aria-label="Mese precedente" className={button}>
        <ChevronLeft className="size-6" aria-hidden="true" />
      </button>
      <p className="text-lg font-bold capitalize" aria-live="polite">
        {label}
      </p>
      <button type="button" onClick={onForward} disabled={!canGoForward} aria-label="Mese successivo" className={button}>
        <ChevronRight className="size-6" aria-hidden="true" />
      </button>
    </div>
  )
}

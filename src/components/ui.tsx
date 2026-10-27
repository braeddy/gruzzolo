import {
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Link, type LinkProps } from 'react-router'
import { ChevronRight, Info, LoaderCircle, type LucideIcon } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'brand' | 'danger'
type Size = 'md' | 'sm'
type Look = { variant?: Variant; size?: Size }

// Pulsanti neri come quelli di Instagram/Threads; il verde è riservato ai dettagli
const variants: Record<Variant, string> = {
  primary: 'bg-ink text-white active:bg-black',
  secondary: 'bg-fill text-ink active:bg-fill-strong',
  brand: 'bg-brand text-white active:bg-brand-strong',
  danger: 'bg-red-50 text-bad-ink active:bg-red-100',
}

const sizes: Record<Size, string> = {
  md: 'h-12 rounded-xl px-6 text-base',
  sm: 'h-9 rounded-[10px] px-4 text-sm',
}

export function buttonClass({ variant = 'primary', size = 'md' }: Look, className = '') {
  return `inline-flex items-center justify-center gap-2 font-semibold transition-transform active:scale-[.98] disabled:pointer-events-none disabled:opacity-50 ${sizes[size]} ${variants[variant]} ${className}`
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
  'h-12 w-full rounded-xl border border-line bg-field px-4 text-base outline-none transition focus:border-ink/40 focus:bg-white'

function Field({ id, label, hint, className, children }: { id: string; label: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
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
        className="w-full rounded-xl border border-line bg-field px-4 py-3 text-base outline-none transition focus:border-ink/40 focus:bg-white"
      />
    </Field>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-fill-strong transition peer-checked:bg-brand after:absolute after:top-[2px] after:left-[2px] after:size-[27px] after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-ink"
      />
    </label>
  )
}

/** scelta tra poche opzioni, come le schede di Instagram */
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
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-fill p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-9 flex-1 rounded-[10px] text-sm font-semibold transition ${value === o.value ? 'bg-white shadow-sm' : 'text-muted'}`}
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
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition ${active ? 'border-ink bg-ink text-white' : 'border-line bg-white active:bg-fill'}`}
    >
      {children}
    </button>
  )
}

// ---------- blocchi ----------

export function Notice({ children, className = '', tone = 'brand' }: { children: ReactNode; className?: string; tone?: 'brand' | 'warn' }) {
  return (
    <div className={`flex gap-3 rounded-xl p-3 text-sm ${tone === 'warn' ? 'bg-amber-50' : 'bg-brand-soft'} ${className}`}>
      <Info className={`mt-0.5 size-4 shrink-0 ${tone === 'warn' ? 'text-warn-ink' : 'text-brand'}`} aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-bad-ink">
      {children}
    </p>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white ${className}`}>{children}</div>
}

/** titolo di una sezione della pagina, con link facoltativo a destra ("Vedi tutti") */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex items-baseline justify-between">
      <h2 className="text-[17px] font-bold">{children}</h2>
      {action}
    </div>
  )
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-sm font-semibold text-brand">
      {children}
    </Link>
  )
}

// Gruppo di righe a tutta larghezza, come nelle impostazioni di Instagram
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="-mx-4 border-b border-line py-2 last:border-b-0">
      {title && <h2 className="px-4 pt-2 pb-1 text-[13px] font-semibold text-muted">{title}</h2>}
      {children}
    </section>
  )
}

const rowClass = 'flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-[15px]'

type RowIcon = LucideIcon | string

function RowContent({ icon: Icon, children, detail, trailing }: { icon?: RowIcon; children: ReactNode; detail?: ReactNode; trailing?: ReactNode }) {
  return (
    <>
      {typeof Icon === 'string' ? (
        <span className="grid size-6 shrink-0 place-items-center text-xl" aria-hidden="true">
          {Icon}
        </span>
      ) : (
        Icon && <Icon className="size-6 shrink-0" strokeWidth={1.6} aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{children}</span>
        {detail && <span className="block truncate text-[13px] text-muted">{detail}</span>}
      </span>
      {trailing}
    </>
  )
}

export function Row({ icon, children, detail, trailing }: { icon?: RowIcon; children: ReactNode; detail?: ReactNode; trailing?: ReactNode }) {
  return (
    <div className={rowClass}>
      <RowContent icon={icon} detail={detail} trailing={trailing}>
        {children}
      </RowContent>
    </div>
  )
}

export function RowLink({ to, icon, children, detail, value }: { to: string; icon?: RowIcon; children: ReactNode; detail?: ReactNode; value?: ReactNode }) {
  return (
    <Link to={to} className={`${rowClass} active:bg-black/[.04]`}>
      <RowContent
        icon={icon}
        detail={detail}
        trailing={
          <>
            {value !== undefined && <span className="shrink-0 text-[15px] text-muted">{value}</span>}
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </>
        }
      >
        {children}
      </RowContent>
    </Link>
  )
}

type RowButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: RowIcon; trailing?: ReactNode; detail?: ReactNode }

export function RowButton({ icon, trailing, detail, className = '', children, ...props }: RowButtonProps) {
  return (
    <button type="button" className={`${rowClass} active:bg-black/[.04] ${className}`} {...props}>
      <RowContent icon={icon} detail={detail} trailing={trailing}>
        {children}
      </RowContent>
    </button>
  )
}

export function Empty({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 grid size-20 place-items-center rounded-full border-2 border-ink text-4xl" aria-hidden="true">
        {emoji}
      </div>
      <p className="text-lg font-bold">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  )
}

/** barra di avanzamento: verde finché va bene, poi ambra e rossa */
export function Meter({ ratio, label }: { ratio: number; label: string }) {
  const tone = ratio >= 1 ? 'bg-bad' : ratio >= 0.85 ? 'bg-warn' : 'bg-brand'
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} className="h-2 overflow-hidden rounded-full bg-brand-soft">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(2, ratio * 100))}%` }} />
    </div>
  )
}

/** riquadro con valore grande, etichetta piccola grigia */
export function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className="truncate text-lg font-bold">{value}</p>
      {detail && <p className="truncate text-[13px] text-muted">{detail}</p>}
    </div>
  )
}

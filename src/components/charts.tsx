import { useId, useRef, useState, type PointerEvent } from 'react'
import { eur, eurShort } from '../lib/money'

// Grafici fatti a mano in SVG, leggeri. Regole: tratti sottili, griglia appena visibile,
// testi sempre in grigio/nero (mai del colore della serie), valori al tocco.

/** colori categorici in ordine fisso (validati per daltonismo): mai ciclati */
export const series = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'] as const
export const otherColor = '#898781'
// griglia, assi ed etichette seguono il tema chiaro/scuro (variabili in index.css)
const grid = 'var(--color-grid)'
const axis = 'var(--color-axis)'
const label = 'var(--color-label)'
const zeroLine = 'var(--color-axis)'

function niceMax(v: number) {
  if (v <= 0) return 1
  const exp = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / exp
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nice * exp
}

// ---------- linea (patrimonio, valore di un investimento) ----------

export interface LinePoint {
  label: string
  value: number
}

export function LineChart({
  points,
  color = '#0a7d4f',
  height = 180,
  label,
  format = (v: number) => eur(v),
  tickFormat = eurShort,
  fit = false,
}: {
  points: LinePoint[]
  color?: string
  height?: number
  label: string
  /** come scrivere un valore (di base: centesimi → euro) */
  format?: (v: number) => string
  tickFormat?: (v: number) => string
  /** asse adattato a minimo e massimo invece che partire da zero (prezzi di borsa) */
  fit?: boolean
}) {
  const gradientId = `area-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const ref = useRef<SVGSVGElement>(null)
  const [active, setActive] = useState<number | null>(null)
  const width = 340
  const pad = { l: 40, r: 12, t: 12, b: 22 }
  if (points.length < 2) return null
  const values = points.map((p) => p.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || Math.abs(max) * 0.02 || 1
  const lo = fit ? min - span * 0.08 : Math.min(0, min)
  const hi = fit ? max + span * 0.08 : niceMax(max - lo) + lo
  const x = (i: number) => pad.l + (i / (points.length - 1)) * (width - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (height - pad.t - pad.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('')
  const base = fit ? lo : Math.max(lo, 0)
  const area = `${path}L${x(points.length - 1)},${y(base)}L${x(0)},${y(base)}Z`
  const ticks = [lo, lo + (hi - lo) / 2, hi]
  const labelEvery = Math.ceil(points.length / 6)
  const last = points.length - 1
  const shown = active ?? last

  function onPointer(e: PointerEvent<SVGSVGElement>) {
    const box = ref.current!.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * width
    const i = Math.round(((px - pad.l) / (width - pad.l - pad.r)) * (points.length - 1))
    setActive(Math.max(0, Math.min(last, i)))
  }

  return (
    <figure className="select-none">
      <figcaption className="sr-only">{label}</figcaption>
      <p className="mb-1 text-sm text-muted">
        {points[shown].label}: <span className="font-semibold text-ink">{format(points[shown].value)}</span>
      </p>
      <svg
        ref={ref}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full touch-none"
        role="img"
        aria-label={`${label}: da ${format(points[0].value)} a ${format(points[last].value)}`}
        onPointerDown={onPointer}
        onPointerMove={(e) => e.buttons && onPointer(e)}
        onPointerLeave={() => setActive(null)}
        onPointerUp={() => setActive(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={0.14} />
            <stop offset="1" stopColor={color} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke={grid} strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill={axis}>
              {tickFormat(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % labelEvery === 0 || i === last ? (
            <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'} fontSize={10} fill={axis}>
              {p.label}
            </text>
          ) : null,
        )}
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {active !== null && <line x1={x(active)} x2={x(active)} y1={pad.t} y2={height - pad.b} stroke={axis} strokeWidth={1} />}
        <circle cx={x(shown)} cy={y(points[shown].value)} r={4.5} fill={color} stroke="#fff" strokeWidth={2} />
      </svg>
    </figure>
  )
}

// ---------- colonne: entrate e uscite per mese ----------

export interface MonthPair {
  label: string
  income: number
  expense: number
}

export function MonthBars({ months }: { months: MonthPair[] }) {
  const [active, setActive] = useState(months.length - 1)
  const width = 340
  const height = 170
  const pad = { l: 36, r: 4, t: 8, b: 22 }
  const hi = niceMax(Math.max(1, ...months.flatMap((m) => [m.income, m.expense])))
  const band = (width - pad.l - pad.r) / months.length
  const bar = Math.min(14, band / 3)
  const y = (v: number) => pad.t + (1 - v / hi) * (height - pad.t - pad.b)
  const base = y(0)
  const m = months[active]
  const colors = { income: series[0], expense: series[1] }

  const colPath = (cx: number, v: number) => {
    const top = y(v)
    const h = base - top
    if (h <= 0) return ''
    const r = Math.min(4, h, bar / 2)
    const x0 = cx - bar / 2
    return `M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + bar - r}Q${x0 + bar},${top} ${x0 + bar},${top + r}V${base}Z`
  }

  return (
    <figure className="select-none">
      <figcaption className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold">{m.label}</span>
        <span className="flex items-center gap-1.5 text-muted">
          <span className="size-2.5 rounded-sm" style={{ background: colors.income }} aria-hidden="true" />
          Entrate <span className="font-semibold text-ink">{eur(m.income, { round: true })}</span>
        </span>
        <span className="flex items-center gap-1.5 text-muted">
          <span className="size-2.5 rounded-sm" style={{ background: colors.expense }} aria-hidden="true" />
          Uscite <span className="font-semibold text-ink">{eur(m.expense, { round: true })}</span>
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Entrate e uscite degli ultimi mesi">
        {[0, hi / 2, hi].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? zeroLine : grid} strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill={axis}>
              {eurShort(t)}
            </text>
          </g>
        ))}
        {months.map((mm, i) => {
          const cx = pad.l + band * i + band / 2
          return (
            <g key={mm.label} onClick={() => setActive(i)} className="cursor-pointer">
              <rect x={cx - band / 2} y={pad.t} width={band} height={height - pad.t} fill={i === active ? 'rgba(0,0,0,0.04)' : 'transparent'} rx={6} />
              <path d={colPath(cx - bar / 2 - 1, mm.income)} fill={colors.income} />
              <path d={colPath(cx + bar / 2 + 1, mm.expense)} fill={colors.expense} />
              <text x={cx} y={height - 6} textAnchor="middle" fontSize={10} fill={i === active ? label : axis} fontWeight={i === active ? 700 : 400}>
                {mm.label}
              </text>
            </g>
          )
        })}
      </svg>
    </figure>
  )
}

// ---------- barre orizzontali: spese per categoria ----------

export interface BarItem {
  key: string
  emoji: string
  label: string
  value: number
}

export function CategoryBars({ items, total, onSelect }: { items: BarItem[]; total: number; onSelect?: (key: string) => void }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.key}>
          <button type="button" onClick={() => onSelect?.(it.key)} className="w-full text-left">
            <span className="mb-1 flex items-center gap-2 text-base">
              <span aria-hidden="true">{it.emoji}</span>
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              <span className="text-sm text-muted">{total > 0 ? `${Math.round((it.value / total) * 100)}%` : ''}</span>
              <span className="w-24 text-right font-semibold tabular-nums">{eur(it.value, { round: true })}</span>
            </span>
            <span className="block h-2 rounded-full bg-fill">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (it.value / max) * 100)}%` }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

// ---------- barra 100%: come sono divisi gli investimenti ----------

export interface Slice {
  key: string
  label: string
  value: number
  color: string
}

export function AllocationBar({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  if (total <= 0) return null
  return (
    <figure>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={slices.map((s) => `${s.label} ${Math.round((s.value / total) * 100)}%`).join(", ")}>
        {slices.map((s) => (
          <span key={s.key} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} className="first:rounded-l-full last:rounded-r-full" />
        ))}
      </div>
      <figcaption className="mt-3 grid gap-x-6 gap-y-1.5 text-base sm:grid-cols-2">
        {slices.map((s) => (
          <span key={s.key} className="flex min-w-0 items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
            <span className="truncate">{s.label}</span>
            <span className="ml-auto font-semibold tabular-nums">{Math.round((s.value / total) * 100)}%</span>
          </span>
        ))}
      </figcaption>
    </figure>
  )
}

// ---------- colonne: forma di una barra con gli angoli arrotondati solo dove serve ----------

function barPath(x: number, top: number, w: number, bottom: number, roundTop: boolean, roundBottom: boolean) {
  const h = bottom - top
  if (h <= 0.5) return ''
  const r = Math.min(4, h / 2, w / 2)
  const rt = roundTop ? r : 0
  const rb = roundBottom ? r : 0
  return [
    `M${x},${bottom - rb}`,
    `V${top + rt}`,
    rt ? `Q${x},${top} ${x + rt},${top}` : '',
    `H${x + w - rt}`,
    rt ? `Q${x + w},${top} ${x + w},${top + rt}` : '',
    `V${bottom - rb}`,
    rb ? `Q${x + w},${bottom} ${x + w - rb},${bottom}` : '',
    `H${x + rb}`,
    rb ? `Q${x},${bottom} ${x},${bottom - rb}` : '',
    'Z',
  ].join('')
}

/** linea tratteggiata di un obiettivo, con la sua etichetta a destra */
function TargetLine({ y, x1, x2, label }: { y: number; x1: number; x2: number; label: string }) {
  return (
    <g>
      <line x1={x1} x2={x2} y1={y} y2={y} stroke={label} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="4 3" />
      <text x={x2 + 4} y={y + 3.5} fontSize={10} fill={label} fontWeight={600}>
        {label}
      </text>
    </g>
  )
}

// ---------- colonne impilate in percentuale (50/30/20 mese per mese) ----------

export interface StackSeries {
  key: string
  label: string
  color: string
}

export interface StackColumn {
  label: string
  /** percentuali, una per serie, nello stesso ordine */
  values: number[]
}

export function StackedColumns({
  columns,
  series: stack,
  targets = [],
  label,
}: {
  columns: StackColumn[]
  series: StackSeries[]
  targets?: { value: number; label: string }[]
  label: string
}) {
  const [active, setActive] = useState(columns.length - 1)
  if (!columns.length) return null
  const width = 340
  const height = 190
  const pad = { l: 34, r: 34, t: 10, b: 22 }
  const tops = columns.map((c) => c.values.reduce((s, v) => s + Math.max(0, v), 0))
  const hi = Math.max(100, Math.ceil(Math.max(...tops) / 25) * 25)
  const band = (width - pad.l - pad.r) / columns.length
  const bar = Math.min(26, band * 0.6)
  const y = (v: number) => pad.t + (1 - v / hi) * (height - pad.t - pad.b)
  const col = columns[Math.min(active, columns.length - 1)]
  const ticks = [0, 50, 100, ...(hi > 100 ? [hi] : [])]

  return (
    <figure className="select-none">
      <figcaption className="mb-2 text-base">
        <span className="font-semibold capitalize">{col.label}</span>
        <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {stack.map((s, i) => (
            <span key={s.key} className="flex items-center gap-1.5 text-muted">
              <span className="size-3 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
              {s.label} <strong className="text-ink tabular-nums">{Math.round(col.values[i] ?? 0)}%</strong>
            </span>
          ))}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label={`${label}. ${columns.map((c) => `${c.label}: ${stack.map((s, i) => `${s.label} ${Math.round(c.values[i] ?? 0)}%`).join(', ')}`).join('; ')}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? zeroLine : grid} strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill={axis}>
              {t}%
            </text>
          </g>
        ))}
        {columns.map((c, i) => {
          const cx = pad.l + band * i + band / 2
          const shown = c.values.map((v) => Math.max(0, v))
          const lastNonZero = shown.reduce((last, v, j) => (v > 0 ? j : last), -1)
          let acc = 0
          return (
            <g key={c.label} onClick={() => setActive(i)} className="cursor-pointer">
              <rect x={cx - band / 2} y={pad.t} width={band} height={height - pad.t} fill={i === active ? 'rgba(0,0,0,0.04)' : 'transparent'} rx={6} />
              {shown.map((v, j) => {
                if (v <= 0) return null
                const bottom = y(acc)
                acc += v
                // 2px di spazio tra un pezzo e l'altro, angoli tondi solo in cima
                const top = y(acc) + (j < lastNonZero ? 2 : 0)
                return <path key={j} d={barPath(cx - bar / 2, top, bar, bottom, j === lastNonZero, false)} fill={stack[j].color} />
              })}
              <text x={cx} y={height - 6} textAnchor="middle" fontSize={10} fill={i === active ? label : axis} fontWeight={i === active ? 700 : 400}>
                {c.label}
              </text>
            </g>
          )
        })}
        {targets.map((t) => (
          <TargetLine key={t.label} y={y(t.value)} x1={pad.l} x2={width - pad.r} label={t.label} />
        ))}
      </svg>
    </figure>
  )
}

// ---------- colonne con la linea dell'obiettivo (risparmio, buste) ----------

export interface TargetColumn {
  label: string
  value: number
  /** testo in più per il mese toccato */
  detail?: string
}

export function TargetColumns({
  columns,
  target,
  targetLabel,
  label,
  format,
  axisFormat = format,
  color = '#0a7d4f',
}: {
  columns: TargetColumn[]
  target?: number
  targetLabel?: string
  label: string
  format: (v: number) => string
  axisFormat?: (v: number) => string
  color?: string
}) {
  const [active, setActive] = useState(columns.length - 1)
  if (!columns.length) return null
  const width = 340
  const height = 180
  const pad = { l: 40, r: 44, t: 10, b: 22 }
  const values = columns.map((c) => c.value)
  const hi = niceMax(Math.max(0, ...values, target ?? 0))
  const minV = Math.min(0, ...values)
  const lo = minV < 0 ? -niceMax(-minV) : 0
  const y = (v: number) => pad.t + ((hi - v) / (hi - lo || 1)) * (height - pad.t - pad.b)
  const band = (width - pad.l - pad.r) / columns.length
  const bar = Math.min(26, band * 0.6)
  const col = columns[Math.min(active, columns.length - 1)]
  const ticks = [...new Set([lo, 0, hi])]
  const negative = '#d03b3b'

  return (
    <figure className="select-none">
      <figcaption className="mb-2 text-base">
        <span className="font-semibold capitalize">{col.label}</span>{' '}
        <strong className={`tabular-nums ${col.value < 0 ? 'text-bad-ink' : 'text-ink'}`}>{format(col.value)}</strong>
        {col.detail && <span className="block text-sm text-muted">{col.detail}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`${label}. ${columns.map((c) => `${c.label}: ${format(c.value)}`).join('; ')}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? zeroLine : grid} strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill={axis}>
              {axisFormat(t)}
            </text>
          </g>
        ))}
        {columns.map((c, i) => {
          const cx = pad.l + band * i + band / 2
          const up = c.value >= 0
          return (
            <g key={c.label} onClick={() => setActive(i)} className="cursor-pointer">
              <rect x={cx - band / 2} y={pad.t} width={band} height={height - pad.t} fill={i === active ? 'rgba(0,0,0,0.04)' : 'transparent'} rx={6} />
              <path
                d={up ? barPath(cx - bar / 2, y(c.value), bar, y(0), true, false) : barPath(cx - bar / 2, y(0), bar, y(c.value), false, true)}
                fill={up ? color : negative}
              />
              <text x={cx} y={height - 6} textAnchor="middle" fontSize={10} fill={i === active ? label : axis} fontWeight={i === active ? 700 : 400}>
                {c.label}
              </text>
            </g>
          )
        })}
        {target !== undefined && target > 0 && <TargetLine y={y(target)} x1={pad.l} x2={width - pad.r} label={targetLabel ?? axisFormat(target)} />}
      </svg>
    </figure>
  )
}

// ---------- buste: quanto è stato speso di ogni budget, e dove dovresti essere oggi ----------

export interface EnvelopeItem {
  key: string
  emoji: string
  label: string
  budget: number
  spent: number
  /** parte fissa (affitto, abbonamenti): si paga tutta in una volta, non è "spendere in fretta" */
  fixed?: number
}

export function EnvelopeBars({ items, dayRatio }: { items: EnvelopeItem[]; dayRatio: number }) {
  return (
    <figure>
      <ul className="space-y-4">
        {items.map((it) => {
          const ratio = it.budget > 0 ? it.spent / it.budget : 0
          const over = it.spent > it.budget
          const fixed = Math.min(it.fixed ?? 0, it.budget)
          const variableBudget = it.budget - fixed
          // busta fatta (quasi) solo di spese fisse: non ha senso il ritmo di spesa
          const onlyFixed = fixed > 0 && variableBudget < it.budget * 0.1
          // il ritmo si misura sulla parte variabile, dopo aver tolto le spese fisse già pagate
          const variableSpent = Math.max(0, it.spent - fixed)
          const fast = !over && !onlyFixed && variableBudget > 0 && variableSpent / variableBudget > dayRatio + 0.1
          // colori di stato sempre insieme alla parola
          const look = over
            ? { color: 'var(--color-bad)', text: 'busta finita', ink: 'text-bad-ink' }
            : fast
              ? { color: 'var(--color-warn)', text: 'stai spendendo in fretta', ink: 'text-warn-ink' }
              : onlyFixed
                ? { color: '#898781', text: 'spesa fissa', ink: 'text-muted' }
                : { color: 'var(--color-brand)', text: 'in linea', ink: 'text-good-ink' }
          return (
            <li key={it.key}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2 text-base">
                <span className="min-w-0 truncate font-semibold">
                  <span aria-hidden="true">{it.emoji}</span> {it.label}
                </span>
                <span className="shrink-0 tabular-nums">
                  {over ? (
                    <strong className="text-bad-ink">⚠ oltre di {eur(it.spent - it.budget, { round: true })}</strong>
                  ) : (
                    <>
                      restano <strong>{eur(it.budget - it.spent, { round: true })}</strong>
                    </>
                  )}
                </span>
              </div>
              <div
                className="relative h-4 rounded-full bg-fill"
                role="meter"
                aria-label={`${it.label}: speso ${eur(it.spent, { round: true })} su ${eur(it.budget, { round: true })}, ${look.text}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(ratio * 100)}
              >
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(2, ratio * 100))}%`, background: look.color }} />
                {!onlyFixed && (
                  <span
                    className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-ink/70"
                    // con una parte fissa, oggi dovresti essere a: fisso + parte variabile in proporzione ai giorni
                    style={{ left: `${Math.min(100, ((fixed + variableBudget * dayRatio) / (it.budget || 1)) * 100)}%` }}
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-1 text-sm text-muted">
                {eur(it.spent, { round: true })} di {eur(it.budget, { round: true })} · <span className={`font-semibold ${look.ink}`}>{look.text}</span>
              </p>
            </li>
          )
        })}
      </ul>
      <figcaption className="mt-4 flex items-center gap-2 text-sm text-muted">
        <span className="h-4 w-0.5 shrink-0 rounded-full bg-ink/70" aria-hidden="true" />
        La lineetta è dove dovresti essere oggi, spendendo in modo regolare.
      </figcaption>
    </figure>
  )
}

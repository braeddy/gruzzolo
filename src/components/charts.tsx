import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fullDate, monthShort, shortDate } from '../lib/dates'
import { eur, eurShort } from '../lib/money'

// Grafici fatti a mano in SVG, leggeri. Regole: tratti sottili, griglia appena visibile,
// testi sempre in grigio/nero (mai del colore della serie), valori al tocco.

/** colori categorici in ordine fisso (validati per daltonismo): mai ciclati */
export const series = ['var(--color-s1)', 'var(--color-s2)', 'var(--color-s3)'] as const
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
  // azzurro = entrate, arancione = uscite: gli stessi colori in tutta l'app (controllati per il daltonismo)
  const colors = { income: 'var(--color-in)', expense: 'var(--color-out)' }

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
              <rect x={cx - band / 2} y={pad.t} width={band} height={height - pad.t} fill={i === active ? 'var(--color-fill)' : 'transparent'} rx={6} />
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

/**
 * Le spese di un mese, dalla più grossa. La percentuale è sulle ENTRATE: dice quanto del guadagno si porta via ogni voce
 * (con base = 0, entrate non note, sul totale delle uscite). Le barre si misurano sulla voce più grossa.
 */
/** ogni voce con la sua parte su tutto quello che hai speso: le percentuali, sommate, fanno 100 */
export function CategoryBars({ items, total, onSelect }: { items: BarItem[]; total: number; onSelect?: (key: string) => void }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <ul className="space-y-2.5">
      {items.map((it) => (
        <li key={it.key}>
          <button type="button" onClick={() => onSelect?.(it.key)} className="block min-h-11 w-full text-left">
            <span className="mb-1 flex items-center gap-2 text-base">
              <span aria-hidden="true">{it.emoji}</span>
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              <span className="font-semibold tabular-nums">{eur(it.value, { round: true })}</span>
              <span className="w-10 text-right text-sm text-muted tabular-nums">{Math.round((it.value / Math.max(1, total)) * 100)}%</span>
            </span>
            <span className="block h-1.5 rounded-full bg-fill">
              <span className="block h-full rounded-full bg-out" style={{ width: `${Math.max(2, (it.value / max) * 100)}%` }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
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
function TargetLine({ y, x1, x2, text }: { y: number; x1: number; x2: number; text: string }) {
  return (
    <g>
      <line x1={x1} x2={x2} y1={y} y2={y} stroke={label} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="4 3" />
      <text x={x2 + 4} y={y + 3.5} fontSize={10} fill={label} fontWeight={600}>
        {text}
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
              <rect x={cx - band / 2} y={pad.t} width={band} height={height - pad.t} fill={i === active ? 'var(--color-fill)' : 'transparent'} rx={6} />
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
          <TargetLine key={t.label} y={y(t.value)} x1={pad.l} x2={width - pad.r} text={t.label} />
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
  color = 'var(--color-saved)',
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
  const negative = 'var(--color-out)'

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
              <rect x={cx - band / 2} y={pad.t} width={band} height={height - pad.t} fill={i === active ? 'var(--color-fill)' : 'transparent'} rx={6} />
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
        {target !== undefined && target > 0 && <TargetLine y={y(target)} x1={pad.l} x2={width - pad.r} text={targetLabel ?? axisFormat(target)} />}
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
                ? { color: 'var(--color-axis)', text: 'spesa fissa', ink: 'text-muted' }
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

// ---------- resoconti: rispetto al solito ----------

export interface CompareItem {
  key: string
  label: string
  emoji: string
  value: number
  /** quanto di solito (0 = nessun confronto) */
  usual: number
  /** davvero diversa dal solito: si colora, le altre restano grigie */
  highlight: boolean
}

/** quanto hai speso per voce, con la tacca su quanto spendi di solito: in colore solo le voci davvero cambiate */
export function CompareBars({ items }: { items: CompareItem[] }) {
  const max = Math.max(1, ...items.map((i) => Math.max(i.value, i.usual)))
  return (
    <ul className="space-y-3">
      {items.map((it) => {
        const diff = it.value - it.usual
        return (
          <li key={it.key}>
            <span className="mb-1 flex items-center gap-2 text-base">
              <span aria-hidden="true">{it.emoji}</span>
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              <span className="font-semibold tabular-nums">{eur(it.value, { round: true })}</span>
            </span>
            <span className="relative block h-2.5 rounded-full bg-fill">
              <span className={`block h-full rounded-full ${it.highlight ? 'bg-out' : 'bg-muted/40'}`} style={{ width: `${Math.max(2, (it.value / max) * 100)}%` }} />
              {it.usual > 0 && <span aria-hidden="true" className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-ink" style={{ left: `${(it.usual / max) * 100}%` }} />}
            </span>
            {it.usual > 0 && (
              <span className={`mt-0.5 block text-sm ${it.highlight ? 'font-semibold text-out-ink' : 'text-muted'}`}>
                {it.highlight ? `${diff > 0 ? '+' : '−'}${eur(Math.abs(diff), { round: true })} rispetto al solito (${eur(it.usual, { round: true })})` : `di solito ${eur(it.usual, { round: true })}`}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// ---------- resoconti: come sono andate le spese nel mese ----------

/** le spese di tutti i giorni che si accumulano nel mese, contro la linea del budget (se c'è) */
export function PaceLine({ daily, days, budget }: { daily: number[]; days: number; budget: number | null }) {
  const W = 320
  const H = 150
  const pad = { l: 6, r: 6, t: 12, b: 22 }
  const last = daily.at(-1) ?? 0
  const max = niceMax(Math.max(last, budget ?? 0) * 1.05)
  const x = (day: number) => pad.l + ((W - pad.l - pad.r) * day) / days
  const y = (v: number) => H - pad.b - ((H - pad.t - pad.b) * v) / max
  const points = [`${x(0)},${y(0)}`, ...daily.map((v, i) => `${x(i + 1)},${y(v)}`)].join(' ')
  const over = budget !== null && last > budget * (daily.length / days)
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Spese di tutti i giorni accumulate: ${eur(last, { round: true })}${budget !== null ? ` su ${eur(budget, { round: true })} di budget` : ''}`}>
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} stroke={axis} strokeWidth={1} />
        {budget !== null && <line x1={x(0)} y1={y(0)} x2={x(days)} y2={y(budget)} stroke={axis} strokeWidth={1.5} strokeDasharray="5 4" />}
        <polyline points={points} fill="none" stroke="var(--color-out)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(daily.length)} cy={y(last)} r={4} fill="var(--color-out)" stroke="var(--color-card)" strokeWidth={2} />
        {[1, Math.ceil(days / 2), days].map((dd) => (
          <text key={dd} x={x(dd)} y={H - 6} fontSize={11} textAnchor={dd === 1 ? 'start' : dd === days ? 'end' : 'middle'} fill={label}>
            {dd}
          </text>
        ))}
      </svg>
      <figcaption className="mt-1 text-sm text-muted">
        {budget !== null ? (
          <>
            Linea tratteggiata: dove dovresti essere per restare nel budget ({eur(budget, { round: true })} per le spese di tutti i giorni).{' '}
            {over ? 'Sei andato più veloce del budget.' : 'Sei rimasto sotto.'}
          </>
        ) : (
          'Senza budget non c’è una linea con cui confrontarsi.'
        )}
      </figcaption>
    </figure>
  )
}

// ---------- resoconti: necessità, desideri, risparmio ----------

/** una barra sola divisa in necessità, desideri e risparmio, sulle entrate, con i riferimenti 50% e 80% */
export function SplitBar({ income, needs, wants, saved }: { income: number; needs: number; wants: number; saved: number }) {
  const base = Math.max(1, income, needs + wants + saved)
  const parts = [
    { key: 'Necessità', value: needs, className: 'bg-out', ref: '50%' },
    { key: 'Desideri', value: wants, className: 'bg-out/55', ref: '30%' },
    { key: 'Risparmio', value: saved, className: 'bg-saved', ref: '20%' },
  ]
  const pc = (v: number) => Math.round((v / base) * 100)
  return (
    <div>
      <div className="relative">
        <div className="flex h-7 gap-0.5 overflow-hidden rounded-lg bg-fill">
          {parts.map((p) => p.value > 0 && <span key={p.key} className={p.className} style={{ width: `${(p.value / base) * 100}%` }} />)}
        </div>
        {[50, 80].map((v) => (
          <span key={v} aria-hidden="true" className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-ink" style={{ left: `${v}%` }} />
        ))}
      </div>
      <ul className="mt-2 grid grid-cols-3 gap-2 text-sm">
        {parts.map((p) => (
          <li key={p.key}>
            <span className="flex items-center gap-1.5 font-semibold">
              <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-sm ${p.className}`} />
              {p.key}
            </span>
            <span className="block tabular-nums">
              {pc(p.value)}% <span className="text-muted">· consigliato {p.key === 'Necessità' ? 'max' : p.key === 'Desideri' ? 'max' : 'almeno'} {p.ref}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------- investimenti: valore e soldi versati ----------

/**
 * due linee sullo stesso asse: quanto valgono (piena, verde) e quanto hai versato (tratteggiata, grigia).
 * Toccando o con le frecce si legge ogni giorno: la riga sopra fa anche da legenda.
 */
export function ValueLines({ points }: { points: { day: string; value: number; cost: number }[] }) {
  const [at, setAt] = useState<number | null>(null)
  const W = 320
  const H = 170
  const all = points.flatMap((p) => [p.value, p.cost])
  const low = Math.min(...all)
  const high = Math.max(...all)
  // non parte per forza da zero: si guarda come cambia. Se è piatto resta un po' d'aria sopra e sotto
  const air = Math.max((high - low) * 0.12, high * 0.02, 100)
  const min = Math.max(0, low - air)
  const max = high + air
  const lines = [0.1, 0.5, 0.9].map((f) => min + (max - min) * f)
  // le cifre stanno in una colonna a sinistra: sopra la linea si leggevano male
  const gutter = Math.max(...lines.map((v) => eur(v, { round: true }).length)) * 5.6 + 6
  const pad = { l: gutter, r: 8, t: 14, b: 22 }
  const last = points.length - 1
  const shown = Math.min(at ?? last, last)
  const x = (i: number) => pad.l + ((W - pad.l - pad.r) * i) / last
  const y = (v: number) => H - pad.b - ((H - pad.t - pad.b) * (v - min)) / (max - min)
  const line = (key: 'value' | 'cost') => points.map((p, i) => `${x(i)},${y(p[key])}`).join(' ')
  const p = points[shown]
  const sameYear = points[0].day.slice(0, 4) === points[last].day.slice(0, 4)
  const dayText = (day: string) => (sameYear ? shortDate(day) : `${monthShort(day.slice(0, 7))} ${day.slice(0, 4)}`)

  function pick(e: PointerEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const place = ((e.clientX - box.left) / box.width) * W
    setAt(Math.min(last, Math.max(0, Math.round(((place - pad.l) / (W - pad.l - pad.r)) * last))))
  }

  function move(e: KeyboardEvent) {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!step) return
    e.preventDefault()
    setAt(Math.min(last, Math.max(0, shown + step)))
  }

  return (
    <figure>
      <figcaption className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <span className="text-muted">{at === null ? 'Oggi' : fullDate(p.day)}</span>
        <span className="flex flex-wrap gap-x-4 tabular-nums">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-brand" />
            Valore <strong>{eur(p.value, { round: true })}</strong>
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="w-4 border-t-2 border-dashed border-muted" />
            Versati <strong>{eur(p.cost, { round: true })}</strong>
          </span>
        </span>
      </figcaption>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Valore nel tempo"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={shown}
        aria-valuetext={`${fullDate(p.day)}: valore ${eur(p.value, { round: true })}, versati ${eur(p.cost, { round: true })}`}
        className="cursor-crosshair touch-pan-y rounded-lg"
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={() => setAt(null)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && setAt(null)}
        onKeyDown={move}
        onBlur={() => setAt(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden="true">
          {lines.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={W} y1={y(v)} y2={y(v)} stroke={grid} strokeWidth={1} />
              <text x={0} y={y(v) + 4} fontSize={11} fill={label}>
                {eur(v, { round: true })}
              </text>
            </g>
          ))}
          <polyline points={line('cost')} fill="none" stroke="var(--color-muted)" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />
          <polyline points={line('value')} fill="none" stroke="var(--color-brand)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {at !== null && <line x1={x(shown)} x2={x(shown)} y1={pad.t} y2={H - pad.b} stroke={axis} strokeWidth={1} />}
          {at !== null && <circle cx={x(shown)} cy={y(p.cost)} r={4} fill="var(--color-muted)" stroke="var(--color-card)" strokeWidth={2} />}
          <circle cx={x(shown)} cy={y(p.value)} r={4.5} fill="var(--color-brand)" stroke="var(--color-card)" strokeWidth={2} />
          <text x={pad.l} y={H - 5} fontSize={11} fill={label}>
            {dayText(points[0].day)}
          </text>
          <text x={W} y={H - 5} fontSize={11} fill={label} textAnchor="end">
            {dayText(points[last].day)}
          </text>
        </svg>
      </div>
    </figure>
  )
}

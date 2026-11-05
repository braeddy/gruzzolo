import { CalendarRange, Gauge, Mail, PiggyBank } from 'lucide-react'
import { EnvelopeBars, StackedColumns, TargetColumns, series } from './charts'
import { ButtonLink, Meter, Segmented, Widget } from './ui'
import { setSetting } from '../lib/db'
import { daysInMonth, monthOf, monthShort, today } from '../lib/dates'
import { budgetStatus, envelopeTotals, fixedByCategory, history, monthBudget, monthSaved, monthTotals, split503020, typical, type Data } from '../lib/finance'
import { eur, eurShort } from '../lib/money'

// Un grafico per ogni metodo di risparmio: com'è andato questo mese e com'è andata mese per mese.

const r = (c: number) => eur(c, { round: true })
const percent = (v: number) => `${Math.round(v)}%`

/** gli ultimi n mesi, a partire dal primo con dei movimenti */
function recentMonths(d: Data, n = 6) {
  const h = history(d, n)
  const first = h.findIndex((m) => m.count > 0)
  return first < 0 ? [] : h.slice(first)
}

const splitSeries = [
  { key: 'necessita', label: 'Necessità', color: series[0] },
  { key: 'desideri', label: 'Desideri', color: series[1] },
  { key: 'risparmio', label: 'Risparmio', color: series[2] },
]

/** 50/30/20 del mese in corso: tre barre con il loro limite */
export function SplitRows({ data }: { data: Data }) {
  const s = split503020(data, monthOf(today()))
  if (!s.income) return <p className="text-base text-muted">Registra le entrate del mese (o lo stipendio tra le entrate fisse) per vedere la divisione.</p>
  const rows = [
    { label: 'Necessità', value: s.needs, target: 0.5, max: true },
    { label: 'Desideri', value: s.wants, target: 0.3, max: true },
    { label: 'Risparmio', value: s.saved, target: 0.2, max: false },
  ]
  return (
    <div className="space-y-3">
      {rows.map((x) => {
        const limit = s.income * x.target
        return (
          <div key={x.label}>
            <div className="mb-1 flex justify-between gap-2 text-base">
              <span className="font-semibold">
                {x.label} <span className="font-normal text-muted">· {x.max ? 'massimo' : 'almeno'} {Math.round(x.target * 100)}%</span>
              </span>
              <span className="tabular-nums">
                {r(x.value)} <span className="text-muted">/ {r(limit)}</span>
              </span>
            </div>
            {x.max ? (
              <Meter ratio={x.value / limit} label={x.label} />
            ) : (
              <div className="h-2.5 overflow-hidden rounded-full bg-brand-soft" role="meter" aria-label={x.label} aria-valuenow={Math.round((x.value / limit) * 100)}>
                <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (x.value / limit) * 100)}%` }} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Split503020Charts({ data }: { data: Data }) {
  const columns = recentMonths(data).flatMap((m) => {
    const s = split503020(data, m.month)
    if (!s.income) return []
    const needs = (s.needs / s.income) * 100
    const wants = (s.wants / s.income) * 100
    return [{ label: monthShort(m.month), values: [needs, wants, Math.max(0, 100 - needs - wants)] }]
  })
  return (
    <>
      <Widget title="Questo mese" icon={Gauge} tone="brand">
        <SplitRows data={data} />
      </Widget>
      {columns.length > 0 && (
        <Widget title="Mese per mese" icon={CalendarRange} tone="brand">
          <StackedColumns
            columns={columns}
            series={splitSeries}
            targets={[
              { value: 50, label: '50%' },
              { value: 80, label: '80%' },
            ]}
            label="Divisione delle entrate mese per mese"
          />
          <p className="mt-2 text-sm text-muted">
            Tocca un mese per le cifre. Sotto la linea del 50% le necessità sono a posto; sotto quella dell’80% anche i desideri, e ti resta il 20% da mettere da
            parte.
          </p>
        </Widget>
      )}
    </>
  )
}

function EnvelopeCharts({ data }: { data: Data }) {
  const month = monthOf(today())
  const budgets = budgetStatus(data, month)
  const mb = monthBudget(data, month)
  const env = envelopeTotals(data, month)
  if (!budgets.length)
    return (
      <Widget title="Le tue buste" icon={Mail} tone="brand">
        <p className="text-base text-muted">Ogni busta è un budget mensile per una categoria (spesa, ristoranti, svago…). Quando è vuota, per quel mese basta.</p>
        <ButtonLink to="/impostazioni/budget" className="mt-3 w-full">
          Prepara le buste
        </ButtonLink>
      </Widget>
    )
  const dayRatio = Number(today().slice(8)) / daysInMonth(month)
  const fixed = fixedByCategory(data)
  const total = budgets.reduce((s, b) => s + b.budget.monthly, 0)
  const columns = recentMonths(data).map((m) => {
    const t = monthTotals(data, m.month)
    const spent = budgets.reduce((s, b) => s + (t.byCategory.get(b.budget.categoryId) ?? 0), 0)
    return { label: monthShort(m.month), value: spent, detail: spent > total ? `oltre di ${r(spent - total)}` : `avanzati ${r(total - spent)}` }
  })
  const left = Math.max(0, env.left)
  return (
    <>
      <Widget title="Le tue buste" icon={Mail} tone="brand" action={<ButtonLink to="/impostazioni/budget" size="sm" variant="secondary">Modifica</ButtonLink>}>
        {env.total > 0 && (
          <p className="mb-4 rounded-xl bg-fill p-3 text-base">
            {env.left >= 0 ? (
              <>
                Restano <strong className="tabular-nums">{r(left)}</strong> per {mb.daysLeft} giorni: circa <strong className="tabular-nums">{r(left / mb.daysLeft)}</strong> al giorno.
              </>
            ) : (
              <strong className="text-bad-ink">Questo mese hai speso {r(-env.left)} più di quello che c’era nelle buste.</strong>
            )}
          </p>
        )}
        <EnvelopeBars
          dayRatio={dayRatio}
          items={budgets.map((b) => ({
            key: b.budget.categoryId,
            emoji: b.category!.emoji,
            label: b.category!.name,
            budget: b.budget.monthly,
            spent: b.spent,
            fixed: fixed.get(b.budget.categoryId) ?? 0,
          }))}
        />
      </Widget>
      {columns.length > 1 && (
        <Widget title="Mese per mese" icon={CalendarRange} tone="brand">
          <TargetColumns
            columns={columns}
            target={total}
            targetLabel="buste"
            label="Speso nelle categorie con una busta, mese per mese"
            format={r}
            axisFormat={eurShort}
            color={series[0]}
          />
          <p className="mt-2 text-sm text-muted">Quanto hai speso nelle categorie con una busta. La linea è il totale delle buste di oggi.</p>
        </Widget>
      )}
    </>
  )
}

function PayFirstCharts({ data }: { data: Data }) {
  const month = monthOf(today())
  const pct = data.settings.payFirstPct
  const now = monthSaved(data, month)
  const income = now.income || typical(data).income
  const target = Math.round((income * pct) / 100)
  const columns = recentMonths(data).flatMap((m) => {
    const s = monthSaved(data, m.month)
    if (!s.income) return []
    return [{ label: monthShort(m.month), value: (s.saved / s.income) * 100, detail: `${r(s.saved)} messi da parte su ${r(s.income)} di entrate` }]
  })
  return (
    <>
      <Widget title="Questo mese" icon={PiggyBank} tone="saved">
        <p className="text-base text-muted">Messi da parte</p>
        <p className="text-[2rem] leading-tight font-bold tabular-nums">{r(now.saved)}</p>
        {target > 0 && (
          <>
            <div className="mt-2">
              <Meter ratio={now.saved / target} label="Risparmio del mese rispetto all'obiettivo" />
            </div>
            <p className="mt-2 text-base">
              Obiettivo: <strong className="tabular-nums">{r(target)}</strong> ({pct}% delle entrate)
            </p>
          </>
        )}
        {now.payday && (
          <p className="mt-1 text-base text-muted">
            Subito dopo l’entrata principale: <strong className="text-ink tabular-nums">{r(now.early)}</strong>
          </p>
        )}
        <div className="mt-4">
          <p className="mb-2 text-base font-semibold">Quanto mettere da parte subito</p>
          <Segmented<string>
            label="Percentuale da mettere da parte"
            value={String(pct)}
            onChange={(v) => setSetting('payFirstPct', Number(v))}
            options={[10, 15, 20, 25, 30].map((n) => ({ value: String(n), label: `${n}%` }))}
          />
        </div>
        {target > 0 && (
          <ButtonLink to={`/impostazioni/ricorrenti/nuovo?tipo=trasferimento&importo=${target}`} variant="secondary" className="mt-3 w-full">
            Imposta il versamento automatico
          </ButtonLink>
        )}
        <p className="mt-2 text-sm text-muted">Conta i soldi spostati nei salvadanai e nei conti di risparmio.</p>
      </Widget>
      {columns.length > 0 && (
        <Widget title="Mese per mese" icon={CalendarRange} tone="brand">
          <TargetColumns columns={columns} target={pct} targetLabel={`${pct}%`} label="Parte delle entrate messa da parte, mese per mese" format={percent} />
          <p className="mt-2 text-sm text-muted">Tocca un mese per le cifre. La linea è il tuo obiettivo.</p>
        </Widget>
      )}
    </>
  )
}

function SavingsRateChart({ data }: { data: Data }) {
  const columns = recentMonths(data).flatMap((m) =>
    m.income > 0 ? [{ label: monthShort(m.month), value: ((m.income - m.expense) / m.income) * 100, detail: `Entrate ${r(m.income)}, uscite ${r(m.expense)}` }] : [],
  )
  return (
    <Widget title="Quanto riesci a risparmiare" icon={PiggyBank} tone="saved">
      {columns.length ? (
        <>
          <TargetColumns columns={columns} target={20} targetLabel="20%" label="Parte delle entrate risparmiata, mese per mese" format={percent} />
          <p className="mt-2 text-sm text-muted">
            La parte delle entrate che non hai speso. La linea al 20% è un buon obiettivo. Scegli un metodo qui sotto per avere un piano preciso.
          </p>
        </>
      ) : (
        <p className="text-base text-muted">Registra entrate e uscite di qualche settimana per vedere quanto riesci a risparmiare.</p>
      )}
    </Widget>
  )
}

/** i grafici giusti per il metodo scelto */
export function MethodCharts({ data }: { data: Data }) {
  switch (data.settings.method) {
    case '50-30-20':
      return <Split503020Charts data={data} />
    case 'buste':
      return <EnvelopeCharts data={data} />
    case 'paga-prima-te':
      return <PayFirstCharts data={data} />
    default:
      return <SavingsRateChart data={data} />
  }
}

import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChartColumn, List, Search } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { TxRow } from '../components/TxRow'
import { icons } from '../components/icons'
import { CategoryBars, MonthBars } from '../components/charts'
import { Chip, Empty, MonthSwitch, SectionTitle } from '../components/ui'
import { dayLabel, monthLabel, monthOf, monthShort, shiftMonth, today } from '../lib/dates'
import { history, monthFlow, type Data } from '../lib/finance'
import { eur } from '../lib/money'
import { useData } from '../lib/useData'

type Filter = 'tutti' | 'uscita' | 'entrata' | 'altri'

const filters: { value: Filter; label: string }[] = [
  { value: 'tutti', label: 'Tutti' },
  { value: 'uscita', label: 'Uscite' },
  { value: 'entrata', label: 'Entrate' },
  { value: 'altri', label: 'Spostamenti' },
]

const r = (c: number) => eur(c, { round: true })

export function TransactionsPage() {
  const data = useData()
  const [params] = useSearchParams()
  const [month, setMonth] = useState(() => (/^\d{4}-\d{2}$/.test(params.get('mese') ?? '') ? params.get('mese')! : monthOf(today())))
  const [view, setView] = useState<'lista' | 'grafici'>(params.get('vista') === 'grafici' ? 'grafici' : 'lista')
  const [filter, setFilter] = useState<Filter>('tutti')
  const [categoryId, setCategoryId] = useState<string | null>(params.get('categoria'))
  const [query, setQuery] = useState('')

  const list = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return data.transactions.filter((t) => {
      // con la ricerca si cerca in tutti i mesi
      if (!q && monthOf(t.date) !== month) return false
      if (filter === 'uscita' && t.kind !== 'uscita') return false
      if (filter === 'entrata' && t.kind !== 'entrata') return false
      if (filter === 'altri' && (t.kind === 'uscita' || t.kind === 'entrata')) return false
      if (categoryId && t.categoryId !== categoryId) return false
      if (q) {
        const cat = data.categories.find((c) => c.id === t.categoryId)?.name ?? ''
        if (!`${t.note} ${cat}`.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [data, month, filter, categoryId, query])

  if (!data) return <Splash />
  const f = monthFlow(data, month)
  const received = f.received
  const left = received - f.expense
  const current = monthOf(today())
  const category = data.categories.find((c) => c.id === categoryId)

  const groups: { day: string; items: typeof list }[] = []
  for (const t of list) {
    const last = groups[groups.length - 1]
    if (last?.day === t.date) last.items.push(t)
    else groups.push({ day: t.date, items: [t] })
  }

  return (
    <Screen wide title="Movimenti">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start lg:gap-6">
        <div className="rounded-2xl border border-line bg-card p-3 shadow-card lg:sticky lg:top-20">
          <MonthSwitch label={monthLabel(month)} canGoForward={month < current} onBack={() => setMonth(shiftMonth(month, -1))} onForward={() => setMonth(shiftMonth(month, 1))} />

          {/* qui solo quello che è successo davvero, senza stime: è la lista dei movimenti */}
          <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-in-soft px-1 py-2">
              <dt className="flex items-center justify-center gap-1 text-sm font-semibold text-in-ink">
                <icons.entrate className="size-4" aria-hidden="true" />
                Entrate
              </dt>
              <dd className="text-lg font-bold">{r(received)}</dd>
            </div>
            <div className="rounded-xl bg-out-soft px-1 py-2">
              <dt className="flex items-center justify-center gap-1 text-sm font-semibold text-out-ink">
                <icons.uscite className="size-4" aria-hidden="true" />
                Uscite
              </dt>
              <dd className="text-lg font-bold">{r(f.expense)}</dd>
            </div>
            {/* con lo stipendio ancora in arrivo un "meno" rosso spaventerebbe per niente */}
            {f.current && f.expectedIncome > 0 ? (
              <div className="rounded-xl bg-fill px-1 py-2">
                <dt className="text-sm font-semibold text-muted">In arrivo</dt>
                <dd className="text-lg font-bold">{r(f.expectedIncome)}</dd>
              </div>
            ) : (
              <div className="rounded-xl bg-fill px-1 py-2">
                <dt className="text-sm font-semibold text-muted">Differenza</dt>
                <dd className={`text-lg font-bold ${left < 0 ? 'text-bad-ink' : ''}`}>{eur(left, { round: true, sign: true })}</dd>
              </div>
            )}
          </dl>

          {/* elenco o grafici: sul computer i grafici stanno sempre qui a sinistra */}
          <div className="mt-3 flex gap-1 rounded-xl bg-fill p-1 lg:hidden" role="tablist">
            {(
              [
                ['lista', List, 'Elenco'],
                ['grafici', ChartColumn, 'Grafici'],
              ] as const
            ).map(([v, Icon, label]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg text-base font-semibold ${view === v ? 'bg-card shadow-sm' : 'text-muted'}`}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <div className="hidden lg:block">
            <Analysis
              data={data}
              month={month}
              onCategory={(id) => {
                setCategoryId(id)
                setFilter('uscita')
              }}
            />
          </div>
        </div>

        <div className={view === 'lista' ? '' : 'hidden lg:block'}>
          <div className="relative mt-4 lg:mt-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca in tutti i mesi"
              aria-label="Cerca movimenti"
              className="h-11 w-full rounded-xl border border-line bg-card pr-3 pl-9 text-base outline-none focus:border-brand"
            />
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
            {category && (
              <Chip active onClick={() => setCategoryId(null)}>
                {category.emoji} {category.name} ✕
              </Chip>
            )}
            {filters.map((x) => (
              <Chip key={x.value} active={filter === x.value} onClick={() => setFilter(x.value)}>
                {x.label}
              </Chip>
            ))}
          </div>
          {groups.length === 0 ? (
            <Empty emoji={icons.movimenti} title="Nessun movimento">
              {query ? 'Prova con un’altra parola.' : 'Tocca «Aggiungi» per registrarne uno.'}
            </Empty>
          ) : (
            groups.map((g) => {
              const dayTotal = g.items.reduce((s, t) => s + (t.kind === 'uscita' ? -t.amount : t.kind === 'entrata' ? t.amount : 0), 0)
              return (
                <section key={g.day} className="mt-4">
                  <h2 className="flex justify-between px-1 pb-1.5 text-[0.9375rem] font-semibold text-muted">
                    <span>{dayLabel(g.day)}</span>
                    {dayTotal !== 0 && <span className="tabular-nums">{eur(dayTotal, { sign: true })}</span>}
                  </h2>
                  <div className="rounded-2xl border border-line bg-card px-4 py-1 shadow-card">
                    {g.items.map((t) => (
                      <TxRow key={t.id} data={data} tx={t} />
                    ))}
                  </div>
                </section>
              )
            })
          )}
        </div>
        {view === 'grafici' && (
          <div className="lg:hidden">
            <Analysis
              data={data}
              month={month}
              onCategory={(id) => {
                setCategoryId(id)
                setFilter('uscita')
                setView('lista')
              }}
            />
          </div>
        )}
      </div>
    </Screen>
  )
}

function Analysis({ data, month, onCategory }: { data: Data; month: string; onCategory: (id: string) => void }) {
  const f = monthFlow(data, month)
  const items = [...f.byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => {
      const c = data.categories.find((x) => x.id === id)
      return { key: id, emoji: c?.emoji ?? '🔹', label: c?.name ?? 'Senza categoria', value }
    })
  const months = history(data, 6).map((h) => ({ label: monthShort(h.month), income: h.income, expense: h.expense }))
  return (
    <>
      <SectionTitle>Dove vanno i soldi</SectionTitle>
      {f.income > 0 && items.length > 0 && <p className="-mt-1 mb-3 px-1 text-sm text-muted">La percentuale è su quanto entra nel mese.</p>}
      {items.length ? <CategoryBars items={items} total={f.expense} base={f.income} onSelect={onCategory} /> : <p className="px-1 text-base text-muted">Nessuna spesa in questo mese.</p>}
      <SectionTitle>Ultimi 6 mesi</SectionTitle>
      <MonthBars months={months} />
      <p className="mt-1 px-1 text-sm text-muted">Tocca un mese per vedere le cifre.</p>
    </>
  )
}

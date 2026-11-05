import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChartColumn, List, Search, X } from 'lucide-react'
import { HeaderButton, Screen } from '../components/Screen'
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
  const [charts, setCharts] = useState(params.get('vista') === 'grafici')
  const [filter, setFilter] = useState<Filter>('tutti')
  const [categoryId, setCategoryId] = useState<string | null>(params.get('categoria'))
  const [searching, setSearching] = useState(false)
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
  const current = monthOf(today())
  const category = data.categories.find((c) => c.id === categoryId)

  const groups: { day: string; items: typeof list }[] = []
  for (const t of list) {
    const last = groups[groups.length - 1]
    if (last?.day === t.date) last.items.push(t)
    else groups.push({ day: t.date, items: [t] })
  }

  function pickCategory(id: string) {
    setCategoryId(id)
    setFilter('uscita')
    setCharts(false)
  }

  return (
    <Screen
      wide
      title="Movimenti"
      right={
        <>
          <HeaderButton
            label="Cerca"
            onClick={() => {
              setSearching(!searching)
              setQuery('')
            }}
          >
            {searching ? <X className="size-6" strokeWidth={1.9} /> : <Search className="size-6" strokeWidth={1.9} />}
          </HeaderButton>
          <span className="lg:hidden">
            <HeaderButton label={charts ? 'Elenco' : 'Grafici'} onClick={() => setCharts(!charts)}>
              {charts ? <List className="size-6" strokeWidth={1.9} /> : <ChartColumn className="size-6" strokeWidth={1.9} />}
            </HeaderButton>
          </span>
        </>
      }
    >
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start lg:gap-6">
        <div className="lg:sticky lg:top-20">
          <MonthSwitch label={monthLabel(month)} canGoForward={month < current} onBack={() => setMonth(shiftMonth(month, -1))} onForward={() => setMonth(shiftMonth(month, 1))} />
          {/* solo quello che è successo davvero: è la lista dei movimenti, qui le stime non servono */}
          <p className="flex justify-center gap-5 text-base text-muted">
            <span>
              Entrate <strong className="font-semibold text-ink tabular-nums">{r(f.received)}</strong>
            </span>
            <span>
              Uscite <strong className="font-semibold text-ink tabular-nums">{r(f.expense)}</strong>
            </span>
          </p>
          <div className="hidden lg:block">
            <Analysis data={data} month={month} onCategory={pickCategory} />
          </div>
        </div>

        <div className={charts ? 'hidden lg:block' : ''}>
          {searching && (
            <div className="relative mt-3 lg:mt-0">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
                placeholder="Cerca in tutti i mesi"
                aria-label="Cerca movimenti"
                className="h-11 w-full rounded-xl bg-card pr-3 pl-9 text-base outline-none focus:ring-2 focus:ring-brand/30"
              />
            </div>
          )}
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 lg:mt-0">
            {category && (
              <Chip active onClick={() => setCategoryId(null)}>
                {category.emoji} {category.name} ✕
              </Chip>
            )}
            {filters.map((x) => (
              <Chip key={x.value} active={filter === x.value && !category} onClick={() => setFilter(x.value)}>
                {x.label}
              </Chip>
            ))}
          </div>
          {groups.length === 0 ? (
            <Empty emoji={icons.movimenti} tone="neutral" title="Nessun movimento">
              {query ? 'Prova con un’altra parola.' : 'Tocca + per registrarne uno.'}
            </Empty>
          ) : (
            groups.map((g, i) => {
              const dayTotal = g.items.reduce((s, t) => s + (t.kind === 'uscita' ? -t.amount : t.kind === 'entrata' ? t.amount : 0), 0)
              return (
                <section key={g.day} className="mt-4">
                  <h2 className="flex justify-between px-1 pb-1 text-[0.9375rem] font-medium text-muted">
                    <span>{dayLabel(g.day)}</span>
                    {dayTotal !== 0 && <span className="tabular-nums">{eur(dayTotal, { sign: true })}</span>}
                  </h2>
                  <div className="overflow-hidden rounded-2xl bg-card">
                    {g.items.map((t, j) => (
                      <TxRow key={t.id} data={data} tx={t} peek={i === 0 && j === 0} />
                    ))}
                  </div>
                </section>
              )
            })
          )}
        </div>
        {charts && (
          <div className="lg:hidden">
            <Analysis data={data} month={month} onCategory={pickCategory} />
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
      <div className="rounded-2xl bg-card p-4">
        {items.length ? <CategoryBars items={items} total={f.expense} base={f.income} onSelect={onCategory} /> : <p className="text-base text-muted">Nessuna spesa in questo mese.</p>}
      </div>
      <SectionTitle>Ultimi 6 mesi</SectionTitle>
      <div className="rounded-2xl bg-card p-4">
        <MonthBars months={months} />
      </div>
    </>
  )
}

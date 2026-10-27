import { useMemo, useState } from 'react'
import { ChartColumn, ChevronLeft, ChevronRight, List, Search } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { TxRow } from '../components/TxRow'
import { CategoryBars, MonthBars } from '../components/charts'
import { Chip, Empty, SectionTitle, Stat } from '../components/ui'
import type { TxKind } from '../lib/db'
import { dayLabel, monthLabel, monthOf, monthShort, shiftMonth, today } from '../lib/dates'
import { history, monthTotals } from '../lib/finance'
import { eur } from '../lib/money'
import { useData } from '../lib/useData'

type Filter = 'tutti' | 'uscita' | 'entrata' | 'altri'

const filters: { value: Filter; label: string }[] = [
  { value: 'tutti', label: 'Tutti' },
  { value: 'uscita', label: 'Uscite' },
  { value: 'entrata', label: 'Entrate' },
  { value: 'altri', label: 'Trasferimenti e investimenti' },
]

const otherKinds: TxKind[] = ['trasferimento', 'investimento', 'disinvestimento']

export function TransactionsPage() {
  const data = useData()
  const [month, setMonth] = useState(monthOf(today()))
  const [view, setView] = useState<'lista' | 'analisi'>('lista')
  const [filter, setFilter] = useState<Filter>('tutti')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const list = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return data.transactions.filter((t) => {
      // con la ricerca si cerca in tutti i mesi
      if (!q && monthOf(t.date) !== month) return false
      if (filter === 'uscita' && t.kind !== 'uscita') return false
      if (filter === 'entrata' && t.kind !== 'entrata') return false
      if (filter === 'altri' && !otherKinds.includes(t.kind)) return false
      if (categoryId && t.categoryId !== categoryId) return false
      if (q) {
        const cat = data.categories.find((c) => c.id === t.categoryId)?.name ?? ''
        if (!`${t.note} ${cat}`.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [data, month, filter, categoryId, query])

  if (!data) return <Splash />
  const totalsM = monthTotals(data, month)
  const current = monthOf(today())
  const category = data.categories.find((c) => c.id === categoryId)

  const groups: { day: string; items: typeof list }[] = []
  for (const t of list) {
    const last = groups[groups.length - 1]
    if (last?.day === t.date) last.items.push(t)
    else groups.push({ day: t.date, items: [t] })
  }

  return (
    <Screen title="Movimenti" leftTitle>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Mese precedente" className="grid size-10 place-items-center rounded-full active:bg-fill">
          <ChevronLeft className="size-6" />
        </button>
        <p className="text-[17px] font-bold capitalize">{monthLabel(month)}</p>
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={month >= current}
          aria-label="Mese successivo"
          className="grid size-10 place-items-center rounded-full active:bg-fill disabled:opacity-30"
        >
          <ChevronRight className="size-6" />
        </button>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-3 text-center">
        <Stat label="Entrate" value={eur(totalsM.income, { round: true })} />
        <Stat label="Uscite" value={eur(totalsM.expense, { round: true })} />
        <Stat label="Saldo" value={eur(totalsM.income - totalsM.expense, { round: true, sign: true })} />
      </div>

      {/* schede con icone, come la griglia/reel del profilo Instagram */}
      <div className="-mx-4 mt-4 flex border-b border-line" role="tablist">
        {(
          [
            ['lista', List, 'Lista'],
            ['analisi', ChartColumn, 'Analisi'],
          ] as const
        ).map(([v, Icon, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            aria-label={label}
            onClick={() => setView(v)}
            className={`flex h-11 flex-1 items-center justify-center border-b-2 ${view === v ? 'border-ink text-ink' : 'border-transparent text-muted'}`}
          >
            <Icon className="size-6" strokeWidth={view === v ? 2.2 : 1.6} />
          </button>
        ))}
      </div>

      {view === 'lista' ? (
        <>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca in tutti i mesi"
              aria-label="Cerca movimenti"
              className="h-10 w-full rounded-xl bg-fill pr-3 pl-9 text-base outline-none"
            />
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
            {category && (
              <Chip active onClick={() => setCategoryId(null)}>
                {category.emoji} {category.name} ✕
              </Chip>
            )}
            {filters.map((f) => (
              <Chip key={f.value} active={filter === f.value} onClick={() => setFilter(f.value)}>
                {f.label}
              </Chip>
            ))}
          </div>
          {groups.length === 0 ? (
            <Empty emoji="🧾" title="Nessun movimento">
              {query ? 'Prova con un’altra parola.' : 'Tocca + in basso per aggiungerne uno.'}
            </Empty>
          ) : (
            groups.map((g) => {
              const dayTotal = g.items.reduce((s, t) => s + (t.kind === 'uscita' ? -t.amount : t.kind === 'entrata' ? t.amount : 0), 0)
              return (
                <section key={g.day} className="mt-4">
                  <h2 className="flex justify-between text-[13px] font-semibold text-muted">
                    <span>{dayLabel(g.day)}</span>
                    {dayTotal !== 0 && <span className="tabular-nums">{eur(dayTotal, { sign: true })}</span>}
                  </h2>
                  {g.items.map((t) => (
                    <TxRow key={t.id} data={data} tx={t} />
                  ))}
                </section>
              )
            })
          )}
        </>
      ) : (
        <Analysis
          data={data}
          month={month}
          onCategory={(id) => {
            setCategoryId(id)
            setFilter('uscita')
            setView('lista')
          }}
        />
      )}
    </Screen>
  )
}

function Analysis({ data, month, onCategory }: { data: NonNullable<ReturnType<typeof useData>>; month: string; onCategory: (id: string) => void }) {
  const m = monthTotals(data, month)
  const items = [...m.byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => {
      const c = data.categories.find((x) => x.id === id)
      return { key: id, emoji: c?.emoji ?? '🔹', label: c?.name ?? 'Senza categoria', value }
    })
  const months = history(data, 6).map((h) => ({ label: monthShort(h.month), income: h.income, expense: h.expense }))
  return (
    <>
      <SectionTitle>Dove sono andati i soldi</SectionTitle>
      {items.length ? <CategoryBars items={items} total={m.expense} onSelect={onCategory} /> : <p className="text-sm text-muted">Nessuna spesa in questo mese.</p>}
      <SectionTitle>Ultimi 6 mesi</SectionTitle>
      <MonthBars months={months} />
      <p className="mt-1 text-[13px] text-muted">Tocca un mese per vedere le cifre.</p>
    </>
  )
}

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Holding, Trade, Valuation } from '../db'
import { addDays, today } from '../dates'
import { loadData, monthFlow, monthSaved } from '../finance'
import { composition, moneyReturn, portfolio, priceOn, quantityOn, sharesFor, trend, withOldData, type PortfolioData, type Price } from '../portfolio'
import { data, tx } from './dati'

const day = (ago: number) => addDays(today(), -ago)
const etf: Holding = { id: 'etf', name: 'ETF Mondo', kind: 'etf', symbol: 'VWCE.DE', initialInvested: 0, currentValue: 0, valueUpdatedAt: '2020-01-01T12:00:00.000Z', createdAt: '2020-01-01T12:00:00.000Z' }
const conto: Holding = { ...etf, id: 'dep', name: 'Conto deposito', kind: 'deposito', symbol: undefined }

let n = 0
const trade = (p: Partial<Trade> & Pick<Trade, 'kind' | 'date' | 'amount'>): Trade => ({ id: `t${++n}`, holdingId: 'etf', createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}.000Z`, ...p })
const price = (eur: number, change: number | null = null): Record<string, Price> => ({
  'VWCE.DE': { symbol: 'VWCE.DE', eur, native: eur, currency: 'EUR', change, at: new Date().toISOString() },
})
const all = (p: Partial<PortfolioData>): PortfolioData => ({ holdings: [etf], trades: [], valuations: [], prices: {}, histories: {}, ...p })

describe('quote calcolate dall’importo', () => {
  it('importo diviso prezzo, e tornando indietro si ritrova l’importo entro un centesimo', () => {
    expect(sharesFor(100_000, 125)).toBe(8)
    for (const [cents, eur] of [[50_000, 131.27], [10_000, 78_432.5], [2_500, 0.0832], [123_456, 1_034.9]]) {
      expect(Math.abs(sharesFor(cents, eur)! * eur * 100 - cents)).toBeLessThanOrEqual(1)
    }
  })
  it('senza importo o senza prezzo non inventa niente', () => {
    expect(sharesFor(null, 100)).toBeNull()
    expect(sharesFor(0, 100)).toBeNull()
    expect(sharesFor(10_000, null)).toBeNull()
  })
})

describe('valore e guadagno', () => {
  it('prezzo medio di carico con le commissioni, vendita in parte, dividendi e bolli', () => {
    const p = portfolio(
      all({
        trades: [
          trade({ kind: 'acquisto', date: day(400), amount: 100_000, quantity: 10, fee: 500 }),
          trade({ kind: 'acquisto', date: day(300), amount: 119_000, quantity: 10, fee: 500 }),
          trade({ kind: 'vendita', date: day(100), amount: 65_000, quantity: 5, fee: 500 }),
          trade({ kind: 'dividendo', date: day(50), amount: 1200 }),
          trade({ kind: 'commissione', date: day(10), amount: 200 }),
        ],
        prices: price(130, 0.3),
      }),
    )
    const [x] = p.open
    expect(x.quantity).toBe(15)
    expect(x.average).toBe(110)
    expect(x.cost).toBe(165_000)
    expect(x.value).toBe(195_000)
    expect(x.paper).toBe(30_000)
    // 645 € incassati meno 550 € di costo
    expect(x.realized).toBe(9500)
    expect(p.total).toBe(30_000 + 9500 + 1200 - 200)
    expect(p.dayChange).toBe(45_000)
  })

  it('«Oggi» non conta il prezzo di ieri né le quote comprate oggi', () => {
    const before = trade({ kind: 'acquisto', date: day(30), amount: 100_000, quantity: 10 })
    const now = trade({ kind: 'acquisto', date: day(0), amount: 13_000, quantity: 1 })
    const old = { 'VWCE.DE': { ...price(130, 0.3)['VWCE.DE'], at: `${day(1)}T12:00:00.000Z` } }
    expect(portfolio(all({ trades: [before, now], prices: price(130, 0.3) })).dayChange).toBe(30_000)
    expect(portfolio(all({ trades: [now], prices: price(130, 0.3) })).dayChange).toBe(0)
    expect(portfolio(all({ trades: [before], prices: old })).dayChange).toBeNull()
  })

  it('il guadagno in tutto è sempre valore + incassi − versamenti, al centesimo', () => {
    const trades = [
      trade({ kind: 'acquisto', date: day(90), amount: 33_333, quantity: 0.7131, fee: 99 }),
      trade({ kind: 'acquisto', date: day(60), amount: 12_345, quantity: 0.2222 }),
      trade({ kind: 'vendita', date: day(30), amount: 7777, quantity: 0.1111, fee: 101 }),
      trade({ kind: 'vendita', date: day(20), amount: 8888, quantity: 0.3 }),
    ]
    const p = portfolio(all({ trades, prices: price(501.23) }))
    expect(p.total).toBe(p.value + 7777 - 101 + 8888 - 33_333 - 99 - 12_345)
  })

  it('venduto tutto: le quote con la virgola non lasciano briciole', () => {
    const p = portfolio(
      all({
        trades: [
          trade({ kind: 'acquisto', date: day(30), amount: 1000, quantity: 0.1 }),
          trade({ kind: 'acquisto', date: day(29), amount: 2000, quantity: 0.2 }),
          trade({ kind: 'vendita', date: day(1), amount: 3300, quantity: 0.3 }),
        ],
        prices: price(120),
      }),
    )
    expect(p.open).toHaveLength(0)
    expect(p.closed[0].realized).toBe(300)
    expect(p.value).toBe(0)
  })

  it('senza prezzo vale quello scritto a mano, più quello che si versa dopo', () => {
    const trades = [trade({ holdingId: 'dep', kind: 'acquisto', date: day(200), amount: 500_000 }), trade({ holdingId: 'dep', kind: 'acquisto', date: day(5), amount: 100_000 })]
    const valuations: Valuation[] = [{ id: 'v', holdingId: 'dep', date: day(50), value: 510_000 }]
    const [x] = portfolio(all({ holdings: [conto], trades, valuations })).open
    expect(x.value).toBe(610_000)
    expect(x.paper).toBe(10_000)
    expect(x.source).toBe('mano')
    expect(portfolio(all({ holdings: [conto], trades })).open[0]).toMatchObject({ value: 600_000, paper: 0, source: 'costo' })
  })

  it('stesso giorno: conta se l’acquisto è stato segnato prima o dopo il valore', () => {
    const value = (createdAt: string) =>
      portfolio(
        all({
          holdings: [conto],
          trades: [trade({ holdingId: 'dep', kind: 'acquisto', date: today(), amount: 1000, createdAt })],
          valuations: [{ id: 'v', holdingId: 'dep', date: today(), value: 5000, at: '2026-05-05T10:00:00.000Z' }],
        }),
      ).value
    expect(value('2026-05-05T09:00:00.000Z')).toBe(5000)
    expect(value('2026-05-05T11:00:00.000Z')).toBe(6000)
  })

  it('un prezzo fermo da tempo lascia il posto al valore scritto dopo', () => {
    const old = { 'VWCE.DE': { ...price(100)['VWCE.DE'], at: `${day(20)}T15:00:00.000Z` } }
    const trades = [trade({ kind: 'acquisto', date: day(100), amount: 90_000, quantity: 10 })]
    expect(portfolio(all({ trades, prices: old })).value).toBe(100_000)
    const p = portfolio(all({ trades, prices: old, valuations: [{ id: 'v', holdingId: 'etf', date: day(2), value: 105_000 }] }))
    expect(p.value).toBe(105_000)
    expect(p.open[0].source).toBe('mano')
  })

  it('le quote possedute in un giorno non contano l’operazione che si sta modificando', () => {
    const trades = [trade({ kind: 'acquisto', date: day(10), amount: 1, quantity: 4 }), trade({ id: 'x', kind: 'vendita', date: day(5), amount: 1, quantity: 3 })]
    expect(quantityOn(trades, day(5))).toBe(1)
    expect(quantityOn(trades, day(5), 'x')).toBe(4)
    expect(quantityOn(trades, day(11), 'x')).toBe(0)
  })
})

describe('rendimento con le date', () => {
  const at = (trades: Trade[], eur: number) => moneyReturn(portfolio(all({ trades, prices: price(eur) })).open)

  it('un solo versamento: +21% in due anni è il 10% all’anno', () => {
    const r = at([trade({ kind: 'acquisto', date: day(730), amount: 10_000, quantity: 1 })], 121)!
    expect(r.yearly).toBe(true)
    expect(r.rate).toBeCloseTo(0.1, 6)
  })

  it('sotto l’anno dice quanto ha reso nel periodo, senza gonfiarlo', () => {
    const r = at([trade({ kind: 'acquisto', date: day(30), amount: 10_000, quantity: 1 })], 103)!
    expect(r).toMatchObject({ yearly: false, since: day(30) })
    expect(r.rate).toBeCloseTo(0.03, 6)
  })

  it('un versamento fatto ieri non cambia il rendimento degli anni prima', () => {
    const r = at([trade({ kind: 'acquisto', date: day(730), amount: 10_000, quantity: 1 }), trade({ kind: 'acquisto', date: day(1), amount: 121_000, quantity: 10 })], 121)!
    expect(r.rate).toBeCloseTo(0.1, 2)
  })

  it('in perdita è negativo; comprato oggi non c’è ancora', () => {
    expect(at([trade({ kind: 'acquisto', date: day(365), amount: 10_000, quantity: 1 })], 50)!.rate).toBeCloseTo(-0.5, 6)
    expect(at([trade({ kind: 'acquisto', date: today(), amount: 10_000, quantity: 1 })], 50)).toBeNull()
  })
})

describe('andamento', () => {
  it('usa i prezzi del giorno e finisce con il valore di oggi', () => {
    const points = trend(
      all({
        trades: [trade({ kind: 'acquisto', date: day(100), amount: 100_000, quantity: 10 })],
        prices: price(130),
        histories: { 'VWCE.DE': [[day(100), 100], [day(60), 90], [day(20), 120]] },
      }),
      'tutto',
    )
    expect(points[0]).toEqual({ day: day(100), value: 100_000, cost: 100_000 })
    expect(points.find((p) => p.day >= day(60))!.value).toBe(90_000)
    expect(points.at(-1)).toEqual({ day: today(), value: 130_000, cost: 100_000 })
    expect(new Set(points.map((p) => p.day)).size).toBe(points.length)
  })

  it('non parte da prima del primo versamento e senza storia non c’è', () => {
    const d = all({ trades: [trade({ kind: 'acquisto', date: day(10), amount: 1000, quantity: 1 })] })
    expect(trend(d, '1a')[0].day).toBe(day(10))
    expect(trend(all({}), '1m')).toEqual([])
  })

  it('il prezzo di un giorno senza borsa è l’ultimo prima', () => {
    const h: [string, number][] = [['2026-01-02', 1], ['2026-01-05', 2]]
    expect([priceOn(h, '2026-01-01'), priceOn(h, '2026-01-04'), priceOn(h, '2026-01-05'), priceOn(h, '2027-01-01')]).toEqual([null, 1, 2, 2])
  })
})

describe('composizione e obiettivi', () => {
  it('dice quanto c’è in più o in meno, anche per un tipo che manca', () => {
    const p = portfolio(
      all({
        holdings: [etf, conto],
        trades: [trade({ kind: 'acquisto', date: day(9), amount: 75_000, quantity: 1 }), trade({ holdingId: 'dep', kind: 'acquisto', date: day(9), amount: 25_000 })],
      }),
    )
    const rows = composition(p, 'tipo', { tipo: { etf: 60, oro: 10 }, titolo: {} })
    expect(rows).toEqual([
      { key: 'etf', value: 75_000, weight: 0.75, target: 0.6, gap: 15_000 },
      { key: 'deposito', value: 25_000, weight: 0.25, target: null, gap: null },
      { key: 'oro', value: 0, weight: 0, target: 0.1, gap: -10_000 },
    ])
    expect(composition(p, 'titolo', { tipo: {}, titolo: { sparito: 50 } }).map((r) => r.key)).toEqual(['etf', 'dep'])
  })
})

describe('chi viene dalla vecchia sezione', () => {
  it('ritrova quote, versamenti e valore senza riscrivere i movimenti', () => {
    const h: Holding = { ...conto, byQuantity: undefined, initialInvested: 50_000, quantity: 12, currentValue: 90_000, valueUpdatedAt: `${day(3)}T12:00:00.000Z`, createdAt: `${day(300)}T12:00:00.000Z` }
    const old = [tx({ id: 'a', kind: 'investimento', holdingId: 'dep', amount: 20_000, quantity: 2, date: day(100) }), tx({ id: 'b', kind: 'investimento', holdingId: 'altro', amount: 1, date: day(100) })]
    const d = withOldData([h], [], [], old)
    const [x] = portfolio(all(d)).open
    expect(x).toMatchObject({ quantity: 12, cost: 70_000, value: 90_000, source: 'mano' })
  })
})

describe('fuori dal mese', () => {
  it('i dati del mese non contengono operazioni, valori o investimenti', () => {
    const keys = Object.keys(data())
    for (const key of ['holdings', 'trades', 'valuations', 'prices']) expect(keys).not.toContain(key)
    const source = loadData.toString()
    for (const table of ['holdings', 'trades', 'valuations']) expect(source).not.toContain(table)
  })

  it('mese, consigli, budget, resoconti e AI non leggono il portafoglio', () => {
    for (const file of ['finance', 'advisor', 'budgetPlan', 'insights', 'report', 'aiContext', 'assistant', 'ai']) {
      const text = readFileSync(new URL(`../${file}.ts`, import.meta.url), 'utf8')
      expect(text, file).not.toMatch(/from '\.\/(portfolio|markets)'|db\.(trades|holdings|valuations)|investTargets/)
    }
  })

  it('le percentuali scritte negli investimenti non cambiano i conti del mese', () => {
    const base = data({ transactions: [tx({ amount: 5000, date: today(), categoryId: undefined })] })
    const withTargets = { ...base, settings: { ...base.settings, investTargets: { tipo: { etf: 90 }, titolo: {} } } }
    const month = today().slice(0, 7)
    expect(monthFlow(withTargets, month)).toEqual(monthFlow(base, month))
    expect(monthSaved(withTargets, month)).toEqual(monthSaved(base, month))
  })
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { nearestPlace, placesOf, stockRanges, stockTrend, type StockPoint } from '../stock'

const at = '2026-12-23T16:30:00.000Z'
const now = new Date(at).getTime() / 1000
const price = { eur: 110, change: 0.1, at }

describe('pagina di un titolo', () => {
  it('le fasce sono le stesse che il server conosce', () => {
    const worker = readFileSync('worker/quotes.ts', 'utf8')
    const block = worker.slice(worker.indexOf('const chartRanges'), worker.indexOf('type Moment'))
    expect([...block.matchAll(/^ {2}'?(\w+)'?: \[/gm)].map((m) => m[1])).toEqual(stockRanges.map((r) => r.value))
  })
  it('la linea finisce al prezzo di adesso e la giornata si misura dalla chiusura di prima', () => {
    const points: StockPoint[] = [[now - 600, 104], [now - 300, 106], [now, 109]]
    const day = stockTrend(points, price, '1g')!
    expect(day.points).toEqual([[now - 600, 104], [now - 300, 106], [now, 110]])
    expect(day.start).toBeCloseTo(100)
    expect(stockTrend(points, price, '1a')!.start).toBe(104)
    expect(stockTrend(points, { ...price, change: null }, '1g')!.start).toBe(104)
  })
  it('senza storia non disegna niente', () => {
    expect(stockTrend([], price, '1a')).toBeNull()
  })
  it('nella settimana notti e weekend non lasciano vuoti, nelle altre fasce conta il tempo', () => {
    const points: StockPoint[] = [[0, 1], [10, 1], [100, 1]]
    expect(placesOf(points, '1s')).toEqual([0, 0.5, 1])
    expect(placesOf(points, '1a')).toEqual([0, 0.1, 1])
    expect(nearestPlace([0, 0.1, 1], 0.4)).toBe(1)
    expect(nearestPlace([0, 0.1, 1], 2)).toBe(2)
  })
})

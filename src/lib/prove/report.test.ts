import { describe, expect, it } from 'vitest'
import { catId, data, tx } from './dati'
import { checkGoal, compareItems, fixedLine, groupReport, groupReportText, monthReport, suggestGoal, yearReport } from '../report'
import { groupState, splitByItems } from '../groups'
import { monthOf, shiftMonth, today } from '../dates'
import type { GroupExpense, GroupMember, GroupRecord } from '../db'

// I resoconti: le cifre della pagina, del PDF e del messaggio per il gruppo vengono tutte da qui.

const last = shiftMonth(monthOf(today()), -1)

describe('resoconto del mese', () => {
  const d = data({
    transactions: [
      // di solito 80 € di ristoranti, nei tre mesi prima
      ...[1, 2, 3].map((n) => tx({ amount: 8000, date: `${shiftMonth(last, -n)}-15`, categoryId: catId('Ristoranti') })),
      tx({ amount: 200000, date: `${last}-01`, kind: 'entrata' }),
      tx({ amount: 70000, date: `${last}-02`, categoryId: catId('Casa e affitto'), recurringId: 'affitto', note: 'Affitto' }),
      tx({ amount: 18000, date: `${last}-10`, categoryId: catId('Ristoranti'), note: 'Cena' }),
      tx({ amount: 4000, date: `${last}-12`, categoryId: catId('Spesa'), note: 'Esselunga' }),
    ],
  })
  const rep = monthReport(d, last)

  it('separa le spese fisse da quelle su cui si decide', () => {
    expect(rep.expense).toBe(92000)
    expect(rep.fixed).toBe(70000)
    expect(rep.flexible).toBe(22000)
    expect(fixedLine(rep)).toMatch(/220\s€/)
  })

  it('le voci vanno dalla più grande e le spese più grandi non contano le fisse', () => {
    expect(rep.categories.map((c) => c.amount)).toEqual([70000, 18000, 4000])
    expect(rep.top.map((x) => x.note)).toEqual(['Cena', 'Esselunga'])
  })

  it('il ritmo del mese somma giorno per giorno solo le spese di tutti i giorni', () => {
    expect(rep.daily).toHaveLength(rep.days)
    expect(rep.daily.at(-1)).toBe(22000)
    expect(rep.daily[8]).toBe(0)
    expect(rep.daily[9]).toBe(18000)
  })

  it('confronta con il solito e colora solo quello che è cambiato davvero', () => {
    const ristoranti = compareItems(rep).find((c) => c.label === 'Ristoranti')!
    expect(ristoranti.usual).toBe(8000)
    expect(ristoranti.highlight).toBe(true)
  })

  it('propone di tornare al solito sul desiderio cresciuto di più, e lo controlla il mese dopo', () => {
    expect(rep.suggestion).toEqual({ kind: 'categoria', categoryId: catId('Ristoranti'), limit: 8000 })
    const check = checkGoal(d, rep.suggestion!, last)
    expect(check.done).toBe(false)
    expect(check.actual).toBe(18000)
    // senza desideri: mettere da parte il 20% di quello che entra
    expect(suggestGoal([], 200000, 100000)).toEqual({ kind: 'risparmio', amount: 40000 })
  })

  it('l’obiettivo del mese prima compare nel resoconto, con com’è andata', () => {
    const prev = shiftMonth(last, -1)
    const withGoal = data({ ...d, settings: { monthPlans: { [prev]: { goal: { kind: 'categoria', categoryId: catId('Spesa'), limit: 5000 } } } } as never })
    const r = monthReport(withGoal, last)
    expect(r.check?.done).toBe(true)
    expect(r.check?.actual).toBe(4000)
  })

  it('l’anno somma i mesi e trova il migliore', () => {
    const y = yearReport(d, last.slice(0, 4))
    expect(y.expense).toBeGreaterThanOrEqual(92000)
    expect(y.months.every((m) => m.month.startsWith(last.slice(0, 4)))).toBe(true)
  })
})

describe('scontrino voce per voce', () => {
  it('ognuno paga le sue voci e il totale torna al centesimo', () => {
    const out = splitByItems(3000, [
      { name: 'Pizza', price: 1000, who: ['a'] },
      { name: 'Birra', price: 500, who: ['b'] },
      { name: 'Antipasto', price: 1200, who: ['a', 'b', 'c'] },
    ])
    // 2700 di voci, 300 di servizio divisi in proporzione
    expect(Object.values(out).reduce((s, v) => s + v, 0)).toBe(3000)
    expect(out.a).toBeGreaterThan(out.b)
    expect(out.c).toBeGreaterThan(0)
  })

  it('gli sconti e le voci senza nessuno si spalmano sugli altri', () => {
    const out = splitByItems(1000, [
      { name: 'A', price: 600, who: ['a'] },
      { name: 'B', price: 600, who: ['b'] },
      { name: 'Sconto', price: -200, who: [] },
    ])
    expect(out).toEqual({ a: 500, b: 500 })
  })
})

describe('resoconto di un gruppo', () => {
  const member = (id: string): GroupMember => ({ type: 'member', id, name: id === 'io' ? 'Sara' : 'Marco', joinedAt: `2026-01-0${id.length}T00:00:00Z`, at: 1, by: 'io' })
  const expense = (id: string, amount: number, paidBy: string, date: string): GroupExpense => ({
    type: 'expense',
    id,
    title: id,
    amount,
    paidBy,
    shares: { io: amount / 2, marco: amount / 2 },
    date,
    category: 'ristoranti',
    at: 1,
    by: 'io',
  })
  const state = groupState([{ type: 'info', name: 'Vacanza', emoji: '🏖️', createdAt: '', at: 1, by: 'io' }, member('io'), member('marco'), expense('Cena', 6000, 'io', '2026-08-10'), expense('Gelato', 2000, 'marco', '2026-08-12')], 'io')

  it('totale, giorni, a testa e chi deve dare a chi', () => {
    const rep = groupReport(state, 'io')
    expect(rep.total).toBe(8000)
    expect(rep.days).toBe(3)
    expect(rep.perPerson).toBe(4000)
    expect(rep.transfers).toEqual([{ from: 'Marco', to: 'Sara', amount: 2000 }])
    const text = groupReportText(rep)
    expect(text).toContain('Resoconto «Vacanza»')
    expect(text).toContain('Marco dà')
  })
})

describe('resoconto di un gruppo con categorie scritte da voi', () => {
  it('ogni categoria scritta ha la sua riga, anche con maiuscole diverse', () => {
    const records: GroupRecord[] = [
      { type: 'info', name: 'Casa', emoji: '🏠', createdAt: '2026-01-01T00:00:00Z', at: 1, by: 'io' },
      { type: 'member', id: 'io', name: 'Sara', joinedAt: '2026-01-01T00:00:00Z', at: 1, by: 'io' },
      { type: 'member', id: 'mm', name: 'Marco', joinedAt: '2026-01-02T00:00:00Z', at: 1, by: 'io' },
      { type: 'expense', id: 'e1', title: 'Croccantini', amount: 3000, paidBy: 'io', shares: { io: 1500, mm: 1500 }, date: '2026-11-02', category: 'altro', custom: { name: 'Cane', emoji: '🐶' }, at: 2, by: 'io' },
      { type: 'expense', id: 'e2', title: 'Veterinario', amount: 5000, paidBy: 'mm', shares: { io: 2500, mm: 2500 }, date: '2026-11-03', category: 'altro', custom: { name: 'cane', emoji: '🐶' }, at: 3, by: 'mm' },
      { type: 'expense', id: 'e3', title: 'Pizza', amount: 2000, paidBy: 'io', shares: { io: 1000, mm: 1000 }, date: '2026-11-04', category: 'ristoranti', at: 4, by: 'io' },
    ]
    const rep = groupReport(groupState(records, 'io'), 'io')
    expect(rep.categories.map((c) => [c.label, c.emoji, c.amount])).toEqual([
      ['Cane', '🐶', 8000],
      ['Ristoranti', '🍕', 2000],
    ])
  })
})

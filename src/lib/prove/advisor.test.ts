import { describe, expect, it } from 'vitest'
import { catId, data, monthly } from './dati'
import { moneyPlan } from '../advisor'
import { capLines, evaluatePlan, plannedIncome, proposeBudgets, savingTarget } from '../budgetPlan'

// Il ragionamento senza AI: la strada da seguire, dove risparmiare, cosa succede se.

const accounts = (conto: number, fondo: number) => [
  { id: 'conto', name: 'Conto', kind: 'conto' as const, emoji: '', initialBalance: conto, order: 1, createdAt: '2020-01-01' },
  { id: 'fondo', name: 'Fondo', kind: 'salvadanaio' as const, emoji: '', initialBalance: fondo, order: 2, isEmergency: true, target: 600000, createdAt: '2020-01-01' },
]

const life = (income = 200000, expense = 100000) => [...monthly(3, { amount: income, kind: 'entrata', categoryId: catId('Stipendio') }), ...monthly(3, { amount: expense, categoryId: catId('Spesa') })]

describe('la strada da seguire', () => {
  it('senza entrate chiede prima di tutto quelle', () => {
    expect(moneyPlan(data()).next?.kind).toBe('entrate')
  })

  it('chi spende più di quanto entra deve prima fermare la perdita', () => {
    const p = moneyPlan(data({ accounts: accounts(0, 0), transactions: life(100000, 130000) }))
    expect(p.next?.kind).toBe('perdita')
    expect(p.next?.gap).toBe(30000)
  })

  it('senza un mese di spese da parte, parte da lì', () => {
    const p = moneyPlan(data({ accounts: accounts(0, 0), transactions: life() }))
    expect(p.next?.kind).toBe('cuscinetto')
    expect(p.next?.months).toBe(1)
  })

  it('con le basi a posto dice di tenere il ritmo, senza spingere a investire', () => {
    const p = moneyPlan(data({ accounts: accounts(0, 600000), transactions: life() }))
    expect(p.next?.kind).toBe('ritmo')
    expect(p.next?.title).not.toMatch(/invest/i)
    expect(p.next?.monthly).toBe(100000)
  })

  it('le date si sommano un passo dopo l’altro', () => {
    const p = moneyPlan(data({ accounts: accounts(0, 0), transactions: life() }))
    const [a, b] = p.steps.filter((s) => s.until)
    expect(a.until! < b.until!).toBe(true)
  })
})

describe('controlli del budget sulle cifre dell’AI', () => {
  it('se sfora taglia prima i desideri, non la spesa da mangiare', () => {
    const d = data()
    const lines = [
      { categoryId: catId('Casa e affitto'), amount: 60000, usual: 60000, fixed: 60000, reason: '' },
      { categoryId: catId('Spesa'), amount: 23000, usual: 25000, fixed: 0, reason: '' },
      { categoryId: catId('Ristoranti'), amount: 90000, usual: 18000, fixed: 0, reason: '' },
    ]
    expect(capLines(d, lines, 135000)).toBe(true)
    expect(lines.reduce((s, l) => s + l.amount, 0)).toBe(135000)
    expect(lines[0].amount).toBe(60000)
    expect(lines[1].amount).toBe(23000)
    expect(lines[2].amount).toBe(52000)
  })

  it('se non sfora non tocca niente', () => {
    const lines = [{ categoryId: catId('Spesa'), amount: 23000, usual: 25000, fixed: 0, reason: '' }]
    expect(capLines(data(), lines, 135000)).toBe(false)
    expect(lines[0].amount).toBe(23000)
  })

  it('si rifanno sulle cifre nuove, non su quelle automatiche', () => {
    const d = data({ transactions: [...life(200000, 100000)], accounts: accounts(0, 100000) })
    const auto = proposeBudgets(d)
    const lines = [{ categoryId: catId('Spesa'), amount: 50000, usual: 100000, fixed: 0, reason: '' }]
    const r = evaluatePlan(d, lines, plannedIncome(d), savingTarget(d))
    expect(r.saving).toBe(150000)
    expect(r.shares.needs).toBe(0.25)
    expect(r.saving).not.toBe(auto.saving)
  })
})

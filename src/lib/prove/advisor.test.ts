import { describe, expect, it } from 'vitest'
import { catId, data, debt, monthly, recurring, tx } from './dati'
import { moneyPlan } from '../advisor'
import { debtStatus, payoff } from '../finance'
import { addDays, today } from '../dates'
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

  it('un debito caro viene prima del fondo completo, uno leggero dopo', () => {
    const p = moneyPlan(data({ accounts: accounts(0, 100000), transactions: life(), debts: [debt({ id: 'caro', initialBalance: 200000, rate: 12, monthly: 0 }), debt({ id: 'leggero', initialBalance: 200000, rate: 5, monthly: 0 })] }))
    expect(p.steps.filter((s) => !s.done).map((s) => s.kind)).toEqual(['debito-caro', 'fondo', 'debito', 'ritmo'])
  })

  it('un debito sotto il 4% non si anticipa', () => {
    const p = moneyPlan(data({ accounts: accounts(0, 600000), transactions: life(), debts: [debt({ initialBalance: 5000000, rate: 2, monthly: 30000 })] }))
    expect(p.steps.some((s) => s.kind === 'debito' || s.kind === 'debito-caro')).toBe(false)
  })

  it('quando un debito finisce, la sua rata si libera per il passo dopo', () => {
    const d = data({
      accounts: accounts(0, 100000),
      transactions: life(200000, 150000),
      recurring: [recurring({ amount: 50000, debtId: 'caro' })],
      debts: [debt({ id: 'caro', initialBalance: 100000, rate: 12, monthly: 50000 })],
    })
    const p = moneyPlan(d)
    const fondo = p.steps.find((s) => s.kind === 'fondo')!
    expect(fondo.monthly).toBe(100000)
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

describe('debiti con gli interessi veri', () => {
  it('ogni rata paga prima gli interessi, non tutto il debito', () => {
    const d0 = debt({ id: 'd', initialBalance: 1000000, rate: 12, monthly: 50000, createdAt: `${addDays(today(), -31)}T00:00:00Z` })
    const s = debtStatus(data({ debts: [d0], transactions: [tx({ amount: 50000, date: today(), debtId: 'd' })] }), d0)
    expect(s.interestPaid).toBeGreaterThan(9000)
    expect(s.balance).toBeGreaterThan(1000000 - 50000)
    expect(s.principalPaid).toBeLessThan(50000)
  })

  it('senza interessi tutta la rata abbassa il debito', () => {
    const d0 = debt({ id: 'd', initialBalance: 100000, rate: 0, monthly: 10000, createdAt: `${addDays(today(), -31)}T00:00:00Z` })
    expect(debtStatus(data({ debts: [d0], transactions: [tx({ amount: 10000, date: today(), debtId: 'd' })] }), d0).balance).toBe(90000)
  })

  it('il residuo corretto a mano riparte da quella data', () => {
    const d0 = debt({ id: 'd', initialBalance: 80000, balanceAt: today(), rate: 0, monthly: 10000 })
    const s = debtStatus(data({ debts: [d0], transactions: [tx({ amount: 10000, date: addDays(today(), -40), debtId: 'd' })] }), d0)
    expect(s.balance).toBe(80000)
  })

  it('una rata troppo bassa non finisce mai', () => {
    expect(payoff(1000000, 24, 15000).months).toBeNull()
    expect(payoff(1000000, 12, 100000).months).toBe(11)
    expect(payoff(0, 12, 100000).months).toBe(0)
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

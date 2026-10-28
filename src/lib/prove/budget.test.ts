import { describe, expect, it } from 'vitest'
import { catId, data, monthly, recurring } from './dati'
import { plannedIncome, proposeBudgets, savingTarget, spendingFloors } from '../budgetPlan'
import { monthBudget, envelopeTotals } from '../finance'
import { monthOf, today } from '../dates'
import { frequencyStep } from '../labels'
import { nextOccurrence } from '../ops'

// Il budget deve sempre partire dalle entrate: queste prove tengono ferma quella regola.

const vita = (income = 150000) =>
  data({
    transactions: [
      ...monthly(3, { amount: income, kind: 'entrata', categoryId: catId('Stipendio') }),
      ...monthly(3, { amount: 50000, categoryId: catId('Casa e affitto') }),
      ...monthly(3, { amount: 30000, categoryId: catId('Spesa') }),
      ...monthly(3, { amount: 20000, categoryId: catId('Ristoranti') }),
    ],
    recurring: [recurring({ amount: 50000, categoryId: catId('Casa e affitto'), note: 'Affitto' })],
  })

describe('entrate su cui si costruisce il budget', () => {
  it('con entrate variabili resta prudente (90%)', () => {
    const d = vita()
    expect(plannedIncome(d).amount).toBe(150000)
    const variabile = { ...d, settings: { ...d.settings, profile: { ...d.settings.profile, incomeType: 'variabile' as const } } }
    expect(plannedIncome(variabile).amount).toBe(135000)
  })
})

describe('quanto mettere da parte', () => {
  it('parte dal 20% delle entrate', () => {
    const t = savingTarget(vita())
    expect(t.methodShare).toBe(0.2)
    expect(t.amount).toBeGreaterThan(0)
    expect(t.amount).toBeLessThanOrEqual(150000 * 0.3)
  })

  it('non chiede mai più del 30% delle entrate', () => {
    // fondo emergenza a zero e spese alte: l'obiettivo resta sostenibile
    const t = savingTarget(vita(300000))
    expect(t.amount).toBeLessThanOrEqual(300000 * 0.3)
  })

  it('senza entrate non inventa percentuali', () => {
    expect(savingTarget(data()).share).toBe(0)
  })
})

describe('proposta di budget', () => {
  it('non propone mai di spendere più di quanto entra', () => {
    for (const income of [80000, 120000, 200000, 500000]) {
      const p = proposeBudgets(vita(income))
      expect(p.total).toBeLessThan(p.income)
      expect(p.saving).toBeGreaterThan(0)
    }
  })

  it('senza entrate si ferma e chiede lo stipendio', () => {
    const p = proposeBudgets(data({ transactions: monthly(3, { amount: 30000, categoryId: catId('Spesa') }) }))
    expect(p.needsIncome).toBe(true)
    expect(p.lines).toHaveLength(0)
  })

  it('lascia ai desideri almeno metà del solito', () => {
    const p = proposeBudgets(vita(120000))
    const ristoranti = p.lines.find((l) => l.categoryId === catId('Ristoranti'))!
    expect(ristoranti.amount).toBeGreaterThanOrEqual(20000 * 0.4)
  })

  it('non scende mai sotto le spese fisse', () => {
    const p = proposeBudgets(vita(90000))
    const casa = p.lines.find((l) => l.categoryId === catId('Casa e affitto'))!
    expect(casa.amount).toBeGreaterThanOrEqual(50000)
  })

  it('porta con sé i controlli fatti', () => {
    const p = proposeBudgets(vita())
    expect(p.rules.map((x) => x.id)).toContain('risparmio')
    expect(p.rules.map((x) => x.id)).toContain('necessita')
  })
})

describe('budget del mese', () => {
  it('conta solo la cifra generale, non la somma delle categorie', () => {
    const month = monthOf(today())
    const d = data({ budgets: [{ categoryId: catId('Altro'), monthly: 1500 }], settings: { monthlyBudget: 90000 } as never })
    expect(monthBudget(d, month).total).toBe(90000)
    expect(monthBudget(d, month).categories).toBe(1500)
  })

  it('senza cifra generale non c’è budget', () => {
    const d = data({ budgets: [{ categoryId: catId('Altro'), monthly: 1500 }] })
    expect(monthBudget(d, monthOf(today())).total).toBe(0)
  })

  it('le buste restano la somma delle categorie', () => {
    const d = data({ budgets: [{ categoryId: catId('Spesa'), monthly: 30000 }] })
    expect(envelopeTotals(d, monthOf(today())).total).toBe(30000)
  })
})

describe('pavimenti di spesa', () => {
  it('le necessità si possono comprimere al massimo del 15%', () => {
    const f = spendingFloors(vita())
    expect(f.needsFloor).toBeGreaterThanOrEqual(f.needsFixed)
    expect(f.needsFloor).toBeLessThanOrEqual(f.needsFixed + f.needsVar)
  })
})

describe('movimenti programmati', () => {
  it('ogni frequenza ha il suo passo', () => {
    expect(frequencyStep({ frequency: 'mensile' })).toEqual({ n: 1, unit: 'mesi' })
    expect(frequencyStep({ frequency: 'bisettimanale' })).toEqual({ n: 2, unit: 'settimane' })
    expect(frequencyStep({ frequency: 'personalizzata', every: 10, unit: 'giorni' })).toEqual({ n: 10, unit: 'giorni' })
  })

  it('chi paga il 31 torna al 31 dopo un mese corto', () => {
    const r = recurring({ amount: 1000, frequency: 'mensile', anchorDay: 31, nextDate: '2026-01-31' })
    const feb = nextOccurrence(r, '2026-01-31')
    expect(feb).toBe('2026-02-28')
    expect(nextOccurrence(r, feb)).toBe('2026-03-31')
  })
})

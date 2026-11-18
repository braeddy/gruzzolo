import { describe, expect, it } from 'vitest'
import { catId, conto, data, monthly, recurring, tx } from './dati'
import { plannedIncome, proposeBudgets, savingTarget, spendingFloors } from '../budgetPlan'
import { budgetMode, emergency, monthBudget, monthSpending, envelopeTotals, safeToSpend, spendingLimit, spentUntil, split503020 } from '../finance'
import { monthOf, shiftMonth, today } from '../dates'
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

  // vita(): fondo emergenza vuoto, quindi senza metodo la quota sale per riempirlo
  const metodo = (method: 'nessuno' | '50-30-20' | 'paga-prima-te', payFirstPct = 20) => {
    const d = vita(210000)
    return { ...d, settings: { ...d.settings, method, payFirstPct } }
  }

  it('con il 50/30/20 si mette da parte il 20%, anche se il fondo emergenza è vuoto: il budget è l’80%', () => {
    const d = metodo('50-30-20')
    expect(savingTarget(d).amount).toBe(42000)
    expect(spendingLimit(d)).toEqual({ amount: 168000, chosen: false })
  })

  it('con «paga prima te stesso» vale la percentuale scelta', () => {
    const d = metodo('paga-prima-te', 30)
    expect(savingTarget(d).amount).toBe(63000)
    expect(spendingLimit(d)?.amount).toBe(147000)
  })

  it('senza metodo la quota sale per completare il fondo emergenza', () => {
    expect(savingTarget(metodo('nessuno')).amount).toBeGreaterThan(42000)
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

describe('quanto si può spendere: il budget, mai le entrate', () => {
  const now = monthOf(today())
  const first = `${now}-01`

  it('il budget scelto dall’utente vince su quello consigliato', () => {
    expect(spendingLimit({ ...vita(), settings: { ...vita().settings, monthlyBudget: 90000 } })).toEqual({ amount: 90000, chosen: true })
  })

  it('senza un budget scelto consiglia le entrate meno la quota da mettere da parte', () => {
    const d = vita()
    const limit = spendingLimit(d)!
    expect(limit.chosen).toBe(false)
    expect(limit.amount).toBe(150000 - savingTarget(d).amount)
    expect(limit.amount).toBeLessThanOrEqual(150000 * 0.8)
  })

  it('con pochi movimenti segnati il budget consigliato resta quello delle entrate, non quello delle poche spese', () => {
    const d = data({ transactions: [...monthly(2, { amount: 200000, kind: 'entrata' }), ...monthly(2, { amount: 500, categoryId: catId('Bar e caffè') })] })
    expect(spendingLimit(d)!.amount).toBeGreaterThanOrEqual(200000 * 0.7)
  })

  it('con il metodo delle buste il budget è la somma delle buste', () => {
    const d = data({ budgets: [{ categoryId: catId('Spesa'), monthly: 30000 }, { categoryId: catId('Ristoranti'), monthly: 10000 }], settings: { method: 'buste' } as never })
    expect(spendingLimit(d)).toEqual({ amount: 40000, chosen: true })
    // con un altro metodo le categorie restano limiti a parte
    expect(spendingLimit({ ...d, settings: { ...d.settings, method: '50-30-20' } })).toBeNull()
  })

  it('senza entrate note non si inventa un budget', () => {
    expect(spendingLimit(data())).toBeNull()
    expect(monthSpending(data(), now).limit).toBeNull()
  })

  it('speso + spese fisse da pagare + quello che resta fa il budget, al centesimo', () => {
    const d = data({
      transactions: [tx({ amount: 4017, date: first, categoryId: catId('Spesa') }), tx({ amount: 2533, date: first, categoryId: catId('Ristoranti') })],
      recurring: [recurring({ amount: 55050, nextDate: today() })],
      settings: { monthlyBudget: 115050 } as never,
    })
    const s = monthSpending(d, now)
    expect(s.flow.expense + s.flow.fixedToCome + s.free).toBe(115050)
    expect(s.free).toBe(115050 - 4017 - 2533 - 55050)
    expect(s.forecastFree).toBe(s.free - s.flow.pace * (s.flow.days - s.flow.day))
  })

  it('oltre il budget lo dice, e non propone cifre al giorno negative', () => {
    const d = data({ transactions: [tx({ amount: 120000, date: first, categoryId: catId('Spesa') })], settings: { monthlyBudget: 100000 } as never })
    const s = monthSpending(d, now)
    expect(s.free).toBe(-20000)
    expect(s.perDay).toBe(0)
  })

  it('i soldi messi da parte e quelli anticipati agli amici non toccano il budget', () => {
    const accounts = [conto, { id: 'grp', name: 'Casa', kind: 'gruppo' as const, emoji: '', initialBalance: 0, order: 2, createdAt: '2020-01-01' }, { id: 'pot', name: 'Fondo', kind: 'salvadanaio' as const, emoji: '', initialBalance: 0, order: 3, createdAt: '2020-01-01' }]
    const base = [tx({ amount: 2500, date: first, categoryId: catId('Ristoranti') })]
    const settings = { monthlyBudget: 100000 } as never
    const prima = monthSpending(data({ accounts, transactions: base, settings }), now)
    const dopo = monthSpending(
      data({ accounts, settings, transactions: [...base, tx({ amount: 7500, date: first, kind: 'trasferimento', toAccountId: 'grp' }), tx({ amount: 10000, date: first, kind: 'trasferimento', toAccountId: 'pot' })] }),
      now,
    )
    expect(dopo.free).toBe(prima.free)
    expect(dopo.free).toBe(97500)
  })

  it('i mesi passati si misurano solo su un budget scelto: quello consigliato oggi allora non valeva', () => {
    const past = shiftMonth(now, -1)
    expect(monthSpending(vita(), past).limit).toBeNull()
    expect(monthSpending({ ...vita(), settings: { ...vita().settings, monthlyBudget: 90000 } }, past).limit).toEqual({ amount: 90000, chosen: true })
  })

  it('da mettere da parte è quello che entra oltre il budget', () => {
    const transactions = [tx({ amount: 160000, date: first, kind: 'entrata' })]
    expect(monthSpending(data({ transactions, settings: { monthlyBudget: 115000 } as never }), now).toSetAside).toBe(45000)
    // un budget più alto delle entrate non lascia niente: non si scrive una cifra negativa
    expect(monthSpending(data({ transactions, settings: { monthlyBudget: 200000 } as never }), now).toSetAside).toBe(0)
  })

  it('il margine per una spesa non va mai oltre il budget, anche se le entrate lo permetterebbero', () => {
    const d = data({ transactions: [...monthly(3, { amount: 200000, kind: 'entrata' }), ...monthly(3, { amount: 80000, categoryId: catId('Spesa') })], settings: { monthlyBudget: 90000 } as never })
    const s = safeToSpend(d)
    expect(s.amount).toBe(90000 - s.flow.expense - s.flow.fixedToCome - s.variableRest)
    expect(s.amount).toBeLessThan(s.room - s.variableRest - s.cushion)
  })
})

describe('la proposta e il budget consigliato sono la stessa cifra', () => {
  it('per ogni livello di entrate il tetto proposto è quello del riquadro del mese', () => {
    for (const income of [60000, 80000, 90000, 120000, 150000, 200000, 500000]) {
      const d = vita(income)
      const p = proposeBudgets(d)
      expect(p.total).toBe(spendingLimit(d)!.amount)
      expect(p.saving).toBe(p.income - p.total)
      expect(p.lines.reduce((s, l) => s + l.amount, 0) + p.margin).toBe(p.total)
    }
  })

  it('chi spende poco non si ritrova il budget tagliato sulle sue abitudini: il resto rimane libero', () => {
    const p = proposeBudgets(vita(500000))
    expect(p.margin).toBeGreaterThan(0)
    expect(p.total).toBeGreaterThan(100000)
    expect(p.note).toContain('liberi')
  })

  it('senza spese registrate la proposta si può applicare lo stesso', () => {
    const d = data({ settings: { profile: { declaredIncome: 160000 } } as never })
    const p = proposeBudgets(d)
    expect(p.lines).toHaveLength(0)
    expect(p.total).toBe(spendingLimit(d)!.amount)
    expect(p.total).toBeGreaterThan(0)
  })

  it('riportando le spese sotto il tetto ai desideri resta comunque metà del solito', () => {
    for (const income of [90000, 100000, 120000, 130000]) {
      const p = proposeBudgets(vita(income))
      const ristoranti = p.lines.find((l) => l.categoryId === catId('Ristoranti'))!
      expect(ristoranti.amount).toBeGreaterThanOrEqual(9500)
    }
  })
})

describe('usare l’app solo per vedere le spese', () => {
  const con = (d: ReturnType<typeof vita>, settings: Partial<ReturnType<typeof vita>['settings']>) => ({ ...d, settings: { ...d.settings, ...settings } })

  it('senza budget non c’è nessun tetto, anche se le entrate si conoscono', () => {
    const d = con(vita(), { budgetMode: 'nessuno', monthlyBudget: 120000 })
    expect(spendingLimit(d)).toBeNull()
    expect(monthSpending(d, monthOf(today())).limit).toBeNull()
    // la cifra scritta prima resta da parte: tornando a «Lo scrivo io» si ritrova
    expect(monthBudget(d, monthOf(today())).total).toBe(0)
  })

  it('chi usava l’app prima tiene quello che aveva', () => {
    expect(budgetMode(con(vita(), { budgetMode: null, monthlyBudget: 120000 }))).toBe('scelto')
    expect(budgetMode(con(vita(), { budgetMode: null, monthlyBudget: null }))).toBe('consigliato')
    expect(spendingLimit(con(vita(), { budgetMode: null, monthlyBudget: null }))?.chosen).toBe(false)
  })

  it('«Lo scrivo io» senza una cifra non usa quello consigliato', () => {
    expect(spendingLimit(con(vita(), { budgetMode: 'scelto', monthlyBudget: null }))).toBeNull()
    expect(spendingLimit(con(vita(), { budgetMode: 'scelto', monthlyBudget: 90000 }))).toEqual({ amount: 90000, chosen: true })
  })

  it('il confronto con il mese prima conta solo fino allo stesso giorno', () => {
    const prev = shiftMonth(monthOf(today()), -1)
    const d = data({ transactions: [tx({ amount: 1000, date: `${prev}-03` }), tx({ amount: 2000, date: `${prev}-10` }), tx({ amount: 500, date: `${prev}-10`, kind: 'entrata' })] })
    expect(spentUntil(d, prev, 9)).toBe(1000)
    expect(spentUntil(d, prev, 10)).toBe(3000)
    // un mese più corto: il giorno 31 vale fino all'ultimo
    expect(spentUntil(d, prev, 31)).toBe(3000)
  })
})

describe('50/30/20', () => {
  const now = monthOf(today())
  const first = `${now}-01`
  const past = shiftMonth(now, -1)

  it('a mese in corso quello che non hai ancora speso non è risparmiato', () => {
    const d = data({ transactions: [tx({ amount: 160000, date: first, kind: 'entrata' }), tx({ amount: 20000, date: first, categoryId: catId('Spesa') })] })
    expect(split503020(d, now).saved).toBe(0)
    const conVersamento = data({ transactions: [...d.transactions, tx({ amount: 10000, date: first, kind: 'trasferimento', toAccountId: 'risparmi' })] })
    expect(split503020(conVersamento, now).saved).toBe(10000)
  })

  it('a mese finito il risparmio è quello che non hai speso', () => {
    const d = data({ transactions: [tx({ amount: 160000, date: `${past}-01`, kind: 'entrata' }), tx({ amount: 60000, date: `${past}-02`, categoryId: catId('Spesa') })] })
    expect(split503020(d, past).saved).toBe(100000)
  })
})

describe('fondo emergenza', () => {
  it('se l’utente ha scritto un obiettivo sul salvadanaio del fondo, vale quello ovunque', () => {
    const fondo = { id: 'fondo', name: 'Fondo', kind: 'salvadanaio' as const, emoji: '', initialBalance: 130000, target: 600000, isEmergency: true, order: 2, createdAt: '2020-01-01T00:00:00.000Z' }
    const d = { ...vita(), accounts: [conto, fondo] }
    const em = emergency(d)
    expect(em.target).toBe(600000)
    expect(em.ok).toBe(false)
    expect(em.targetMonths).toBe(6)
    expect(emergency({ ...d, accounts: [conto, { ...fondo, initialBalance: 600000 }] }).ok).toBe(true)
  })

  it('senza un obiettivo scritto è calcolato sulle spese', () => {
    const em = emergency(vita())
    expect(em.target).toBe(100000 * 6)
    expect(em.targetMonths).toBe(6)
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

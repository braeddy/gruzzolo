import { describe, expect, it } from 'vitest'
import { catId, conto, data, debt, monthly, recurring, tx } from './dati'
import { affordability, balances, debtStatus, debtTotals, emergency, monthFlow, monthTotals, safeToSpend, setAside, typical } from '../finance'
import { addDays, daysInMonth, monthOf, shiftMonth, today } from '../dates'

// Prove sui calcoli: se un numero cambia senza volerlo, qui si rompe subito qualcosa.

describe('saldi', () => {
  it('toglie le uscite e somma le entrate', () => {
    const d = data({ transactions: [tx({ amount: 20000, date: today() }), tx({ amount: 50000, date: today(), kind: 'entrata' })] })
    expect(balances(d).get('conto')).toBe(100000 - 20000 + 50000)
  })

  it('un trasferimento sposta i soldi da un conto all’altro', () => {
    const d = data({ transactions: [tx({ amount: 30000, date: today(), kind: 'trasferimento', toAccountId: 'risparmi' })] })
    const bal = balances(d)
    expect(bal.get('conto')).toBe(70000)
    expect(bal.get('risparmi')).toBe(30000)
    expect(setAside(d)).toBe(30000)
  })
})

describe('il mese: entrate contro uscite', () => {
  const now = monthOf(today())
  const first = `${now}-01`

  it('quello che resta è entrate meno uscite meno quello che è stato messo da parte', () => {
    const f = monthFlow(
      data({
        transactions: [
          tx({ amount: 150000, date: first, kind: 'entrata', categoryId: catId('Stipendio') }),
          tx({ amount: 40000, date: first, categoryId: catId('Spesa') }),
          tx({ amount: 20000, date: first, kind: 'trasferimento', toAccountId: 'risparmi' }),
        ],
      }),
      now,
    )
    expect(f.income).toBe(150000)
    expect(f.expense).toBe(40000)
    expect(f.saved).toBe(20000)
    expect(f.left).toBe(90000)
    expect(f.share).toBeCloseTo(40000 / 150000)
    expect(f.estimated).toBe(false)
  })

  it('non guarda mai il saldo dei conti: se il saldo è sballato il mese non cambia', () => {
    const transactions = [tx({ amount: 150000, date: first, kind: 'entrata' }), tx({ amount: 40000, date: first, categoryId: catId('Spesa') })]
    const a = monthFlow(data({ transactions }), now)
    const b = monthFlow(data({ transactions, accounts: [{ ...conto, initialBalance: -999999 }] }), now)
    expect(b.left).toBe(a.left)
    expect(b.room).toBe(a.room)
    expect(safeToSpend(data({ transactions, accounts: [{ ...conto, initialBalance: -999999 }] })).amount).toBe(safeToSpend(data({ transactions })).amount)
  })

  it('prima dello stipendio usa quanto entra di solito, e lo dice', () => {
    const f = monthFlow(data({ transactions: [...monthly(3, { amount: 180000, kind: 'entrata', categoryId: catId('Stipendio') }), tx({ amount: 5000, date: first, categoryId: catId('Spesa') })] }), now)
    expect(f.estimated).toBe(true)
    expect(f.received).toBe(0)
    expect(f.income).toBe(180000)
    expect(f.left).toBe(175000)
  })

  it('uno stipendio programmato per oggi o dopo conta come entrata in arrivo, senza stime', () => {
    const f = monthFlow(data({ recurring: [recurring({ amount: 120000, kind: 'entrata', nextDate: today() })] }), now)
    expect(f.expectedIncome).toBe(120000)
    expect(f.income).toBe(120000)
    expect(f.estimated).toBe(false)
  })

  it('un rimborso piccolo non si scambia per lo stipendio', () => {
    const f = monthFlow(data({ transactions: [...monthly(3, { amount: 180000, kind: 'entrata' }), tx({ amount: 2000, date: first, kind: 'entrata' })] }), now)
    expect(f.estimated).toBe(true)
    expect(f.income).toBe(180000)
  })

  it('le spese fisse ancora da pagare abbassano quello che si può spendere', () => {
    const f = monthFlow(data({ transactions: [tx({ amount: 150000, date: first, kind: 'entrata' })], recurring: [recurring({ amount: 60000, nextDate: today() })] }), now)
    expect(f.left).toBe(150000)
    expect(f.fixedToCome).toBe(60000)
    expect(f.room).toBe(90000)
    expect(f.perDay).toBe(Math.round(90000 / f.daysLeft))
  })

  it('i versamenti automatici in un salvadanaio contano come già messi da parte', () => {
    const f = monthFlow(data({ transactions: [tx({ amount: 150000, date: first, kind: 'entrata' })], recurring: [recurring({ amount: 10000, kind: 'trasferimento', toAccountId: 'risparmi', nextDate: today() })] }), now)
    expect(f.savedToCome).toBe(10000)
    expect(f.room).toBe(140000)
  })

  it('una spesa grossa una tantum non fa esplodere la previsione', () => {
    const base = [...monthly(3, { amount: 150000, kind: 'entrata' }), ...monthly(3, { amount: 60000, categoryId: catId('Spesa') })]
    const senza = monthFlow(data({ transactions: base }), now)
    const con = monthFlow(data({ transactions: [...base, tx({ amount: 80000, date: first, categoryId: catId('Shopping') })] }), now)
    expect(con.pace).toBe(senza.pace)
    expect(con.forecastExpense - senza.forecastExpense).toBe(80000)
  })

  it('un mese passato racconta solo quello che è successo', () => {
    const past = shiftMonth(now, -1)
    const f = monthFlow(data({ transactions: [tx({ amount: 90000, date: `${past}-03`, kind: 'entrata' }), tx({ amount: 100000, date: `${past}-04`, categoryId: catId('Spesa') })], recurring: [recurring({ amount: 50000, nextDate: today() })] }), past)
    expect(f.current).toBe(false)
    expect(f.income).toBe(90000)
    expect(f.left).toBe(-10000)
    expect(f.fixedToCome).toBe(0)
    expect(f.day).toBe(daysInMonth(past))
    expect(f.daysLeft).toBe(0)
  })

  it('senza nessun dato non inventa niente', () => {
    const f = monthFlow(data(), now)
    expect(f.income).toBe(0)
    expect(f.expense).toBe(0)
    expect(f.estimated).toBe(false)
  })

  it('il margine per una spesa toglie anche le spese di ogni giorno e un cuscinetto', () => {
    const d = data({ transactions: [...monthly(3, { amount: 200000, kind: 'entrata' }), ...monthly(3, { amount: 80000, categoryId: catId('Spesa') })] })
    const s = safeToSpend(d)
    expect(s.cushion).toBe(8000)
    expect(s.amount).toBe(s.room - s.variableRest - s.cushion)
    expect(s.until.slice(0, 7)).toBe(now)
    expect(addDays(s.until, 1).slice(0, 7)).not.toBe(now)
  })
})

describe('mese tipico', () => {
  it('fa la media degli ultimi mesi chiusi, non del mese in corso', () => {
    const d = data({
      transactions: [
        ...monthly(3, { amount: 120000, kind: 'entrata', categoryId: catId('Stipendio') }),
        ...monthly(3, { amount: 60000, categoryId: catId('Spesa') }),
        tx({ amount: 999900, date: `${monthOf(today())}-01`, categoryId: catId('Shopping') }),
      ],
    })
    const t = typical(d)
    expect(t.income).toBe(120000)
    expect(t.expense).toBe(60000)
    expect(t.surplus).toBe(60000)
  })

  it('senza storico usa quello che hai dichiarato nel profilo', () => {
    const d = data({ settings: { profile: { declaredIncome: 150000, declaredExpenses: 90000 } } as never })
    const t = typical(d)
    expect(t.income).toBe(150000)
    expect(t.expense).toBe(90000)
    expect(t.source).toBe('dichiarato')
  })
})

describe('fondo emergenza', () => {
  it('conta i mesi di spese coperti', () => {
    const d = data({
      accounts: [
        { id: 'conto', name: 'Conto', kind: 'conto', emoji: '', initialBalance: 0, order: 1, createdAt: '2020-01-01' },
        { id: 'fondo', name: 'Fondo', kind: 'salvadanaio', emoji: '', initialBalance: 300000, order: 2, isEmergency: true, createdAt: '2020-01-01' },
      ],
      transactions: monthly(3, { amount: 100000, categoryId: catId('Spesa') }),
    })
    const em = emergency(d)
    expect(em.fund).toBe(300000)
    expect(em.months).toBe(3)
    expect(em.ok).toBe(false)
  })
})

describe('debiti', () => {
  it('il residuo è il debito meno le rate registrate', () => {
    const dd = debt({ id: 'd1', initialBalance: 100000, monthly: 10000 })
    const d = data({ debts: [dd], transactions: [tx({ amount: 10000, date: today(), debtId: 'd1' }), tx({ amount: 10000, date: today(), debtId: 'd1' })] })
    const s = debtStatus(d, dd)
    expect(s.paid).toBe(20000)
    expect(s.balance).toBe(80000)
    expect(s.progress).toBeCloseTo(0.2)
  })

  it('con il tasso calcola interessi e mesi che mancano', () => {
    const dd = debt({ id: 'd1', initialBalance: 1000000, rate: 12, monthly: 100000 })
    const s = debtStatus(data({ debts: [dd] }), dd)
    expect(s.monthlyInterest).toBe(10000)
    expect(s.monthsLeft).toBe(11)
    expect(s.stuck).toBe(false)
  })

  it('segnala la rata che non copre nemmeno gli interessi', () => {
    const dd = debt({ id: 'd1', initialBalance: 1000000, rate: 24, monthly: 15000 })
    const s = debtStatus(data({ debts: [dd] }), dd)
    expect(s.stuck).toBe(true)
    expect(s.monthsLeft).toBe(null)
  })

  it('il totale mette per primo il debito più caro', () => {
    const caro = debt({ id: 'caro', initialBalance: 100000, rate: 15, monthly: 10000 })
    const grosso = debt({ id: 'grosso', initialBalance: 900000, rate: 2, monthly: 20000 })
    const t = debtTotals(data({ debts: [grosso, caro] }))
    expect(t.balance).toBe(1000000)
    expect(t.monthly).toBe(30000)
    expect(t.worst?.debt.id).toBe('caro')
  })
})

describe('posso permettermelo', () => {
  const ricco = () =>
    data({
      transactions: [...monthly(3, { amount: 200000, kind: 'entrata', categoryId: catId('Stipendio') }), ...monthly(3, { amount: 80000, categoryId: catId('Spesa') })],
      accounts: [
        { id: 'conto', name: 'Conto', kind: 'conto', emoji: '', initialBalance: 500000, order: 1, createdAt: '2020-01-01' },
        { id: 'fondo', name: 'Fondo', kind: 'salvadanaio', emoji: '', initialBalance: 800000, order: 2, isEmergency: true, createdAt: '2020-01-01' },
      ],
    })

  it('dice di sì a una spesa piccola per chi ha margine', () => {
    expect(affordability(ricco(), { item: 'Scarpe', price: 8000, need: 'desiderio' }).verdict).toBe('si')
  })

  it('dice di no a una spesa più grande di quello che hai', () => {
    expect(affordability(ricco(), { item: 'Auto', price: 2000000, need: 'desiderio' }).verdict).toBe('no')
  })

  it('un debito caro rende più prudente il verdetto', () => {
    const d = { ...ricco(), debts: [debt({ id: 'd1', initialBalance: 500000, rate: 12, monthly: 20000 })] }
    expect(affordability(d, { item: 'Scarpe', price: 8000, need: 'desiderio' }).verdict).toBe('si_ma')
  })
})

describe('spese fisse', () => {
  it('un ricorrente annuale pesa un dodicesimo al mese', () => {
    const d = data({ recurring: [recurring({ amount: 120000, frequency: 'annuale', categoryId: catId('Tasse e assicurazioni') })] })
    expect(typical(d).fixed).toBe(10000)
  })
})

describe('totali del mese', () => {
  it('non conta trasferimenti e vecchi investimenti come spesa', () => {
    const month = monthOf(today())
    const d = data({
      transactions: [
        tx({ amount: 5000, date: `${month}-02`, categoryId: catId('Spesa') }),
        tx({ amount: 50000, date: `${month}-03`, kind: 'trasferimento', toAccountId: 'risparmi' }),
        tx({ amount: 20000, date: `${month}-04`, kind: 'investimento' }),
      ],
    })
    const m = monthTotals(d, month)
    expect(m.expense).toBe(5000)
    // i vecchi investimenti restano soldi messi da parte in quel mese
    expect(monthFlow(d, month).saved).toBe(70000)
  })
})

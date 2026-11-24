import { describe, expect, it } from 'vitest'
import { catId, conto, data, monthly, recurring, tx } from './dati'
import { accountsMonth, balances, emergency, monthFlow, newestFirst, monthSpending, monthSaved, monthTotals, safeToSpend, setAside, typical } from '../finance'
import { addDays, daysInMonth, monthOf, shiftMonth, today } from '../dates'
import { eur } from '../money'
import { fixedNotices } from '../fixedReminders'
import { heroRows, pickHeroButtons } from '../../components/heroButtons'
import type { Recurring } from '../db'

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

  it('chi comincia a metà mese: i giorni prima non sono giorni senza spese', () => {
    const profile = { profile: { declaredIncome: 160000, declaredExpenses: 120000 } } as never
    const oggi = { ...conto, createdAt: new Date(`${today()}T12:00:00`).toISOString() }
    const nuovo = monthFlow(data({ accounts: [oggi], settings: profile }), now)
    const vecchio = monthFlow(data({ accounts: [conto], settings: profile }), now)
    const day = Number(today().slice(8))
    const usual = 120000 / nuovo.days
    expect(nuovo.startDay).toBe(day)
    expect(vecchio.startDay).toBe(1)
    expect(vecchio.untracked).toBe(0)
    expect(nuovo.untracked).toBe(Math.round(usual * (day - 1)))
    // il primo giorno conta quasi solo quello che si spende di solito, non i giorni in cui l'app non c'era
    expect(nuovo.pace).toBe(Math.round(usual * (1 - 1 / (nuovo.days - day + 1))))
    expect(nuovo.pace).toBeGreaterThanOrEqual(vecchio.pace)
    expect(nuovo.forecastExpense).toBe(nuovo.untracked + nuovo.pace * (nuovo.days - day))
    // anche «per restarci, X al giorno» toglie quello che probabilmente è già uscito
    const s = monthSpending(data({ accounts: [oggi], settings: { ...(profile as object), monthlyBudget: 100000 } as never }), now)
    expect(s.perDay).toBe(Math.max(0, Math.round((s.free - s.flow.untracked) / s.flow.daysLeft)))
    // un movimento segnato prima del primo conto sposta l'inizio indietro
    const conSpesa = monthFlow(data({ accounts: [oggi], transactions: [tx({ amount: 1000, date: first, categoryId: catId('Spesa') })], settings: profile }), now)
    expect(conSpesa.startDay).toBe(1)
    expect(conSpesa.untracked).toBe(0)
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

  it('il conto del riquadro si somma sempre, riga per riga, al centesimo', () => {
    const accounts = [
      conto,
      { id: 'fondo', name: 'Fondo', kind: 'salvadanaio' as const, emoji: '', initialBalance: 0, order: 2, createdAt: '2020-01-01' },
      { id: 'grp', name: 'Casa', kind: 'gruppo' as const, emoji: '', initialBalance: 0, order: 3, createdAt: '2020-01-01' },
    ]
    const f = monthFlow(
      data({
        accounts,
        transactions: [
          tx({ amount: 150033, date: first, kind: 'entrata' }),
          tx({ amount: 4017, date: first, categoryId: catId('Spesa') }),
          tx({ amount: 2099, date: first, kind: 'trasferimento', toAccountId: 'fondo' }),
          // ha pagato 100 € per il gruppo: 25 sono la sua parte, 75 glieli devono
          tx({ amount: 2500, date: first, categoryId: catId('Ristoranti') }),
          tx({ amount: 7500, date: first, kind: 'trasferimento', toAccountId: 'grp' }),
        ],
        recurring: [recurring({ amount: 55050, nextDate: today() }), recurring({ amount: 3000, kind: 'trasferimento', toAccountId: 'fondo', nextDate: today() })],
      }),
      now,
    )
    expect(f.income - f.expense - f.saved - f.savedToCome - f.advanced - f.fixedToCome).toBe(f.room)
    expect(f.expense).toBe(6517)
    expect(f.advanced).toBe(7500)
  })

  it('con gli amici: quello che anticipi esce davvero, quando te lo restituiscono rientra', () => {
    const accounts = [conto, { id: 'grp', name: 'Casa', kind: 'gruppo' as const, emoji: '', initialBalance: 0, order: 2, createdAt: '2020-01-01' }]
    const paid = [tx({ amount: 100000, date: first, kind: 'entrata' }), tx({ amount: 2500, date: first, categoryId: catId('Ristoranti') }), tx({ amount: 7500, date: first, kind: 'trasferimento', toAccountId: 'grp' })]
    // ha tirato fuori 100 €, in tutto
    expect(monthFlow(data({ accounts, transactions: paid }), now).left).toBe(100000 - 10000)
    // gli amici restituiscono i loro 75 €: la spesa vera resta 25 €
    const back = [...paid, tx({ amount: 7500, date: first, kind: 'trasferimento', accountId: 'grp', toAccountId: 'conto' })]
    expect(monthFlow(data({ accounts, transactions: back }), now).left).toBe(100000 - 2500)
  })

  it('con gli amici: se ha pagato un altro, non è ancora uscito niente; quando restituisci sì', () => {
    const accounts = [conto, { id: 'grp', name: 'Casa', kind: 'gruppo' as const, emoji: '', initialBalance: 0, order: 2, createdAt: '2020-01-01' }]
    const share = [tx({ amount: 100000, date: first, kind: 'entrata' }), tx({ amount: 2500, date: first, accountId: 'grp', categoryId: catId('Ristoranti') })]
    const f = monthFlow(data({ accounts, transactions: share }), now)
    expect(f.expense).toBe(2500)
    expect(f.left).toBe(100000)
    const repaid = [...share, tx({ amount: 2500, date: first, kind: 'trasferimento', toAccountId: 'grp' })]
    expect(monthFlow(data({ accounts, transactions: repaid }), now).left).toBe(100000 - 2500)
  })

  it('le cifre del conto si mostrano sempre al centesimo, anche sopra i 10.000 €', () => {
    expect(eur(1234567, { exact: true })).toBe('12.345,67\u00a0€')
    expect(eur(1234567)).toBe('12.346\u00a0€')
  })

  it('dice quando arriva lo stipendio', () => {
    const f = monthFlow(data({ recurring: [recurring({ amount: 120000, kind: 'entrata', nextDate: today() })] }), now)
    expect(f.expectedOn).toBe(today())
  })

  it('senza nessun dato non inventa niente', () => {
    const f = monthFlow(data(), now)
    expect(f.income).toBe(0)
    expect(f.expense).toBe(0)
    expect(f.estimated).toBe(false)
  })

  it('il margine per una spesa toglie anche le spese di ogni giorno e un cuscinetto', () => {
    // con un budget altissimo a comandare sono le entrate
    const d = data({ transactions: [...monthly(3, { amount: 200000, kind: 'entrata' }), ...monthly(3, { amount: 80000, categoryId: catId('Spesa') })], settings: { monthlyBudget: 900000 } as never })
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

  it('un mese senza entrate segnate non abbassa la media: è uno stipendio dimenticato', () => {
    const now = monthOf(today())
    const d = data({
      transactions: [
        ...monthly(2, { amount: 150000, kind: 'entrata', categoryId: catId('Stipendio') }),
        ...monthly(3, { amount: 60000, categoryId: catId('Spesa') }),
      ],
    })
    expect(monthOf(today())).toBe(now)
    expect(typical(d).income).toBe(150000)
  })

  it('con movimenti ma senza nessuna entrata segnata usa quella del profilo', () => {
    const d = data({ transactions: monthly(3, { amount: 60000, categoryId: catId('Spesa') }), settings: { profile: { declaredIncome: 140000 } } as never })
    expect(typical(d).income).toBe(140000)
  })

  it('con entrate variabili un mese a zero può essere vero: resta nella media', () => {
    const d = data({
      transactions: [...monthly(2, { amount: 150000, kind: 'entrata' }), ...monthly(3, { amount: 60000, categoryId: catId('Spesa') })],
      settings: { profile: { incomeType: 'variabile' } } as never,
    })
    expect(typical(d).income).toBe(100000)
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

describe('ordine dei movimenti', () => {
  it('nello stesso giorno l’ultimo scritto va in cima', () => {
    const list = [
      { id: 'z', date: '2026-11-20', createdAt: '2026-11-20T08:00:00.000Z' },
      { id: 'a', date: '2026-11-20', createdAt: '2026-11-20T19:30:00.000Z' },
      { id: 'm', date: '2026-11-21', createdAt: '2026-11-21T07:00:00.000Z' },
      { id: 'b', date: '2026-11-20', createdAt: '2026-11-20T12:00:00.000Z' },
    ]
    expect([...list].sort(newestFirst).map((t) => t.id)).toEqual(['m', 'a', 'b', 'z'])
  })
})

describe('avvisi delle spese fisse', () => {
  const r = (over: Partial<Recurring>): Recurring => ({ id: 'aff', kind: 'uscita', amount: 65000, accountId: 'conto', note: 'Affitto', frequency: 'mensile', nextDate: '2026-12-01', active: true, createdAt: '', ...over })
  const prefs = { on: true, before: 1, skip: [] }

  it('avvisa il giorno prima, per ogni mese, solo per le uscite attive', () => {
    const list = [r({}), r({ id: 'stip', kind: 'entrata', note: 'Stipendio' }), r({ id: 'off', active: false })]
    const n = fixedNotices(list, [], prefs, '2026-11-24', 60)
    expect(n.map((x) => [x.day, x.due])).toEqual([
      ['2026-11-30', '2026-12-01'],
      ['2026-12-31', '2027-01-01'],
    ])
    expect(n[0].title).toBe(`Domani: Affitto, ${eur(65000)}`)
  })

  it('mette insieme le spese dello stesso giorno e salta quelle tolte', () => {
    const list = [r({}), r({ id: 'net', note: 'Netflix', amount: 1299 }), r({ id: 'gym', note: 'Palestra', amount: 4000 })]
    const [first] = fixedNotices(list, [], { on: true, before: 0, skip: ['gym'] }, '2026-11-24', 10)
    expect(first.day).toBe('2026-12-01')
    expect(first.title).toBe(`Oggi: 2 spese fisse, ${eur(66299)}`)
    expect(first.body).toBe(`Affitto ${eur(65000)} · Netflix ${eur(1299)}`)
  })

  it('spento o già passato, niente avvisi', () => {
    expect(fixedNotices([r({})], [], { ...prefs, on: false }, '2026-11-24')).toEqual([])
    expect(fixedNotices([r({ nextDate: '2026-11-24' })], [], prefs, '2026-11-24', 5)).toEqual([])
  })
})

describe('pulsanti del riquadro del mese', () => {
  it('file il più possibile uguali, al massimo 3', () => {
    const shape = (n: number) => heroRows(Array.from({ length: n }, (_, i) => i)).map((r) => r.length)
    expect([1, 2, 3, 4, 5, 6].map(shape)).toEqual([[1], [2], [3], [2, 2], [3, 2], [3, 3]])
    expect(shape(0)).toEqual([])
  })

  it('senza scelta quelli di partenza, e niente nomi sconosciuti', () => {
    expect(pickHeroButtons(null)).toEqual(['budget', 'fisse', 'salvadanai'])
    expect(pickHeroButtons(['metodo', 'vecchio' as never, 'budget'])).toEqual(['metodo', 'budget'])
    expect(pickHeroButtons([])).toEqual([])
  })
})

describe('spesa pagata con il salvadanaio', () => {
  it('il salvadanaio scende, la spesa conta nel mese e il messo da parte resta quello', () => {
    const pot = { ...conto, id: 'pot', name: 'Salvadanaio', kind: 'salvadanaio' as const, emoji: '🐷', initialBalance: 0, order: 3 }
    const t = today()
    const d = data({
      accounts: [conto, pot],
      transactions: [
        tx({ amount: 2000, date: t, kind: 'trasferimento', toAccountId: 'pot' }),
        tx({ amount: 350, date: t, accountId: 'pot', categoryId: catId('Altro') }),
      ],
    })
    const bal = balances(d)
    expect(bal.get('pot')).toBe(2000 - 350)
    expect(bal.get('conto')).toBe(100000 - 2000)
    expect(monthTotals(d, monthOf(t)).expense).toBe(350)
    expect(monthSaved(d, monthOf(t)).saved).toBe(2000)
  })
})

describe('conti del mese', () => {
  it('uscite ed entrate di ogni conto nel mese, senza saldo e senza i conti dei gruppi', () => {
    const cassa = { ...conto, id: 'cassa', name: 'Contanti', kind: 'contanti' as const, order: 2 }
    const amici = { ...conto, id: 'g', name: 'Amici', kind: 'gruppo' as const, order: 9 }
    const t = today()
    const d = data({
      accounts: [conto, cassa, amici],
      transactions: [
        tx({ amount: 1000, date: t }),
        tx({ amount: 4000, date: t, accountId: 'cassa' }),
        tx({ amount: 50000, date: t, kind: 'entrata' }),
        tx({ amount: 700, date: t, accountId: 'g' }),
        tx({ amount: 9999, date: addDays(t, -40) }),
      ],
    })
    const rows = accountsMonth(d, monthOf(t)).map((r) => [r.account.id, r.out, r.in, r.count])
    expect(rows).toEqual([
      ['cassa', 4000, 0, 1],
      ['conto', 1000, 50000, 2],
    ])
  })
})

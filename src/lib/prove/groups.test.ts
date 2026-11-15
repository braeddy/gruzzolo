import { describe, expect, it, vi } from 'vitest'
import { briefOf, computeSplit, formatIban, groupState, guessGroupCategory, inviteLink, paypalLink, paypalName, reminderText, settle, splitByWeights, splitEqually, validIban } from '../groups'
import type { GroupExpense, GroupMember, GroupPayment, GroupRecord } from '../db'

// Le spese divise: se qui si sbaglia un centesimo, i conti tra amici non tornano più.

const member = (id: string, name = id, extra: Partial<GroupMember> = {}): GroupMember => ({ type: 'member', id, name, joinedAt: `2026-01-01T00:00:0${id.length}Z`, at: 1, by: 'a', ...extra })
const expense = (id: string, amount: number, paidBy: string, shares: Record<string, number>, extra: Partial<GroupExpense> = {}): GroupExpense => ({
  type: 'expense',
  id,
  title: id,
  amount,
  paidBy,
  shares,
  date: '2026-11-01',
  category: 'altro',
  at: 2,
  by: paidBy,
  ...extra,
})
const payment = (id: string, from: string, to: string, amount: number, extra: Partial<GroupPayment> = {}): GroupPayment => ({ type: 'payment', id, from, to, amount, date: '2026-11-02', at: 3, by: from, ...extra })
const sum = (o: Record<string, number>) => Object.values(o).reduce((s, v) => s + v, 0)

describe('dividere una spesa', () => {
  it('in parti uguali il totale torna sempre, anche con i centesimi dispari', () => {
    const s = splitEqually(10000, ['a', 'b', 'c'])
    expect(sum(s)).toBe(10000)
    expect(s).toEqual({ a: 3334, b: 3333, c: 3333 })
  })

  it('in percentuale il totale torna e i centesimi vanno a chi ha perso di più', () => {
    const s = splitByWeights(10001, { a: 50, b: 25, c: 25 })
    expect(sum(s)).toBe(10001)
    expect(s.a).toBe(5001)
  })

  it('a quote una coppia paga il doppio', () => {
    const r = computeSplit(9000, 'quote', ['coppia', 'solo'], { coppia: 2, solo: 1 })
    expect(r.problem).toBeNull()
    expect(r.shares).toEqual({ coppia: 6000, solo: 3000 })
  })

  it('tutti i modi danno sempre il totale esatto', () => {
    for (const amount of [1, 7, 99, 1000, 12345, 99999]) {
      const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
      expect(sum(computeSplit(amount, 'uguale', ids, {}).shares)).toBe(amount)
      expect(sum(computeSplit(amount, 'quote', ids, { a: 1, b: 2, c: 3, d: 1, e: 1, f: 5, g: 1 }).shares)).toBe(amount)
      expect(sum(computeSplit(amount, 'percentuali', ['a', 'b', 'c'], { a: 33.33, b: 33.33, c: 33.34 }).shares)).toBe(amount)
    }
  })

  it('le cifre devono fare il totale, e lo dice in italiano', () => {
    expect(computeSplit(10000, 'cifre', ['a', 'b'], { a: 6000, b: 4000 }).problem).toBeNull()
    expect(computeSplit(10000, 'cifre', ['a', 'b'], { a: 6000, b: 3000 }).problem).toContain('Mancano 10,00 €')
    expect(computeSplit(10000, 'cifre', ['a', 'b'], { a: 6000, b: 5000 }).problem).toContain('superano')
  })

  it('le percentuali devono fare 100', () => {
    expect(computeSplit(10000, 'percentuali', ['a', 'b'], { a: 50, b: 50 }).problem).toBeNull()
    expect(computeSplit(10000, 'percentuali', ['a', 'b'], { a: 50, b: 30 }).problem).toContain('Manca il 20%')
    expect(computeSplit(10000, 'percentuali', ['a', 'b'], { a: 70, b: 50 }).problem).toContain('superano')
  })

  it('senza persone o senza quote lo dice', () => {
    expect(computeSplit(10000, 'uguale', [], {}).problem).not.toBeNull()
    expect(computeSplit(10000, 'quote', ['a'], { a: 0 }).problem).not.toBeNull()
  })
})

describe('chi deve a chi', () => {
  const records: GroupRecord[] = [member('a', 'Anna'), member('b', 'Bruno'), member('c', 'Carla'), expense('cena', 9000, 'a', { a: 3000, b: 3000, c: 3000 }), expense('taxi', 3000, 'b', { a: 1000, b: 1000, c: 1000 })]

  it('calcola i saldi e la tua parte', () => {
    const s = groupState(records, 'a')
    expect(s.myBalance).toBe(5000)
    expect(s.balances.get('b')).toBe(-1000)
    expect(s.balances.get('c')).toBe(-4000)
    expect(s.total).toBe(12000)
    expect(s.myShare).toBe(4000)
  })

  it('i saldi fanno sempre zero e bastano pochi passaggi', () => {
    const s = groupState(records, 'a')
    expect([...s.balances.values()].reduce((x, y) => x + y, 0)).toBe(0)
    expect(s.transfers).toEqual([
      { from: 'c', to: 'a', amount: 4000 },
      { from: 'b', to: 'a', amount: 1000 },
    ])
  })

  it('ogni persona ha lo stesso colore su tutti i telefoni, qualunque sia il tuo', () => {
    const da = groupState(records, 'a')
    const dc = groupState([...records].reverse(), 'c')
    for (const id of ['a', 'b', 'c']) expect(dc.tone(id)).toBe(da.tone(id))
    expect(new Set(['a', 'b', 'c'].map(da.tone)).size).toBe(3)
  })

  it('persona per persona: quanto ha pagato, quanto le toccava', () => {
    const s = groupState(records, 'a')
    expect(s.stats.find((m) => m.id === 'b')).toEqual({ id: 'b', name: 'Bruno', paid: 3000, share: 4000, balance: -1000 })
  })

  it('un pagamento pareggia i conti, e toglierlo li riporta indietro', () => {
    const paid = groupState([...records, payment('p', 'c', 'a', 4000)], 'a')
    expect(paid.balances.get('c')).toBe(0)
    expect(paid.myBalance).toBe(1000)
    const undone = groupState([...records, payment('p', 'c', 'a', 4000, { deleted: true })], 'a')
    expect(undone.balances.get('c')).toBe(-4000)
  })

  it('una spesa eliminata non conta più', () => {
    const s = groupState([...records, expense('x', 100000, 'a', { a: 50000, b: 50000 }, { deleted: true })], 'a')
    expect(s.total).toBe(12000)
  })

  it('settle non inventa passaggi quando sono tutti in pari', () => {
    expect(settle(new Map([['a', 0], ['b', 0]]))).toEqual([])
  })
})

describe('togliere una persona', () => {
  it('non si può più scegliere ma il nome resta sulle spese vecchie', () => {
    const s = groupState([member('a', 'Anna'), member('b', 'Bruno', { left: true }), expense('e', 1000, 'b', { b: 1000 })], 'a')
    expect(s.members.map((m) => m.id)).toEqual(['a'])
    expect(s.name('b')).toBe('Bruno')
    expect(s.stats.map((m) => m.id)).toEqual(['a'])
  })

  it('se ha ancora conti aperti resta nell’elenco dei saldi', () => {
    const s = groupState([member('a', 'Anna'), member('b', 'Bruno', { left: true }), expense('e', 1000, 'a', { b: 1000 })], 'a')
    expect(s.stats.map((m) => m.id)).toEqual(['a', 'b'])
  })
})

describe('riassunto per il consulente', () => {
  it('ha nomi e cifre ma non il codice segreto', () => {
    const state = groupState([member('a', 'Anna'), member('b', 'Bruno'), expense('cena', 2000, 'a', { a: 1000, b: 1000 })], 'a')
    const brief = briefOf('g1', state, 'a')
    expect(brief.transfers).toEqual([{ from: 'Bruno', to: 'Tu', amount: 1000, mine: true }])
    expect(brief.recent[0]).toMatchObject({ title: 'cena', paidBy: 'Tu', myShare: 1000 })
    expect(JSON.stringify(brief)).not.toContain('code')
  })
})

describe('piccole comodità', () => {
  it('indovina il tipo di spesa dal titolo, e se non sa non dice niente', () => {
    expect(guessGroupCategory('Pizza da Gino')).toBe('ristoranti')
    expect(guessGroupCategory('Spesa Esselunga')).toBe('spesa')
    expect(guessGroupCategory('Bolletta luce')).toBe('bollette')
    expect(guessGroupCategory('Ombrellone')).toBeNull()
  })

  it('il messaggio per ricordare i soldi dice chi, quanto e dove', () => {
    const text = reminderText('Marco', 2550, { name: 'Casa', emoji: '🏠' })
    expect(text).toContain('Marco')
    expect(text).toContain('25,50 €')
    expect(text).toContain('Casa')
  })

  it('nel link dell’invito il codice sta dopo il #, così non arriva al server', () => {
    vi.stubGlobal('location', { origin: 'https://gruzzolo.example' })
    expect(inviteLink('AAAA-BBBB')).toBe('https://gruzzolo.example/gruppi/entra#AAAA-BBBB')
    vi.unstubAllGlobals()
  })
})

describe('ricevere i soldi', () => {
  it('capisce il nome PayPal.me scritto in tanti modi e mette la cifra nel link', () => {
    for (const v of ['MarioRossi', 'paypal.me/MarioRossi', 'https://www.paypal.me/MarioRossi/10', '  PayPal.Me/MarioRossi  ']) expect(paypalName(v)).toBe('MarioRossi')
    expect(paypalName('mario rossi')).toBeNull()
    expect(paypalName('https://esempio.it/x')).toBeNull()
    expect(paypalLink('MarioRossi', 1250)).toBe('https://paypal.me/MarioRossi/12.50EUR')
  })

  it('controlla davvero l’IBAN', () => {
    expect(validIban('IT60 X054 2811 1010 0000 0123 456')).toBe(true)
    // una cifra sbagliata si scopre
    expect(validIban('IT60X0542811101000000123457')).toBe(false)
    expect(validIban('ciao')).toBe(false)
    expect(formatIban('it60x0542811101000000123456')).toBe('IT60 X054 2811 1010 0000 0123 456')
  })

  it('il promemoria dice come pagare, se l’hai scritto', () => {
    const g = { name: 'Casa', emoji: '🏠' }
    expect(reminderText('Marco', 2500, g)).not.toContain('PayPal')
    const text = reminderText('Marco', 2500, g, { paypal: 'MarioRossi', iban: 'IT60X0542811101000000123456' })
    expect(text).toContain('https://paypal.me/MarioRossi/25.00EUR')
    expect(text).toContain('IT60 X054 2811 1010 0000 0123 456')
  })
})

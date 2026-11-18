import { describe, expect, it } from 'vitest'
import { importedBalances, parseSplid, parseSplitwise, type PdfPiece } from '../groupImport'

// Un «Riepilogo» di Splid finto, con le stesse posizioni di uno vero: titolo, importo, chi ha pagato, data, creato il,
// poi per ogni persona la colonna di quanto ha pagato (verde) e della sua parte (rossa).
const cols = { title: 233, amount: 545, by: 680, date: 812, created: 887 }
const people = { Anna: { paid: 1024, share: 1139, head: 1074 }, Bruno: { paid: 1252, share: 1365, head: 1290 }, Carla: { paid: 1479, share: 1594, head: 1538 } }
const piece = (x: number, y: number, s: string, w = s.length * 9): PdfPiece => ({ x, y, w, s })

function row(y: number, title: string, amount: string, by: string, created: string, values: Partial<Record<keyof typeof people, [string?, string?]>>) {
  const out = [piece(cols.title, y, title), piece(cols.amount, y, amount), piece(601, y, '€'), piece(cols.by, y, by), piece(cols.date, y, '–'), piece(cols.created, y, created)]
  for (const [name, [paid, share]] of Object.entries(values) as [keyof typeof people, [string?, string?]][]) {
    if (paid) out.push(piece(people[name].paid, y, paid))
    if (share) out.push(piece(people[name].share, y, share))
  }
  return out
}

const page1: PdfPiece[] = [
  piece(211, 2734, 'Vacanza — 18 novembre 2026'),
  piece(211, 2693, 'Creato con Splid (splid.app)'),
  ...[['Titolo', cols.title], ['Importo', 540], ['Da', 695], ['Data', 795], ['Creato il', cols.created]].map(([s, x]) => piece(x as number, 2535, s as string)),
  ...Object.entries(people).map(([n, p]) => piece(p.head, 2535, n)),
  // 10 € fra tre: Splid scrive 3,33 a testa, ma la spesa è 10 €
  ...row(2471, 'Pizza', '10,00', 'Anna', '21/09/23', { Anna: ['10,00', '-3,33'], Bruno: [undefined, '-3,33'], Carla: [undefined, '-3,33'] }),
  // pagata da Bruno solo per Carla: è una spesa di Carla, non un rimborso
  ...row(2407, 'Libro', '12,00', 'Bruno', '22/09/23', { Bruno: ['12,00'], Carla: [undefined, '-12,00'] }),
]
const page2: PdfPiece[] = [
  // un rimborso: Carla dà 5 € ad Anna
  ...row(2000, 'Pagamento', '5,00', 'Carla', '01/10/23', { Anna: [undefined, '-5,00'], Carla: ['5,00'] }),
  // i saldi finali di Splid, con i decimali che nel PDF non si vedono (3,333… a testa)
  piece(1100, 1900, '1,67'), piece(1160, 1900, '€'), piece(1300, 1900, '8,67'), piece(1360, 1900, '€'), piece(1550, 1900, '-10,34'), piece(1610, 1900, '€'),
  piece(233, 1850, 'Aggiusta pagamenti'),
  piece(233, 1800, 'Carla'), piece(300, 1800, 'deve a'), piece(400, 1800, 'Bruno'), piece(545, 1800, '8,67'),
]

describe('importare da Splid (PDF)', () => {
  const g = parseSplid([page1, page2])

  it('legge nome, persone, spese e rimborsi', () => {
    expect(g.name).toBe('Vacanza')
    expect(g.people).toEqual(['Anna', 'Bruno', 'Carla'])
    expect(g.expenses).toHaveLength(2)
    expect(g.payments.filter((p) => !p.rounding)).toEqual([{ from: 'Carla', to: 'Anna', amount: 500, date: '2023-10-01' }])
    expect(g.skipped).toEqual([])
  })

  it('le parti fanno sempre l’importo al centesimo', () => {
    const pizza = g.expenses[0]
    expect(pizza).toMatchObject({ title: 'Pizza', amount: 1000, paidBy: 'Anna', date: '2023-09-21' })
    expect(Object.values(pizza.shares).reduce((s, v) => s + v, 0)).toBe(1000)
    expect(g.expenses[1]).toMatchObject({ paidBy: 'Bruno', shares: { Carla: 1200 } })
  })

  it('i saldi finali sono quelli di Splid, con i centesimi di arrotondamento', () => {
    expect(importedBalances(g)).toEqual({ Anna: 167, Bruno: 867, Carla: -1034 })
    expect(g.notes.join(' ')).toMatch(/arrotondamento/)
  })

  it('un file che non è un riepilogo di Splid lo dice', () => {
    expect(() => parseSplid([[piece(10, 10, 'Fattura')]])).toThrow(/Splid/)
  })
})

describe('importare da Splitwise (CSV)', () => {
  const csv = [
    'Date,Description,Category,Cost,Currency,Anna,Bruno,Carla',
    '',
    '2024-01-15,"Cena, pizzeria",Dining out,30.00,EUR,20.00,-10.00,-10.00',
    '2024-01-20,Spesa,Groceries,10.00,EUR,-3.33,6.67,-3.34',
    '2024-02-01,Anna paid Bruno,Payment,5.00,EUR,5.00,-5.00,0.00',
    '',
    '2024-02-28,Total balance, , ,EUR,21.67,-8.33,-13.34',
  ].join('\n')
  const g = parseSplitwise(csv, 'vacanza_2024-02-28_export.csv')

  it('legge persone, spese e rimborsi; la riga dei totali non è una spesa', () => {
    expect(g.name).toBe('vacanza')
    expect(g.people).toEqual(['Anna', 'Bruno', 'Carla'])
    expect(g.expenses).toHaveLength(2)
    expect(g.expenses[0]).toMatchObject({ title: 'Cena, pizzeria', amount: 3000, paidBy: 'Anna', shares: { Anna: 1000, Bruno: 1000, Carla: 1000 }, date: '2024-01-15' })
    expect(g.expenses[1]).toMatchObject({ paidBy: 'Bruno', shares: { Anna: 333, Bruno: 333, Carla: 334 } })
    expect(g.payments).toEqual([{ from: 'Anna', to: 'Bruno', amount: 500, date: '2024-02-01' }])
  })

  it('i saldi tornano con la riga «Total balance»', () => {
    expect(importedBalances(g)).toEqual({ Anna: 2167, Bruno: -833, Carla: -1334 })
  })

  it('una spesa pagata da più persone non si indovina: si salta e si dice', () => {
    const multi = parseSplitwise('Date,Description,Category,Cost,Currency,Anna,Bruno,Carla\n2024-03-01,Treno,Transport,30.00,EUR,10.00,10.00,-20.00')
    expect(multi.expenses).toHaveLength(0)
    expect(multi.skipped[0]).toMatch(/più persone/)
  })
})

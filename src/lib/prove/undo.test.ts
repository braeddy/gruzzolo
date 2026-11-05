import { afterEach, describe, expect, it, vi } from 'vitest'
import { dismissUndo, offerUndo, runUndo } from '../undo'
import { guessCategory, quickParse } from '../quickParse'
import { merge } from '../sync'
import { categories } from './dati'

// Eliminare con un gesto è comodo solo se si può tornare indietro senza sorprese.

afterEach(() => {
  dismissUndo()
  vi.useRealTimers()
})

describe('Annulla', () => {
  it('rimette a posto una volta sola', async () => {
    const undo = vi.fn()
    offerUndo('Eliminato', undo)
    await runUndo()
    await runUndo()
    expect(undo).toHaveBeenCalledTimes(1)
  })

  it('dopo qualche secondo l’occasione è passata', async () => {
    vi.useFakeTimers()
    const undo = vi.fn()
    offerUndo('Eliminato', undo, 7000)
    vi.advanceTimersByTime(7001)
    await runUndo()
    expect(undo).not.toHaveBeenCalled()
  })

  it('una nuova eliminazione prende il posto di quella prima, che resta eliminata', async () => {
    const first = vi.fn()
    const second = vi.fn()
    offerUndo('Prima', first)
    offerUndo('Seconda', second)
    await runUndo()
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })
})

describe('sincronizzazione dopo Annulla', () => {
  // le lapidi troppo vecchie si buttano: i tempi devono essere recenti
  const now = Date.now()
  const row = (u: number) => ({ id: 'mov', amount: 100, _u: u })
  const payload = (rows: { id: string; amount: number; _u: number }[], at?: number) => ({
    v: 1 as const,
    tables: { transactions: rows },
    tombstones: at ? [{ table: 'transactions', key: 'mov', at }] : [],
  })

  it('un movimento rimesso dopo l’eliminazione resta, anche sugli altri dispositivi', () => {
    // questo dispositivo: eliminato e poi rimesso. L'altro lo ha ancora, con una modifica più vecchia
    const merged = merge(payload([row(now)], now - 1000), payload([row(now - 5000)]))
    expect(merged.tables.transactions).toHaveLength(1)
    expect(merged.tables.transactions[0]._u).toBe(now)
  })

  it('un movimento eliminato e non rimesso sparisce anche dagli altri', () => {
    expect(merge(payload([], now - 1000), payload([row(now - 5000)])).tables.transactions).toHaveLength(0)
  })
})

describe('capire la descrizione mentre si scrive', () => {
  it('riconosce la categoria dalle parole, e se non è sicuro non dice niente', () => {
    expect(guessCategory('Benzina', categories)?.name).toBe('Auto e carburante')
    expect(guessCategory('pizza con Marco', categories)?.name).toBe('Ristoranti')
    expect(guessCategory('una cosa strana', categories)).toBeUndefined()
  })

  it('da una frase intera ricava cifra, giorno, categoria e descrizione', () => {
    const q = quickParse('benzina 50 € ieri', categories)
    expect(q).toMatchObject({ kind: 'uscita', amount: 5000, note: 'Benzina' })
    expect(categories.find((c) => c.id === q?.categoryId)?.name).toBe('Auto e carburante')
  })

  it('senza cifra non inventa niente', () => {
    expect(quickParse('benzina ieri', categories)).toBeNull()
  })
})

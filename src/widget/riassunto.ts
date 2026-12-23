import { atMonth, monthOf, shiftMonth, today } from '../lib/dates'
import { monthSpending, monthTotals, spentUntil, type Data } from '../lib/finance'
import { eur } from '../lib/money'

// Cosa si legge nel widget: gli stessi numeri e le stesse parole del riquadro del mese (`MonthHero`).
// Il riferimento è il budget, mai le entrate; niente saldi e niente investimenti.

const exact = (c: number) => eur(c, { exact: true })
const round = (c: number) => eur(c, { round: true })

/** un titolo lungo schiaccerebbe la cifra accanto */
const short = (text: string) => {
  const letters = [...text]
  return letters.length > 22 ? `${letters.slice(0, 21).join('').trimEnd()}…` : text
}

export interface Line {
  label: string
  value: string
}

export interface Summary {
  /** "a dicembre" */
  when: string
  spent: string
  /** "su 1.500 € di budget" */
  reference: string | null
  /** le due parti della barra, da 0 a 1; null senza budget */
  bar: { spent: number; fixed: number } | null
  /** senza budget: in cosa si è speso, le 4 voci più grandi e il resto (come `SpendingStrip` nei gruppi) */
  parts: { icon: string; label: string; share: number; percent: string }[]
  /** "54%": per il cerchietto della schermata di blocco */
  percent: string | null
  fixed: Line | null
  /** la riga che conta: quanto resta o, senza budget, com'era il mese scorso */
  main: Line | null
  pace: string | null
  recent: { icon: string; title: string; value: string; income: boolean }[]
}

export function summary(d: Data): Summary {
  const month = monthOf(today())
  const { flow: f, limit, free, perDay } = monthSpending(d, month)
  const prev = shiftMonth(month, -1)
  const whole = limit ? Math.max(limit.amount, f.expense + f.fixedToCome) : 0
  const categories = new Map(d.categories.map((c) => [c.id, c]))

  const spent = [...f.byCategory.entries()].filter(([, amount]) => amount > 0).sort((a, b) => b[1] - a[1])
  const part = (icon: string, label: string, amount: number) => ({ icon, label: short(label), share: amount / f.expense, percent: `${Math.round((amount / f.expense) * 100)}%` })
  const parts = limit ? [] : spent.slice(0, 4).map(([id, amount]) => part(categories.get(id)?.emoji ?? '🔹', categories.get(id)?.name ?? 'Senza categoria', amount))
  const rest = spent.slice(4).reduce((sum, [, amount]) => sum + amount, 0)
  if (!limit && rest > 0) parts.push(part('+', 'Il resto', rest))

  let main: Line | null = null
  if (limit) main = { label: free < 0 ? '⚠ Oltre il budget' : 'Restano', value: exact(Math.abs(free)) }
  else if (monthTotals(d, prev).count > 0) main = { label: 'Il mese scorso a oggi', value: round(spentUntil(d, prev, f.day)) }

  let pace: string | null = null
  if (limit && free > 0 && perDay > 0) pace = `Per restare nel budget: ${round(perDay)} al giorno`
  else if (!limit && f.pace > 0) pace = `Circa ${round(f.pace)} al giorno`

  return {
    when: atMonth(month).split(' ').slice(0, 2).join(' '),
    spent: exact(f.expense),
    reference: limit ? `su ${limit.amount % 100 === 0 ? round(limit.amount) : exact(limit.amount)} di budget${limit.chosen ? '' : ' consigliato'}` : null,
    bar: limit ? { spent: f.expense / whole, fixed: f.fixedToCome / whole } : null,
    parts,
    percent: limit ? `${Math.round((f.expense / limit.amount) * 100)}%` : null,
    fixed: f.fixedToCome > 0 ? { label: 'Spese fisse da pagare', value: exact(f.fixedToCome) } : null,
    main,
    pace,
    recent: d.transactions
      .filter((t) => monthOf(t.date) === month && t.date <= today() && (t.kind === 'uscita' || t.kind === 'entrata'))
      .slice(0, 4)
      .map((t) => {
        const c = categories.get(t.categoryId ?? '')
        const income = t.kind === 'entrata'
        return { icon: c?.emoji ?? (income ? '💶' : '🧾'), title: short(t.note || c?.name || (income ? 'Entrata' : 'Spesa')), value: `${income ? '+' : ''}${exact(t.amount)}`, income }
      }),
  }
}

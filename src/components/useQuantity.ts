import { useState } from 'react'
import { fullDate, today } from '../lib/dates'
import { formatPrice, useSharePrice } from '../lib/markets'
import { sharesFor } from '../lib/portfolio'
import { parseNumber, quantityToInput } from './invest'

/**
 * Il campo «Quante quote»: si riempie da solo con l'importo diviso il prezzo di quel giorno, finché non ci scrivi tu.
 * Svuotandolo torna il calcolo. `symbol` va lasciato vuoto quando il calcolo non serve (vendite, titoli senza prezzo).
 */
export function useQuantity({ symbol, date, cents }: { symbol?: string; date: string; cents: number | null }) {
  /** quello che hai scritto tu; null = lo calcola l'app */
  const [typed, setTyped] = useState<string | null>(null)
  const price = useSharePrice(symbol, date)
  const auto = sharesFor(cents, price.eur)
  const value = typed ?? (auto ? quantityToInput(auto) : '')
  const q = parseNumber(value)

  let hint: string | undefined
  if (typed !== null) hint = q && cents ? `${formatPrice(cents / 100 / q)} a quota` : undefined
  else if (symbol && price.loading) hint = 'Cerco il prezzo…'
  else if (symbol && !price.eur) hint = 'Prezzo non trovato: scrivile tu.'
  else if (price.eur) {
    const when = date && date < today() ? `del ${fullDate(date)}` : 'di adesso'
    hint = auto ? `Calcolate con il prezzo ${when}, ${formatPrice(price.eur)}. Puoi correggerle.` : `Si calcolano da sole: il prezzo ${when} è ${formatPrice(price.eur)}.`
  }

  return {
    q,
    setTyped,
    field: {
      label: 'Quante quote',
      inputMode: 'decimal' as const,
      autoComplete: 'off',
      placeholder: 'Es. 10 oppure 0,25',
      value,
      hint,
      onChange: (e: { target: { value: string } }) => setTyped(e.target.value),
      onBlur: () => setTyped((t) => (t?.trim() ? t : null)),
    },
  }
}

import { useLiveQuery } from 'dexie-react-hooks'
import { allHeroButtons, db, defaultHeroButtons, type HeroButtonId } from '../lib/db'
import { icons } from './icons'

// I collegamenti per gestire il mese: sul telefono sono i pulsanti in fondo al riquadro del mese (MonthHero), sul
// computer la sezione «Gestisci il mese» della barra a sinistra (Shell). Quali e in che ordine si sceglie in
// Profilo → Cosa vedere, e vale per tutti e due.

export const heroButtonInfo: Record<HeroButtonId, { label: string; long: string; icon: (typeof icons)[keyof typeof icons]; to: (month: string) => string }> = {
  budget: { label: 'Budget', long: 'Budget del mese', icon: icons.budget, to: () => '/impostazioni/budget' },
  fisse: { label: 'Fisse', long: 'Spese e entrate fisse', icon: icons.fisse, to: () => '/impostazioni/ricorrenti' },
  salvadanai: { label: 'Salvadanai', long: 'Salvadanai', icon: icons.salvadanai, to: () => '/obiettivi' },
  resoconto: { label: 'Resoconto', long: 'Resoconto del mese', icon: icons.chiusura, to: (m) => `/mese/${m}` },
  categorie: { label: 'Categorie', long: 'Categorie', icon: icons.categorie, to: () => '/impostazioni/categorie' },
  metodo: { label: 'Metodo', long: 'Metodo di risparmio', icon: icons.metodo, to: () => '/impostazioni/metodo' },
  investimenti: { label: 'Investimenti', long: 'Investimenti', icon: icons.investimenti, to: () => '/investimenti' },
}

/** i pulsanti scelti, nell'ordine scelto (null = quelli di partenza) */
export function pickHeroButtons(saved: HeroButtonId[] | null | undefined): HeroButtonId[] {
  return (saved ?? defaultHeroButtons).filter((b) => allHeroButtons.includes(b))
}

/** solo la scelta dei pulsanti, per chi non carica tutti i dati (la barra laterale) */
export function useHeroButtons(): HeroButtonId[] {
  const row = useLiveQuery(() => db.settings.get('heroButtons'))
  return pickHeroButtons(row?.value as HeroButtonId[] | null | undefined)
}

/**
 * in file il più possibile uguali, al massimo 3 per fila: 4 → 2 + 2, 5 → 3 + 2, 6 → 3 + 3.
 * Così ogni pulsante ha spazio per il suo nome anche con il testo grande
 */
export function heroRows<T>(list: T[]): T[][] {
  if (list.length === 0) return []
  const rows = Math.ceil(list.length / 3)
  const per = Math.ceil(list.length / rows)
  const out: T[][] = []
  for (let i = 0; i < list.length; i += per) out.push(list.slice(i, i + per))
  return out
}

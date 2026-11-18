import type { AccountKind, Category, CategoryGroup, DebtKind, Frequency, FrequencyUnit, Recurring, SavingMethod, TxKind } from './db'
import type { Data } from './finance'

export const accountKinds: Record<AccountKind, { label: string; emoji: string; liquid: boolean }> = {
  conto: { label: 'Conto corrente', emoji: '🏦', liquid: true },
  carta: { label: 'Carta prepagata', emoji: '💳', liquid: true },
  contanti: { label: 'Contanti', emoji: '💶', liquid: true },
  risparmio: { label: 'Conto deposito / risparmio', emoji: '🔒', liquid: false },
  salvadanaio: { label: 'Salvadanaio', emoji: '🐷', liquid: false },
  gruppo: { label: 'Spese condivise', emoji: '👥', liquid: false },
}

/** i tipi di conto che si possono creare a mano (i conti "gruppo" li crea l'app) */
export const creatableAccountKinds = (Object.keys(accountKinds) as AccountKind[]).filter((k) => k !== 'gruppo')

export const txKinds: Record<TxKind, string> = {
  uscita: 'Uscita',
  entrata: 'Entrata',
  trasferimento: 'Trasferimento',
  investimento: 'Investimento',
  disinvestimento: 'Disinvestimento',
}

export const frequencies: Record<Frequency, string> = {
  giornaliera: 'Ogni giorno',
  settimanale: 'Ogni settimana',
  bisettimanale: 'Ogni 2 settimane',
  mensile: 'Ogni mese',
  bimestrale: 'Ogni 2 mesi',
  trimestrale: 'Ogni 3 mesi',
  semestrale: 'Ogni 6 mesi',
  annuale: 'Ogni anno',
  personalizzata: 'Personalizzata…',
}

/** nomi delle unità: [singolare, plurale] */
export const frequencyUnits: Record<FrequencyUnit, [string, string]> = {
  giorni: ['giorno', 'giorni'],
  settimane: ['settimana', 'settimane'],
  mesi: ['mese', 'mesi'],
  anni: ['anno', 'anni'],
}

type Repeat = Pick<Recurring, 'frequency' | 'every' | 'unit'>

/** la regola di ogni frequenza: ogni n unità */
export function frequencyStep(r: Repeat): { n: number; unit: FrequencyUnit } {
  switch (r.frequency) {
    case 'giornaliera':
      return { n: 1, unit: 'giorni' }
    case 'settimanale':
      return { n: 1, unit: 'settimane' }
    case 'bisettimanale':
      return { n: 2, unit: 'settimane' }
    case 'mensile':
      return { n: 1, unit: 'mesi' }
    case 'bimestrale':
      return { n: 2, unit: 'mesi' }
    case 'trimestrale':
      return { n: 3, unit: 'mesi' }
    case 'semestrale':
      return { n: 6, unit: 'mesi' }
    case 'annuale':
      return { n: 1, unit: 'anni' }
    default:
      return { n: Math.min(999, Math.max(1, Math.round(r.every ?? 1))), unit: r.unit ?? 'mesi' }
  }
}

/** "Ogni mese", "Ogni 10 giorni"... */
export function frequencyLabel(r: Repeat) {
  if (r.frequency !== 'personalizzata') return frequencies[r.frequency]
  const { n, unit } = frequencyStep(r)
  return n === 1 ? `Ogni ${frequencyUnits[unit][0]}` : `Ogni ${n} ${frequencyUnits[unit][1]}`
}

export const groups: Record<CategoryGroup, string> = {
  necessita: 'Necessità',
  desideri: 'Desideri',
  entrata: 'Entrate',
}

export const savingMethods: Record<SavingMethod, { label: string; description: string }> = {
  nessuno: { label: 'Nessun metodo', description: 'Tieni sotto controllo le spese e lascia che l’AI ti consigli.' },
  '50-30-20': {
    label: '50 / 30 / 20',
    description: '50% delle entrate alle necessità, 30% ai desideri, 20% al risparmio. Semplice ed equilibrato.',
  },
  buste: {
    label: 'Metodo delle buste',
    description: 'Dai un budget mensile a ogni categoria: quando la busta è vuota, per quel mese basta.',
  },
  'paga-prima-te': {
    label: 'Paga prima te stesso',
    description: 'Appena arriva lo stipendio una parte va subito nei salvadanai, con il resto vivi il mese.',
  },
}

export const debtKinds: Record<DebtKind, { label: string; emoji: string; hint: string }> = {
  prestito: { label: 'Prestito', emoji: '🏦', hint: 'Soldi chiesti in banca o a una finanziaria' },
  finanziamento: { label: 'Finanziamento', emoji: '🧾', hint: 'Un acquisto pagato a rate (telefono, elettrodomestico, auto)' },
  mutuo: { label: 'Mutuo', emoji: '🏠', hint: 'Il prestito per la casa' },
  carta: { label: 'Carta a rate', emoji: '💳', hint: 'Carta revolving o saldo della carta da restituire' },
  persona: { label: 'Soldi avuti da qualcuno', emoji: '🤝', hint: 'Famiglia o amici, di solito senza interessi' },
  altro: { label: 'Altro debito', emoji: '📄', hint: 'Qualsiasi altra cosa da restituire' },
}


export const defaultCategories: Omit<Category, 'id'>[] = [
  { name: 'Spesa', emoji: '🛒', group: 'necessita', order: 1 },
  { name: 'Casa e affitto', emoji: '🏠', group: 'necessita', order: 2 },
  { name: 'Bollette', emoji: '💡', group: 'necessita', order: 3 },
  { name: 'Trasporti', emoji: '🚌', group: 'necessita', order: 4 },
  { name: 'Auto e carburante', emoji: '⛽', group: 'necessita', order: 5 },
  { name: 'Salute', emoji: '💊', group: 'necessita', order: 6 },
  { name: 'Telefono e internet', emoji: '📶', group: 'necessita', order: 7 },
  { name: 'Istruzione', emoji: '📚', group: 'necessita', order: 8 },
  { name: 'Tasse e assicurazioni', emoji: '🧾', group: 'necessita', order: 9 },
  { name: 'Rate e debiti', emoji: '🏦', group: 'necessita', order: 10 },
  { name: 'Ristoranti', emoji: '🍕', group: 'desideri', order: 10 },
  { name: 'Bar e caffè', emoji: '☕', group: 'desideri', order: 11 },
  { name: 'Shopping', emoji: '🛍️', group: 'desideri', order: 12 },
  { name: 'Svago e uscite', emoji: '🎉', group: 'desideri', order: 13 },
  { name: 'Viaggi', emoji: '✈️', group: 'desideri', order: 14 },
  { name: 'Abbonamenti', emoji: '📺', group: 'desideri', order: 15 },
  { name: 'Sport', emoji: '🏋️', group: 'desideri', order: 16 },
  { name: 'Tecnologia', emoji: '📱', group: 'desideri', order: 17 },
  { name: 'Regali', emoji: '🎁', group: 'desideri', order: 18 },
  { name: 'Cura personale', emoji: '💇', group: 'desideri', order: 19 },
  { name: 'Animali', emoji: '🐾', group: 'necessita', order: 20 },
  { name: 'Altro', emoji: '🔹', group: 'desideri', order: 21 },
  { name: 'Stipendio', emoji: '💼', group: 'entrata', order: 30 },
  { name: 'Lavoro extra', emoji: '🛠️', group: 'entrata', order: 31 },
  { name: 'Rimborsi', emoji: '↩️', group: 'entrata', order: 32 },
  { name: 'Regali ricevuti', emoji: '🎀', group: 'entrata', order: 33 },
  { name: 'Interessi e dividendi', emoji: '🌱', group: 'entrata', order: 34 },
  { name: 'Vendite', emoji: '🏷️', group: 'entrata', order: 35 },
  { name: 'Altre entrate', emoji: '➕', group: 'entrata', order: 36 },
]

/** parole tecniche spiegate in modo semplice (si aprono toccandole, vedi components/Term.tsx) */
export const glossary = {
  emergenza: {
    word: 'Fondo emergenza',
    text: 'soldi messi da parte solo per gli imprevisti (auto rotta, dentista, lavoro perso). Di solito si consiglia di avere da 3 a 6 mesi di spese.',
  },
  interessi: {
    word: 'Interessi',
    text: 'quello che la banca o la finanziaria si tiene per averti prestato i soldi. Non riducono il debito: sono il costo di averlo.',
  },
  taeg: {
    word: 'TAEG',
    text: 'il costo vero di un prestito in un anno, interessi e spese comprese, in percentuale. Più è alto, più il debito costa. Lo trovi nel contratto.',
  },
} as const

export type GlossaryKey = keyof typeof glossary

/** testo da confrontare: minuscolo e senza accenti */
const normText = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

/** la categoria con quel nome (o che lo contiene), tra quelle di uscita o di entrata */
export function findCategory(d: Data, name: string | undefined, kind: 'uscita' | 'entrata') {
  const list = d.categories.filter((c) => !c.archived && (kind === 'entrata' ? c.group === 'entrata' : c.group !== 'entrata'))
  if (!name) return undefined
  const n = normText(name)
  return list.find((c) => normText(c.name) === n) ?? list.find((c) => normText(c.name).includes(n) || n.includes(normText(c.name)))
}

/** il conto da cui escono i soldi se non si sceglie: il conto corrente, altrimenti il primo conto con soldi disponibili */
export function mainAccount(d: Data) {
  return d.accounts.find((a) => !a.archived && a.kind === 'conto') ?? d.accounts.find((a) => !a.archived && accountKinds[a.kind].liquid)
}

/** la prima emoji di un testo (anche composta, come 👨‍👩‍👧 o 🏳️‍🌈), oppure '' se non ce n'è */
export function firstEmoji(text: string) {
  const parts = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? [...new Intl.Segmenter('it', { granularity: 'grapheme' }).segment(text)].map((x) => x.segment) : Array.from(text)
  return parts.find((g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g)) ?? ''
}

import { addDays, today } from './dates'
import type { Category } from './db'
import { parseAmount } from './money'

// Capisce frasi semplici come "pizza 12,50 ieri" anche senza AI (o quando l'AI non risponde).

const keywords: [RegExp, string][] = [
  [/supermerc|spesa|conad|coop|esselunga|lidl|carrefour|eurospin|pam|aldi|md\b|alimentari/, 'Spesa'],
  [/affitto|condominio|mutuo/, 'Casa e affitto'],
  [/luce|gas|bolletta|acqua|enel|tari/, 'Bollette'],
  [/benzina|diesel|carburante|gasolio|autostrada|meccanico|parcheggio|bollo|tagliando/, 'Auto e carburante'],
  [/treno|bus|metro|biglietto|taxi|uber|trenitalia|italo|atm|atac/, 'Trasporti'],
  [/farmacia|medico|dentista|visita|ticket|ottico/, 'Salute'],
  [/pizza|ristorante|sushi|cena|pranzo|kebab|mcdonald|burger|trattoria|osteria|poke|deliveroo|glovo|just ?eat/, 'Ristoranti'],
  [/caff[eè]|bar\b|cornetto|colazione|aperitivo|spritz|birra/, 'Bar e caffè'],
  [/vestit|scarpe|zara|amazon|shein|shopping|maglia|giacca|h&m/, 'Shopping'],
  [/cinema|concerto|discoteca|serata|giochi|teatro|evento/, 'Svago e uscite'],
  [/volo|hotel|airbnb|vacanza|viaggio|booking|ryanair/, 'Viaggi'],
  [/netflix|spotify|disney|prime|abbonamento|icloud|dazn|youtube/, 'Abbonamenti'],
  [/palestra|piscina|calcetto|padel|sport/, 'Sport'],
  [/iphone|telefono|pc|computer|cuffie|apple|tech/, 'Tecnologia'],
  [/regalo|compleanno/, 'Regali'],
  [/parrucchiere|barbiere|estetista/, 'Cura personale'],
  [/veterinario|crocchette|cane|gatto/, 'Animali'],
  [/ricarica|tim|vodafone|iliad|fastweb|wind/, 'Telefono e internet'],
]

const incomeWords: [RegExp, string][] = [
  [/stipendio|busta paga|salario/, 'Stipendio'],
  [/rimborso|reso/, 'Rimborsi'],
  [/vendut|vinted|subito/, 'Vendite'],
  [/dividend|interess|cedola/, 'Interessi e dividendi'],
  [/regalo|paghetta/, 'Regali ricevuti'],
  [/extra|lavoretto|fattura|freelance|mancia/, 'Lavoro extra'],
]

/** la categoria di una spesa dalle parole che la descrivono: se non è sicuro non dice niente */
export function guessCategory(text: string, categories: Category[]) {
  const lower = text.toLowerCase()
  const name = keywords.find(([re]) => re.test(lower))?.[1]
  return name ? categories.find((c) => c.name === name && !c.archived) : undefined
}

export interface QuickResult {
  kind: 'uscita' | 'entrata'
  amount: number
  categoryId?: string
  date: string
  note: string
}

export function quickParse(text: string, categories: Category[]): QuickResult | null {
  const lower = text.toLowerCase()
  const match = lower.match(/(\d+(?:[.,]\d{1,3})*(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)?/)
  const amount = match ? parseAmount(match[1]) : null
  if (!amount) return null

  let date = today()
  if (/\bieri\b/.test(lower)) date = addDays(date, -1)
  else if (/\bl'altro ieri\b|\baltroieri\b/.test(lower)) date = addDays(date, -2)

  const incomeHit = incomeWords.find(([re]) => re.test(lower))
  const isIncome = /^\+|\b(entrata|ricevut|incassat|preso)\b/.test(lower) || !!incomeHit
  const kind = isIncome ? 'entrata' : 'uscita'
  const name = isIncome ? (incomeHit?.[1] ?? 'Altre entrate') : (keywords.find(([re]) => re.test(lower))?.[1] ?? 'Altro')
  const category = categories.find((c) => c.name === name && !c.archived)

  const note = text
    .replace(match![0], '')
    .replace(/\b(ieri|oggi|l'altro ieri|altroieri|euro|eur)\b/gi, '')
    .replace(/[€+]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return { kind, amount, categoryId: category?.id, date, note: note.charAt(0).toUpperCase() + note.slice(1) }
}

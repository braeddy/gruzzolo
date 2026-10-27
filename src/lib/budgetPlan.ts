import type { Category } from './db'
import { categoryAverages, fixedByCategory, goalStatus, pots, typical, type Data } from './finance'
import { eur, pct } from './money'

// Proposta di budget mensile per categoria, calcolata con regole fisse (l'AI può poi ritoccarla: assistant.ts).
//  - le spese fisse (affitto, abbonamenti) non si tagliano
//  - le necessità restano vicine a quanto spendi di solito, con un piccolo margine
//  - i desideri si riducono quanto serve per lasciare il risparmio previsto dal metodo e dagli obiettivi

export interface BudgetLine {
  categoryId: string
  /** cifra proposta (centesimi) */
  amount: number
  /** quanto spendi di solito in un mese */
  usual: number
  /** parte fissa che non si può tagliare */
  fixed: number
  reason: string
}

export interface BudgetPlan {
  lines: BudgetLine[]
  total: number
  income: number
  /** quanto resta da mettere da parte con questo budget */
  saving: number
  /** risparmio mensile che il piano cerca di lasciare */
  target: number
  note: string
  source: 'auto' | 'ai'
}

const up5 = (c: number) => Math.ceil(c / 500) * 500
const near5 = (c: number) => Math.round(c / 500) * 500
const r = (c: number) => eur(c, { round: true })

/** quanto mettere da parte ogni mese: percentuale del metodo, ma almeno quanto serve per gli obiettivi con scadenza */
export function savingTarget(d: Data) {
  const income = typical(d).income
  const share = d.settings.method === '50-30-20' ? 0.2 : d.settings.method === 'paga-prima-te' ? d.settings.payFirstPct / 100 : 0.1
  const goals = pots(d).reduce((s, p) => s + goalStatus(d, p).required, 0)
  return { amount: Math.max(Math.round(income * share), goals), share, goals }
}

export function proposeBudgets(d: Data): BudgetPlan {
  const income = typical(d).income
  const avg = categoryAverages(d, 3)
  const fixed = fixedByCategory(d)
  const target = savingTarget(d)
  const base = (c: Category) => Math.max(avg.get(c.id) ?? 0, fixed.get(c.id) ?? 0)
  const relevant = d.categories.filter(
    (c) => !c.archived && c.group !== 'entrata' && (base(c) > 0 || d.budgets.some((b) => b.categoryId === c.id)),
  )

  const needLines: BudgetLine[] = relevant
    .filter((c) => c.group === 'necessita')
    .map((c) => {
      const f = fixed.get(c.id) ?? 0
      const usual = avg.get(c.id) ?? 0
      const variable = Math.max(0, base(c) - f)
      return {
        categoryId: c.id,
        amount: up5(f + variable * 1.05),
        usual,
        fixed: f,
        reason: variable === 0 && f > 0 ? `Spesa fissa: ${r(f)} al mese.` : `Di solito ${r(usual)}: lascio un piccolo margine.`,
      }
    })
  const needsTotal = needLines.reduce((s, l) => s + l.amount, 0)

  // ai desideri va quello che resta dopo necessità e risparmio (con il 50/30/20 al massimo il 30% delle entrate)
  const wants = relevant.filter((c) => c.group === 'desideri')
  const wantsBase = wants.reduce((s, c) => s + base(c), 0)
  let room = income > 0 ? income - target.amount - needsTotal : wantsBase
  if (d.settings.method === '50-30-20' && income > 0) room = Math.min(room, Math.round(income * 0.3))
  const factor = wantsBase > 0 && room < wantsBase ? Math.max(0, room) / wantsBase : 1
  const wantLines: BudgetLine[] = wants.map((c) => {
    const f = fixed.get(c.id) ?? 0
    const usual = avg.get(c.id) ?? 0
    const amount = Math.max(up5(f), near5(base(c) * factor))
    const cut = base(c) > 0 ? 1 - amount / base(c) : 0
    return {
      categoryId: c.id,
      amount,
      usual,
      fixed: f,
      reason:
        f > 0 && f >= base(c)
          ? `Spesa fissa: ${r(f)} al mese.`
          : cut >= 0.05
            ? `Di solito ${r(usual)}: ridotto del ${Math.round(cut * 100)}% per riuscire a risparmiare.`
            : `Di solito ${r(usual)}.`,
    }
  })

  const lines = [...needLines.sort((a, b) => b.amount - a.amount), ...wantLines.sort((a, b) => b.amount - a.amount)]
  const total = lines.reduce((s, l) => s + l.amount, 0)
  const saving = income - total
  let note: string
  if (!lines.length) note = 'Registra qualche settimana di spese e le entrate fisse: poi potrò proporti un budget su misura.'
  else if (!income) note = 'Non conosco ancora le tue entrate: ho usato quanto spendi di solito. Aggiungi lo stipendio tra le entrate fisse per una proposta più precisa.'
  else if (saving < target.amount)
    note = `Le spese necessarie lasciano poco spazio: con questo budget metti da parte ${r(Math.max(0, saving))} al mese invece dei ${r(target.amount)} previsti.`
  else
    note = `Con questo budget spendi al massimo ${r(total)} al mese e ti restano ${r(saving)} da mettere da parte (${pct(saving / income)} delle entrate)${target.goals ? ', abbastanza per i tuoi obiettivi' : ''}.`
  return { lines, total, income, saving, target: target.amount, note, source: 'auto' }
}

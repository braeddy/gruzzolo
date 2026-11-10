import type { Category } from './db'
import { categoryAverages, debtTotals, emergency, fixedByCategory, plannedIncome, savingTarget, spendingFloors, suggestedBudget, type Data, type SavingTarget } from './finance'
import { eur, pct } from './money'

export { plannedIncome, savingTarget, spendingFloors }
export type { SavingTarget }

// Proposta di budget mensile: si parte SEMPRE dalle entrate, non da quanto spendi di solito.
//
// Le regole sono quelle classiche dell'educazione finanziaria:
//  1. "paga prima te stesso": il risparmio si toglie dalle entrate prima di decidere le spese;
//  2. 50/30/20 (Elizabeth Warren): massimo 50% delle entrate alle necessità, 30% ai desideri, almeno 20% al risparmio;
//  3. fondo emergenza da 3 a 6 mesi di spese prima di tutto il resto;
//  4. la casa (affitto o mutuo + bollette) non dovrebbe superare il 30% delle entrate;
//  5. non si propone mai un budget più alto delle entrate.
// Quanto spendi di solito serve solo a distribuire il tetto tra le categorie, non a deciderlo.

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

/** un controllo fatto sulla proposta, mostrato all'utente e passato all'AI */
export interface PlanRule {
  id: string
  label: string
  detail: string
  tone: 'good' | 'warn' | 'bad' | 'info'
}

export interface BudgetPlan {
  lines: BudgetLine[]
  /** tetto di spesa del mese: le righe più il margine */
  total: number
  /** la parte del tetto che non serve alle spese di sempre: resta libera per imprevisti e sfizi */
  margin: number
  income: number
  /** quanto resta da mettere da parte con questo budget */
  saving: number
  /** risparmio mensile che il piano cerca di lasciare */
  target: number
  note: string
  source: 'auto' | 'ai'
  rules: PlanRule[]
  /** percentuali sulle entrate */
  shares: { needs: number; wants: number; saving: number }
  /** manca il dato delle entrate: non si può fare un budget serio */
  needsIncome: boolean
}

const up5 = (c: number) => Math.ceil(c / 500) * 500
const near5 = (c: number) => Math.round(c / 500) * 500
const r = (c: number) => eur(c, { round: true })
const months1 = (n: number) => (Number.isFinite(n) ? n.toFixed(1).replace('.', ',') : 'molti')
const isHousing = (c: Category) => /casa|affitt|mutuo|bollett/i.test(c.name)

/** i controlli su un elenco di cifre: valgono per la proposta automatica e per quella dell'AI */
export function evaluatePlan(d: Data, lines: BudgetLine[], inc: ReturnType<typeof plannedIncome>, target: SavingTarget, margin = 0) {
  const income = inc.amount
  const em = emergency(d)
  const group = (id: string) => d.categories.find((c) => c.id === id)?.group
  const total = lines.reduce((s, l) => s + l.amount, 0) + margin
  const saving = income - total
  const needsTotal = lines.filter((l) => group(l.categoryId) === 'necessita').reduce((s, l) => s + l.amount, 0)
  const wantsTotal = lines.filter((l) => group(l.categoryId) !== 'necessita').reduce((s, l) => s + l.amount, 0)
  const housing = lines
    .filter((l) => {
      const c = d.categories.find((x) => x.id === l.categoryId)
      return c && isHousing(c)
    })
    .reduce((s, l) => s + l.amount, 0)
  const shares = { needs: needsTotal / income, wants: wantsTotal / income, saving: saving / income }

  const rules: PlanRule[] = []
  rules.push({
    id: 'entrate',
    label: 'Entrate nette',
    tone: 'info',
    detail: `${r(income)} al mese${inc.variable ? ` (sulle entrate variabili conto il 90% di ${r(inc.raw)}: così un mese storto non manda tutto all'aria)` : ''}. Tutto il resto è una percentuale di questa cifra.`,
  })
  rules.push({
    id: 'risparmio',
    label: 'Prima il risparmio',
    tone: saving <= 0 ? 'bad' : shares.saving >= 0.2 ? 'good' : shares.saving >= 0.1 ? 'info' : 'warn',
    detail:
      saving > 0
        ? `${r(saving)} al mese, il ${pct(shares.saving)} delle entrate (la regola 50/30/20 chiede almeno il 20%). Obiettivo calcolato così: ${target.reason}.`
        : `Con queste spese non resta niente da parte. Obiettivo calcolato così: ${target.reason}.`,
  })
  rules.push({
    id: 'necessita',
    label: 'Necessità: massimo 50%',
    tone: shares.needs > 0.5 ? 'warn' : 'good',
    detail:
      shares.needs > 0.5
        ? `Casa, spesa, bollette e trasporti ti costano ${r(needsTotal)}, il ${pct(shares.needs)} delle entrate: sopra la metà il budget diventa fragile. Qui si interviene con scelte grosse (casa, auto, entrate), non tagliando il caffè.`
        : `${r(needsTotal)}, il ${pct(shares.needs)} delle entrate: sotto il limite del 50%.`,
  })
  rules.push({
    id: 'desideri',
    label: 'Desideri: massimo 30%',
    tone: shares.wants > 0.3 ? 'warn' : 'good',
    detail: `${r(wantsTotal)}, il ${pct(shares.wants)} delle entrate${shares.wants > 0.3 ? ': è la parte che conviene ridurre per prima.' : '.'}`,
  })
  if (housing > 0)
    rules.push({
      id: 'casa',
      label: 'Casa: massimo 30%',
      tone: housing / income > 0.35 ? 'warn' : 'good',
      detail: `${r(housing)} tra affitto o mutuo e bollette, il ${pct(housing / income)} delle entrate${housing / income > 0.35 ? ': è il peso che più di tutti limita quello che puoi fare.' : '.'}`,
    })
  const dt = debtTotals(d)
  if (dt.worst && dt.worst.debt.rate > 0)
    rules.push({
      id: 'debiti',
      label: 'Debiti',
      tone: dt.worst.debt.rate >= 8 ? 'warn' : 'info',
      detail: `Le rate (${r(dt.monthly)} al mese) sono già dentro le spese. Quello che resta da parte conviene usarlo prima per chiudere ${dt.worst.debt.name} al ${dt.worst.debt.rate.toLocaleString('it-IT')}%: è un guadagno sicuro di quella percentuale.`,
    })
  if (!em.ok)
    rules.push({
      id: 'emergenza',
      label: 'Fondo emergenza',
      tone: em.months < 1 ? 'bad' : 'warn',
      detail: `Hai ${r(em.fund)}, cioè ${months1(em.months)} mesi di spese su ${em.targetMonths}. Finché non è pieno viene prima del resto: con ${r(saving)} al mese messi da parte ci vogliono circa ${Math.ceil(Math.max(0, em.target - em.fund) / Math.max(1, saving))} mesi per completarlo.`,
    })

  return { rules, shares, saving }
}

/**
 * Riporta un elenco di cifre sotto un tetto, nell'ordine giusto: prima i desideri (ne resta la parte `wantsKeep` del solito),
 * poi le necessità variabili (al massimo il 15% sotto il solito). Le spese fisse non si toccano. Restituisce true se ha dovuto tagliare.
 */
export function capLines(d: Data, lines: BudgetLine[], cap: number, wantsKeep = 0) {
  const group = (l: BudgetLine) => d.categories.find((c) => c.id === l.categoryId)?.group
  let excess = lines.reduce((s, l) => s + l.amount, 0) - cap
  if (excess <= 0) return false
  const shrink = (list: BudgetLine[], floor: (l: BudgetLine) => number) => {
    const room = list.reduce((s, l) => s + Math.max(0, l.amount - floor(l)), 0)
    if (room <= 0 || excess <= 0) return
    const cut = Math.min(excess, room)
    for (const l of list) l.amount -= Math.round((Math.max(0, l.amount - floor(l)) / room) * cut)
    excess -= cut
  }
  shrink(lines.filter((l) => group(l) !== 'necessita'), (l) => l.fixed + Math.max(0, l.usual - l.fixed) * wantsKeep)
  shrink(lines.filter((l) => group(l) === 'necessita'), (l) => l.fixed + Math.max(0, l.usual - l.fixed) * 0.85)
  return true
}

export function proposeBudgets(d: Data): BudgetPlan {
  const inc = plannedIncome(d)
  const income = inc.amount
  const avg = categoryAverages(d, 3)
  const fixedMap = fixedByCategory(d)
  const target = savingTarget(d)
  const base = (c: Category) => Math.max(avg.get(c.id) ?? 0, fixedMap.get(c.id) ?? 0)
  const relevant = d.categories.filter(
    (c) => !c.archived && c.group !== 'entrata' && (base(c) > 0 || d.budgets.some((b) => b.categoryId === c.id)),
  )

  if (income <= 0) {
    // senza entrate un "budget" sarebbe solo la copia delle spese: meglio dirlo
    return {
      lines: [],
      total: 0,
      margin: 0,
      income: 0,
      saving: 0,
      target: target.amount,
      note:
        'Per darti un budget sensato devo sapere quanto entra ogni mese: un budget si decide sulle entrate, non su quanto hai speso finora. ' +
        'Scrivi lo stipendio netto nel tuo profilo (o registralo tra i movimenti programmati) e torna qui.',
      source: 'auto',
      rules: [{ id: 'entrate', label: 'Entrate', tone: 'bad', detail: 'Non le conosco: senza entrate non posso calcolare nessuna percentuale.' }],
      shares: { needs: 0, wants: 0, saving: 0 },
      needsIncome: true,
    }
  }

  // 1) il risparmio si toglie per primo, ma solo fino a dove le spese incomprimibili lo permettono
  const floors = spendingFloors(d)

  // 2) necessità: le fisse restano, le variabili si avvicinano al 50% delle entrate ma non si tagliano oltre il 15%
  const needs = relevant.filter((c) => c.group === 'necessita')
  const needsFixed = needs.reduce((s, c) => s + (fixedMap.get(c.id) ?? 0), 0)
  const needsVar = Math.max(0, needs.reduce((s, c) => s + base(c), 0) - needsFixed)
  const needsVarRoom = Math.max(0, Math.round(income * 0.5) - needsFixed)
  const needsVarBudget = needsVar > 0 ? Math.max(Math.round(needsVar * 0.85), Math.min(needsVar, needsVarRoom)) : 0
  const needsFactor = needsVar > 0 ? needsVarBudget / needsVar : 1
  const needLines: BudgetLine[] = needs.map((c) => {
    const f = fixedMap.get(c.id) ?? 0
    const usual = avg.get(c.id) ?? 0
    const variable = Math.max(0, base(c) - f)
    const amount = Math.max(up5(f), near5(f + variable * needsFactor))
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
            ? `Di solito ${r(usual)}: un po' meno (${Math.round(cut * 100)}%) per fare spazio al risparmio.`
            : `Di solito ${r(usual)}: è una necessità, la lascio com'è.`,
    }
  })
  const needsTotal = needLines.reduce((s, l) => s + l.amount, 0)

  // 3) il risparmio prende quello che avanza fino all'obiettivo, lasciando ai desideri almeno metà del solito
  const wants = relevant.filter((c) => c.group === 'desideri')
  const wantsFixed = wants.reduce((s, c) => s + (fixedMap.get(c.id) ?? 0), 0)
  const wantsUsual = wants.reduce((s, c) => s + base(c), 0)
  const planned = Math.max(0, Math.min(target.amount, income - needsTotal - floors.wantsFloor))
  // 4) ai desideri quello che resta, mai più del 30% delle entrate né più del solito
  const room = Math.min(Math.max(income - needsTotal - planned, wantsFixed), wantsUsual, Math.round(income * 0.3))
  const factor = wantsUsual > 0 ? Math.min(1, Math.max(0, room) / wantsUsual) : 1
  const wantLines: BudgetLine[] = wants.map((c) => {
    const f = fixedMap.get(c.id) ?? 0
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

  // 5) ultima regola, quella che non si viola mai: il budget non può mangiarsi tutte le entrate.
  // Se le spese di sempre non ci stanno, si taglia anche sulle necessità variabili e lo si dice.
  const hardFloor = [...needLines, ...wantLines].reduce((s, l) => s + l.fixed, 0)
  const maxSpend = Math.round(income * 0.95)
  let squeezed = false
  const sum0 = [...needLines, ...wantLines].reduce((s, l) => s + l.amount, 0)
  if (sum0 > maxSpend && hardFloor < maxSpend) {
    const shrink = (maxSpend - hardFloor) / (sum0 - hardFloor)
    for (const l of [...needLines, ...wantLines]) l.amount = Math.max(l.fixed, Math.round((l.amount - l.fixed) * shrink) + l.fixed)
    squeezed = true
  }

  const lines = [...needLines.sort((a, b) => b.amount - a.amount), ...wantLines.sort((a, b) => b.amount - a.amount)]

  // 6) il tetto si decide dalle entrate, non dalle abitudini: è lo stesso budget consigliato del riquadro del mese.
  // Se le spese di sempre ci stanno larghe, la differenza resta libera; se sforano si riportano dentro
  const ceiling = suggestedBudget(d)
  if (capLines(d, lines, ceiling, 0.5)) for (const l of lines) l.amount = Math.max(l.fixed, Math.floor(l.amount / 500) * 500)
  const spending = lines.reduce((s, l) => s + l.amount, 0)
  const margin = Math.max(0, ceiling - spending)
  const total = spending + margin
  const saving = income - total
  const { rules, shares } = evaluatePlan(d, lines, inc, target, margin)

  const metTarget = saving >= target.amount * 0.95
  let note: string
  if (!lines.length)
    note = `Guadagni ${r(income)}: ti propongo di spendere al massimo ${r(total)} e metterne da parte ${r(saving)}. Quando avrai registrato qualche settimana di spese, qui lo dividerò anche tra le categorie.`
  else if (squeezed)
    note = `Le tue spese di sempre (${r(sum0)} al mese) superano quello che entra (${r(income)}). Queste cifre sono già tagliate al minimo e lasciano solo ${r(saving)}: per stare in piedi servono scelte grosse (casa, auto, abbonamenti) o entrate più alte, non piccole rinunce.`
  else if (saving <= 0)
    note = `Guadagni ${r(income)} e le spese che non si possono tagliare ne chiedono ${r(total)}: così non resta niente da parte. Prima di tagliare i piccoli sfizi guarda le voci grosse (casa, auto, abbonamenti) o le entrate.`
  else if (!metTarget)
    note = `Guadagni ${r(income)}: ti propongo di spendere al massimo ${r(total)} e metterne da parte ${r(saving)} (${pct(shares.saving)}), meno dei ${r(target.amount)} che sarebbero l'ideale, ma di più vorrebbe dire azzerare tutto quello che non è indispensabile. Per salire davvero servono le voci grosse: casa, auto, abbonamenti, o entrate più alte.`
  else
    note = `Guadagni ${r(income)}: ti propongo di spendere al massimo ${r(total)} e metterne da parte ${r(saving)}, cioè il ${pct(shares.saving)} delle entrate${target.goals ? ', abbastanza anche per i tuoi obiettivi' : ''}.${margin > 0 ? ` Le spese di sempre ne chiedono ${r(spending)}: ${r(margin)} restano liberi per imprevisti e sfizi.` : ''}`

  return { lines, total, margin, income, saving, target: target.amount, note, source: 'auto', rules, shares, needsIncome: false }
}

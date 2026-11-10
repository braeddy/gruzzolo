import type { Transaction } from './db'
import { addDays, daysBetween, daysInMonth, monthOf, shiftMonth, today } from './dates'
import {
  balances,
  budgetStatus,
  debtTotals,
  emergency,
  goalStatus,
  incomeRatios,
  monthBudget,
  monthFlow,
  monthSaved,
  monthSpending,
  monthTotals,
  monthlyEquivalent,
  pots,
  typical,
  type Data,
} from './finance'
import { savingTarget } from './budgetPlan'
import { eur } from './money'
import { groupAccountId } from './groups'

// Segnali oggettivi sui tuoi soldi: controlli fissi sui numeri, sempre uguali per tutti.
// L'AI li riceve e li commenta (check-up), ma non li inventa.

export type Tone = 'good' | 'warn' | 'bad' | 'info'

export interface Insight {
  id: string
  tone: Tone
  title: string
  text: string
  /** pagina dove intervenire */
  to?: string
}

const r = (c: number) => eur(c, { round: true })
const toneOrder: Record<Tone, number> = { bad: 0, warn: 1, info: 2, good: 3 }

export function insights(d: Data): Insight[] {
  const out: Insight[] = []
  const t = today()
  const month = monthOf(t)
  const day = Number(t.slice(8))
  const typ = typical(d)
  const cur = monthTotals(d, month)
  const flow = monthFlow(d, month)
  const spending = monthSpending(d, month)
  const em = emergency(d)
  const bal = balances(d)
  const cat = (id: string) => d.categories.find((c) => c.id === id)

  // il mese non torna: già adesso, oppure a questo ritmo
  if (flow.income > 0 && flow.room < 0)
    out.push({
      id: 'sotto-zero',
      tone: 'bad',
      title: `Questo mese escono ${r(-flow.room)} più di quanti ne entrano`,
      text: flow.fixedToCome > 0 ? `Contando anche i ${r(flow.fixedToCome)} di spese fisse ancora da pagare. Rimanda tutto ciò che non è necessario.` : 'Rimanda tutto ciò che non è necessario fino al mese prossimo.',
      to: '/movimenti',
    })
  else if (spending.limit && flow.expense <= spending.limit.amount && day >= 5 && spending.forecastFree < 0)
    out.push({
      id: 'fine-mese',
      tone: 'warn',
      title: `A questo ritmo superi il budget di ${r(-spending.forecastFree)}`,
      text: spending.free > 0 ? `Per restarci puoi spendere circa ${r(spending.perDay)} al giorno fino a fine mese.` : 'Con le spese fisse ancora da pagare il budget è già finito: rimanda quello che non è necessario.',
      to: '/movimenti',
    })

  // ritmo di spesa del mese
  if (typ.expense > 0 && day >= 5) {
    const expected = (typ.expense * day) / daysInMonth(month)
    const ratio = cur.expense / expected
    if (ratio > 1.15 && cur.expense - expected > 3000)
      out.push({
        id: 'ritmo',
        tone: 'warn',
        title: `Stai spendendo il ${Math.round((ratio - 1) * 100)}% più del solito`,
        text: `A oggi di solito sei intorno a ${r(expected)}, questo mese sei a ${r(cur.expense)}.`,
        to: '/movimenti',
      })
    else if (ratio < 0.85 && day >= 10)
      out.push({ id: 'ritmo', tone: 'good', title: 'Mese sotto controllo', text: `Hai speso ${r(cur.expense)}, meno dei circa ${r(expected)} soliti a questo punto del mese.` })
  }

  // categorie che stanno esplodendo rispetto alla media degli ultimi 3 mesi
  const past = [1, 2, 3].map((i) => monthTotals(d, shiftMonth(month, -i))).filter((m) => m.count > 0)
  if (past.length >= 2) {
    const spikes: { name: string; now: number; avg: number }[] = []
    for (const [id, now] of cur.byCategory) {
      const avg = past.reduce((s, m) => s + (m.byCategory.get(id) ?? 0), 0) / past.length
      if (now > avg * 1.5 && now - avg > 3000) spikes.push({ name: `${cat(id)?.emoji ?? ''} ${cat(id)?.name ?? 'Senza categoria'}`.trim(), now, avg })
    }
    for (const s of spikes.sort((a, b) => b.now - b.avg - (a.now - a.avg)).slice(0, 2))
      out.push({
        id: `picco-${s.name}`,
        tone: 'warn',
        title: `${s.name}: ${r(s.now)} questo mese`,
        text: s.avg < 100 ? 'Di solito non spendi niente in questa categoria.' : `Di solito spendi circa ${r(s.avg)} al mese in questa categoria.`,
        to: '/movimenti',
      })
  }

  // budget totale del mese
  const mb = monthBudget(d, month)
  if (mb.total > 0) {
    if (mb.spent > mb.total)
      out.push({ id: 'budget-mese', tone: 'bad', title: 'Budget del mese superato', text: `Hai speso ${r(mb.spent)} su ${r(mb.total)}.`, to: '/impostazioni/budget' })
    else if (day >= 5 && mb.spent > mb.expected * 1.1 && mb.spent - mb.expected > 2000 && !out.some((x) => x.id === 'fine-mese'))
      out.push({
        id: 'budget-mese',
        tone: 'warn',
        title: 'Stai consumando il budget troppo in fretta',
        text: `A oggi saresti in linea con ${r(mb.expected)}, hai già speso ${r(mb.spent)}.${spending.free > 0 ? ` Restano ${r(spending.free)} per ${mb.daysLeft} giorni.` : ''}`,
        to: '/impostazioni/budget',
      })
  }

  // il budget che si è dato regge rispetto a quanto guadagna?
  if (mb.total > 0 && typ.income > 0) {
    const resta = typ.income - mb.total
    if (resta <= 0)
      out.push({
        id: 'budget-entrate',
        tone: 'bad',
        title: 'Il budget del mese si mangia tutto lo stipendio',
        text: `Hai messo un tetto di ${r(mb.total)} con entrate di ${r(typ.income)}: così non resta niente da parte. Rifai la proposta: parte dalle entrate e lascia la quota di risparmio.`,
        to: '/impostazioni/budget',
      })
    else if (resta < typ.income * 0.1)
      out.push({
        id: 'budget-entrate',
        tone: 'warn',
        title: `Il budget ti lascia da parte solo il ${Math.round((resta / typ.income) * 100)}%`,
        text: `Tetto di ${r(mb.total)} su ${r(typ.income)} di entrate: restano ${r(resta)} al mese. Il riferimento è almeno il 20%.`,
        to: '/impostazioni/budget',
      })
  }

  // budget delle categorie
  for (const b of budgetStatus(d, month)) {
    // sforato solo se si va oltre: arrivare esattamente al limite vuol dire "finito"
    if (b.spent > b.budget.monthly)
      out.push({
        id: `budget-${b.budget.categoryId}`,
        tone: 'bad',
        title: `Budget ${b.category!.name} sforato`,
        text: `Spesi ${r(b.spent)} su ${r(b.budget.monthly)}: ${r(b.spent - b.budget.monthly)} in più.`,
        to: '/impostazioni/budget',
      })
    else if (b.spent === b.budget.monthly && b.spent > 0 && day < daysInMonth(month))
      out.push({
        id: `budget-${b.budget.categoryId}`,
        tone: 'warn',
        title: `Budget ${b.category!.name} finito`,
        text: `Hai usato tutti i ${r(b.budget.monthly)}: fino a fine mese meglio non spendere altro qui.`,
        to: '/impostazioni/budget',
      })
    else if (b.ratio >= 0.85 && day < 25)
      out.push({
        id: `budget-${b.budget.categoryId}`,
        tone: 'warn',
        title: `Budget ${b.category!.name} quasi finito`,
        text: `Restano ${r(b.left)} e mancano ${daysInMonth(month) - day} giorni alla fine del mese.`,
        to: '/impostazioni/budget',
      })
  }

  // tasso di risparmio
  if (typ.income > 0 && typ.monthsOfData >= 2) {
    const rate = typ.surplus / typ.income
    if (rate < 0)
      out.push({ id: 'risparmio', tone: 'bad', title: 'Spendi più di quanto guadagni', text: `In media ${r(-typ.surplus)} al mese in più delle entrate: stai usando i risparmi.` })
    else if (rate < 0.1)
      out.push({ id: 'risparmio', tone: 'warn', title: `Risparmi solo il ${Math.round(rate * 100)}% delle entrate`, text: 'Un obiettivo sano è almeno il 10-20%. Guarda le spese fisse e gli abbonamenti.' })
    else if (rate >= 0.2)
      out.push({ id: 'risparmio', tone: 'good', title: `Risparmi il ${Math.round(rate * 100)}% delle entrate`, text: `Circa ${r(typ.surplus)} al mese: ottimo ritmo.` })
  }

  // abbonamenti e spese fisse
  const subs = d.recurring.filter((x) => x.active && x.kind === 'uscita' && /abbonament/i.test(cat(x.categoryId ?? '')?.name ?? ''))
  const subsMonthly = subs.reduce((s, x) => s + monthlyEquivalent(x), 0)
  if (subs.length && typ.income > 0 && subsMonthly / typ.income > 0.05)
    out.push({
      id: 'abbonamenti',
      tone: 'warn',
      title: `Abbonamenti: ${r(subsMonthly)} al mese`,
      text: `Sono ${r(subsMonthly * 12)} l'anno (${Math.round((subsMonthly / typ.income) * 100)}% delle entrate). Controlla quelli che usi poco.`,
      to: '/impostazioni/ricorrenti',
    })
  if (typ.income > 0 && typ.fixed / typ.income > 0.6)
    out.push({
      id: 'fisse',
      tone: 'warn',
      title: `Le spese fisse sono il ${Math.round((typ.fixed / typ.income) * 100)}% delle entrate`,
      text: 'Resta poco margine per imprevisti e risparmio: valuta cosa rinegoziare (affitto, bollette, assicurazioni, telefono).',
      to: '/impostazioni/ricorrenti',
    })

  // le quote delle regole classiche: necessità max 50%, casa max 30% delle entrate
  const ratios = incomeRatios(d)
  if (ratios.known) {
    if (ratios.needsShare > 0.5)
      out.push({
        id: 'quota-necessita',
        tone: 'warn',
        title: `Le necessità sono il ${Math.round(ratios.needsShare * 100)}% delle entrate`,
        text: `Casa, spesa, bollette e trasporti ti costano ${r(ratios.needs)} al mese. La regola 50/30/20 dice di stare entro metà delle entrate: sopra, il budget si rompe al primo imprevisto.`,
        to: '/impostazioni/budget',
      })
    if (ratios.housingShare > 0.35)
      out.push({
        id: 'quota-casa',
        tone: 'warn',
        title: `La casa pesa il ${Math.round(ratios.housingShare * 100)}% delle entrate`,
        text: `Tra affitto o mutuo e bollette sono ${r(ratios.housing)} al mese, sopra il 30% consigliato: è la voce che più di tutte limita quello che puoi fare.`,
      })
  }

  // è arrivato lo stipendio: il momento giusto per mettere da parte, prima di spendere
  const ms = monthSaved(d, month)
  const pot = pots(d).find((p) => p.isEmergency) ?? pots(d)[0]
  if (ms.payday && pot && typ.income > 0 && daysBetween(ms.payday, t) <= 5 && ms.early === 0) {
    const target = savingTarget(d).amount
    if (target > 0)
      out.push({
        id: 'paga-prima-te',
        tone: 'info',
        title: `È arrivato lo stipendio: metti via ${r(target)}`,
        text: `Spostarli adesso in «${pot.name}» è l'unico modo che funziona davvero: quello che resta a fine mese non resta mai.`,
        to: `/movimenti/nuovo?tipo=trasferimento&verso=${pot.id}&importo=${(target / 100).toFixed(2).replace('.', ',')}`,
      })
  }

  // debiti: prima quelli cari, poi il peso delle rate
  const dt = debtTotals(d)
  if (dt.worst && dt.worst.debt.rate >= 8)
    out.push({
      id: 'debito-caro',
      tone: 'bad',
      title: `Debito caro: ${dt.worst.debt.name} al ${dt.worst.debt.rate.toLocaleString('it-IT')}%`,
      text: `Ti costa ${r(dt.worst.status.monthlyInterest)} al mese di soli interessi: chiudere prima questo è il risparmio più sicuro che hai.`,
      to: `/debiti/${dt.worst.debt.id}`,
    })
  if (dt.open.some((x) => x.status.stuck))
    out.push({
      id: 'debito-fermo',
      tone: 'bad',
      title: 'Una rata non copre nemmeno gli interessi',
      text: 'Pagando così il debito non scende mai e continua a crescere. Alza la rata o parla con chi te l’ha prestato.',
      to: '/debiti',
    })
  if (typ.income > 0 && dt.monthly > 0) {
    const share = dt.monthly / typ.income
    if (share > 0.3)
      out.push({
        id: 'rate-pesanti',
        tone: 'warn',
        title: `Le rate sono il ${Math.round(share * 100)}% delle entrate`,
        text: `${r(dt.monthly)} al mese di rate su ${r(typ.income)}. Sopra il 30% anche le banche smettono di prestare: prima di aggiungere rate, chiudine una.`,
        to: '/debiti',
      })
  }

  // fondo emergenza
  if (typ.expense > 0) {
    if (!em.flagged && em.fund === 0)
      out.push({
        id: 'emergenza',
        tone: 'warn',
        title: 'Nei salvadanai non c’è un fondo emergenza',
        text: `Se non ce l’hai è la prima cosa da costruire: obiettivo ${em.targetMonths} mesi di spese, cioè circa ${r(em.target)}.`,
        to: '/conti/nuovo?tipo=salvadanaio&emergenza=1',
      })
    else if (!em.ok)
      out.push({
        id: 'emergenza',
        tone: em.months < 1 ? 'bad' : 'warn',
        title: `Fondo emergenza: ${em.months.toFixed(1).replace('.', ',')} mesi su ${em.targetMonths}`,
        text: `Mancano circa ${r(em.target - em.fund)} per essere tranquillo.`,
        to: '/obiettivi',
      })
    else out.push({ id: 'emergenza', tone: 'good', title: 'Fondo emergenza completo', text: `Copre ${Number.isFinite(em.months) ? Math.floor(em.months) : 'molti'} mesi di spese.` })
  }

  // obiettivi in ritardo
  for (const p of pots(d)) {
    const g = goalStatus(d, p)
    if (g.target > 0 && g.remaining > 0 && g.monthsLeft !== null && g.pace < g.required * 0.95)
      out.push({
        id: `obiettivo-${p.id}`,
        tone: 'warn',
        title: `${p.emoji} ${p.name} è in ritardo`,
        text: `Servono ${r(g.required)} al mese per arrivarci in tempo, ora metti da parte circa ${r(g.pace)}.`,
        to: `/conti/${p.id}`,
      })
  }

  // i conti con gli amici dei gruppi
  for (const g of d.groups) {
    const v = bal.get(groupAccountId(g.id)) ?? 0
    if (v <= -500)
      out.push({
        id: `gruppo-${g.id}`,
        tone: 'info',
        title: `Devi ${r(-v)} nel gruppo ${g.emoji} ${g.name}`,
        text: 'Quando restituisci i soldi, segnalo nel gruppo con «Ho pagato».',
        to: `/gruppi/${g.id}`,
      })
    else if (v >= 2000)
      out.push({
        id: `gruppo-${g.id}`,
        tone: 'info',
        title: `Ti devono ${r(v)} nel gruppo ${g.emoji} ${g.name}`,
        text: 'Sono soldi che hai anticipato: dal gruppo puoi ricordarlo a chi te li deve.',
        to: `/gruppi/${g.id}`,
      })
  }

  // spese insolite recenti
  for (const tx of unusual(d).slice(0, 2))
    out.push({
      id: `insolita-${tx.tx.id}`,
      tone: 'info',
      title: `Spesa insolita: ${r(tx.tx.amount)}`,
      text: `${tx.tx.note || cat(tx.tx.categoryId ?? '')?.name || 'Spesa'}: di solito in questa categoria spendi circa ${r(tx.median)} alla volta.`,
      to: `/movimento/${tx.tx.id}`,
    })

  return out.sort((a, b) => toneOrder[a.tone] - toneOrder[b.tone])
}

/** spese degli ultimi 14 giorni molto sopra il solito per la loro categoria */
export function unusual(d: Data) {
  const from = addDays(today(), -14)
  const out: { tx: Transaction; median: number }[] = []
  for (const tx of d.transactions) {
    if (tx.date < from || tx.kind !== 'uscita' || tx.recurringId || tx.amount < 5000) continue
    const median = categoryMedian(d, tx.categoryId, tx.id)
    if (median && tx.amount > median * 3) out.push({ tx, median })
  }
  return out.sort((a, b) => b.tx.amount - a.tx.amount)
}

function categoryMedian(d: Data, categoryId: string | undefined, exclude?: string) {
  const values = d.transactions
    .filter((t) => t.kind === 'uscita' && t.categoryId === categoryId && t.id !== exclude && !t.recurringId)
    .map((t) => t.amount)
    .sort((a, b) => a - b)
  if (values.length < 4) return null
  return values[Math.floor(values.length / 2)]
}

/** contesto oggettivo di un singolo movimento: quanto pesa e come si confronta con il solito */
export function txContext(d: Data, tx: Transaction) {
  const lines: { tone: Tone; text: string }[] = []
  if (tx.kind !== 'uscita') return lines
  const typ = typical(d)
  const cat = d.categories.find((c) => c.id === tx.categoryId)
  if (typ.income > 0) {
    const share = tx.amount / typ.income
    lines.push({ tone: share > 0.25 ? 'warn' : 'info', text: `Vale il ${share < 0.01 ? 'meno dell’1' : Math.round(share * 100)}% delle tue entrate mensili.` })
  }
  const median = categoryMedian(d, tx.categoryId, tx.id)
  if (median) {
    const ratio = tx.amount / median
    lines.push({
      tone: ratio > 3 ? 'warn' : 'info',
      text:
        ratio > 1.5
          ? `È ${ratio.toFixed(1).replace('.', ',')} volte la tua spesa tipica in ${cat?.name ?? 'questa categoria'} (${r(median)}).`
          : ratio < 0.67
            ? `Meno della tua spesa tipica in ${cat?.name ?? 'questa categoria'} (${r(median)}).`
            : `In linea con la tua spesa tipica in ${cat?.name ?? 'questa categoria'} (${r(median)}).`,
    })
  }
  const m = monthTotals(d, monthOf(tx.date))
  const inCat = m.byCategory.get(tx.categoryId ?? '') ?? 0
  if (cat && inCat > tx.amount) lines.push({ tone: 'info', text: `Nel mese hai speso in tutto ${r(inCat)} in ${cat.name}.` })
  const budget = d.budgets.find((b) => b.categoryId === tx.categoryId)
  if (budget && budget.monthly > 0)
    lines.push({
      tone: inCat > budget.monthly ? 'bad' : inCat > budget.monthly * 0.85 ? 'warn' : 'good',
      text: inCat > budget.monthly ? `Budget del mese sforato di ${r(inCat - budget.monthly)}.` : `Budget del mese: restano ${r(budget.monthly - inCat)}.`,
    })
  if (cat?.group === 'desideri' && typ.income > 0) {
    const hours = tx.amount / (typ.income / 160)
    if (hours >= 2) lines.push({ tone: 'info', text: `Sono circa ${Math.round(hours)} ore del tuo lavoro.` })
  }
  return lines
}

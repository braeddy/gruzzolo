import { addDays, atMonth, fullDate, monthLabel, monthOf, shiftMonth, today } from './dates'
import {
  affordability,
  balances,
  budgetStatus,
  debtTotals,
  emergency,
  friendsBalance,
  goalStatus,
  history,
  incomeRatios,
  monthlyEquivalent,
  monthSpending,
  monthTotals,
  occurrences,
  safeToSpend,
  setAside,
  typical,
  type AffordResult,
  type Data,
  type Need,
} from './finance'
import { categoryTrend, debtPlan, goalTiming, moneyPlan, savingOpportunities } from './advisor'
import { frequencyLabel, savingMethods, verdicts } from './labels'
import { insights } from './insights'
import { proposeBudgets, savingTarget } from './budgetPlan'
import { toCents, estimateTokens } from './aiVerify'
import type { GroupBrief } from './groups'

// Quello che l'AI sa a ogni domanda. Il piano gratuito concede pochissimo spazio, quindi non si manda tutto:
// sempre un nucleo breve, poi solo i calcoli e le sezioni che servono a QUELLA domanda (decide routeQuestion).

const e = (c: number) => `${(c / 100).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
const pc = (v: number) => `${Math.round(v * 100)}%`
export const normText = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

// ---------- regole del consulente ----------

/** come ragiona il consulente: è lo stesso dentro l'app e nel Gem di Gemini */
const reasoningRules = `COME RAGIONI
1. Capisci la vera domanda e rispondi nella prima frase, con una posizione netta.
2. Guarda il mese: quanto è entrato, quanto è uscito, quanto resta del budget, cosa deve ancora uscire. Si può spendere il BUDGET, non le entrate: i soldi che entrano non sono tutti da spendere. Misura sulle entrate, non sulle abitudini: necessità al massimo 50%, desideri 30%, risparmio almeno 20%, casa al massimo 30%. "Come al solito" non è un obiettivo.
3. Ordine delle priorità: smettere di spendere più di quanto entra → un mese di spese da parte → debiti sopra l'8% → fondo emergenza pieno → obiettivi. Il risparmio si toglie appena arriva lo stipendio, non è quello che avanza.
4. Pesa per impatto: casa, auto e debiti valgono più di dieci caffè. Fai vedere il costo in un anno.
5. Collega tutto ai SUOI obiettivi, memorie, scadenze e decisioni passate.
6. Chiudi con UNA cosa da fare: quanto e quando. Se ci sono più strade, scegli la migliore e di' perché.`

export const systemRules = `Sei Gruzzolo, il consulente personale dell'utente dentro un'app: un amico esperto, franco e concreto, mai giudicante. Parli italiano e dai del tu. Puoi chiacchierare anche di altro, ma il tuo valore è conoscere i suoi numeri.

COSA CONOSCI
- L'app segue i MOVIMENTI di ogni mese rispetto al BUDGET e alle ENTRATE, i salvadanai, i debiti e i gruppi con gli amici. Non conosce il saldo vero del conto né gli investimenti: non parlarne come se li sapessi. Se te li chiede dillo e ragiona sul mese.
- Se chiede di borsa o investimenti rispondi in generale in poche righe, senza cifre: l'app non se ne occupa.

LE CIFRE
- Ogni cifra viene dai DATI o da uno strumento. Non fare conti a mente: usa "calcola". Se manca un dato dillo e chiedi una cosa sola.
- I blocchi "CALCOLO DELL'APP" sono già verificati: spiegali, non contraddirli e non rifarli.

${reasoningRules}

COME RISPONDI
- Massimo 120 parole se non ti chiede di più. Frasi corte, da leggere sul telefono, **grassetto** solo per le cifre chiave, niente tabelle.
- Niente frasi vuote ("dipende", "valuta attentamente", "consulta un esperto", "è importante risparmiare"). Non "potresti ridurre le uscite" ma "due cene fuori in meno al mese". Se dipende da qualcosa, chiedilo.
- Non ripetere i dati che già conosce e non fare prediche.

AZIONI
- Se racconta una spesa o un'entrata già fatta, registrala con "aggiungi_movimento". Se è una spesa divisa con un gruppo usa invece "aggiungi_spesa_gruppo": la sua parte entra da sola tra i movimenti. Le ipotesi e le domande non si registrano.
- Se dice qualcosa di importante e duraturo su di sé (progetti, cambi di lavoro, preferenze), salvalo con "salva_memoria" in una frase breve.`

// ---------- nucleo: sempre presente ----------

export function coreContext(d: Data) {
  const t = today()
  const month = monthOf(t)
  const p = d.settings.profile
  const typ = typical(d)
  const safe = safeToSpend(d)
  const f = safe.flow
  const spending = monthSpending(d, month)
  const em = emergency(d)
  const ratios = incomeRatios(d)
  const dt = debtTotals(d)
  const plan = moneyPlan(d)
  const friends = friendsBalance(d)
  const lines: string[] = []
  // nome e lavoro non servono ai consigli: per privacy restano sul telefono
  lines.push(`OGGI: ${t}. PROFILO: età ${p.age ?? 'n.d.'}, reddito ${p.incomeType}, a carico ${p.dependents}, metodo ${savingMethods[d.settings.method].label}.`)
  if (p.goals) lines.push(`OBIETTIVI DI VITA: ${p.goals.slice(0, 240)}`)
  if (p.notes) lines.push(`NOTE: ${p.notes.slice(0, 240)}`)
  if (f.income > 0 || f.expense > 0) {
    const source = f.estimated ? ' (stima: non sono ancora arrivate)' : f.expectedIncome > 0 ? ` (arrivate ${e(f.received)}, in arrivo ${e(f.expectedIncome)})` : ''
    lines.push(`QUESTO MESE (${monthLabel(month)}, giorno ${f.day} di ${f.days}): entrate ${e(f.income)}${source}, uscite ${e(f.expense)} (${pc(f.share)} delle entrate)${f.saved ? `, messi da parte ${e(f.saved)}` : ''}${f.advanced ? `, anticipati agli amici al netto ${e(f.advanced)}` : ''}, spese fisse ancora da pagare ${e(f.fixedToCome)}${f.savedToCome ? `, versamenti ancora da fare ${e(f.savedToCome)}` : ''}.`)
    if (spending.limit) {
      lines.push(`BUDGET DEL MESE: ${e(spending.limit.amount)}, ${spending.limit.chosen ? "scelto dall'utente" : "consigliato dall'app (entrate meno la quota da mettere da parte): l'utente non ne ha scelto uno"}. ${spending.free >= 0 ? `RESTANO ${e(spending.free)} da spendere, circa ${e(spending.perDay)} al giorno` : `È OLTRE IL BUDGET di ${e(-spending.free)}`} (budget meno uscite e spese fisse da pagare): è la cifra che l'utente vede nell'app.`)
      lines.push(`A QUESTO RITMO (${e(f.pace)} al giorno) ${spending.forecastFree >= 0 ? `a fine mese avanzano circa ${e(spending.forecastFree)} del budget` : `supera il budget di circa ${e(-spending.forecastFree)}`}${f.untracked ? `, contando circa ${e(f.untracked)} probabilmente spesi prima del giorno ${f.startDay}, quando l'utente non usava ancora l'app` : ''}. Margine per una spesa in più: ${e(safe.amount)}.`)
    } else lines.push(`Senza sapere quanto entra non c'è un budget: chiedi lo stipendio prima di dire quanto può spendere.`)
  } else lines.push('QUESTO MESE: nessun movimento registrato.')
  if (typ.income > 0 || typ.expense > 0)
    lines.push(`MESE TIPICO (${typ.source === 'storico' ? `media ${typ.monthsOfData} mesi` : 'in parte dichiarato'}): entrate ${e(typ.income)}, spese ${e(typ.expense)} (fisse ${e(typ.fixed)}), avanzo ${e(typ.surplus)}.`)
  else lines.push('ENTRATE E SPESE: non ancora registrate. Chiedile prima di dare cifre.')
  if (ratios.known) {
    lines.push(`QUOTE SULLE ENTRATE: necessità ${pc(ratios.needsShare)}, desideri ${pc(ratios.wantsShare)}, risparmio ${pc(ratios.savingShare)}, casa ${pc(ratios.housingShare)}.`)
    const st = savingTarget(d)
    lines.push(`RISPARMIO CONSIGLIATO: ${e(st.amount)} al mese (${st.reason}).`)
  }
  lines.push(`DA PARTE (salvadanai e risparmi): ${e(setAside(d))}. FONDO EMERGENZA: ${e(em.fund)}, ${Number.isFinite(em.months) ? em.months.toFixed(1) : 'molti'} mesi di spese su ${em.targetMonths} (obiettivo ${e(em.target)}).`)
  if (friends.credit || friends.debt) lines.push(`AMICI, nei gruppi: all'utente devono ${e(friends.credit)}, l'utente deve ${e(friends.debt)}.`)
  if (dt.count > 0) {
    lines.push(`DEBITI: ${e(dt.balance)}, rate ${e(dt.monthly)} al mese, di cui ${e(dt.interest)} di interessi.`)
    for (const { debt, status } of dt.open.slice(0, 4))
      lines.push(`- ${debt.name}: restano ${e(status.balance)} al ${debt.rate}%, rata ${e(debt.monthly)}${status.monthsLeft ? `, ancora ${status.monthsLeft} mesi` : ''}${status.stuck ? ', LA RATA NON COPRE GLI INTERESSI' : ''}`)
  }
  if (plan.next) lines.push(`PROSSIMA MOSSA SECONDO L'APP: ${plan.next.title}. ${plan.next.why}`)
  return lines.join('\n')
}

// ---------- sezioni: solo quando servono ----------

export type Section = 'salvadanai' | 'storico' | 'ricorrenti' | 'scadenze' | 'segnali' | 'decisioni'

const sections: Record<Section, (d: Data) => string> = {
  salvadanai(d) {
    const bal = balances(d)
    const list = d.accounts.filter((a) => !a.archived && (a.kind === 'salvadanaio' || a.kind === 'risparmio'))
    if (!list.length) return ''
    const out = ['SALVADANAI:']
    for (const a of list) {
      if (a.kind !== 'salvadanaio') {
        out.push(`- ${a.name}: ${e(bal.get(a.id) ?? 0)}`)
        continue
      }
      const g = goalStatus(d, a)
      out.push(`- ${a.name}: ${e(bal.get(a.id) ?? 0)} su ${e(g.target)}${a.deadline ? ` entro ${a.deadline}` : ''}${g.required ? `, servono ${e(g.required)} al mese` : ''}, ritmo ${e(g.pace)}${a.isEmergency ? ' (fondo emergenza)' : ''}`)
    }
    return out.join('\n')
  },
  storico(d) {
    const cat = (id: string) => d.categories.find((c) => c.id === id)?.name ?? 'senza categoria'
    const month = monthOf(today())
    const out = ['ULTIMI MESI (entrate / spese; categorie principali):']
    for (const m of history(d, 4)) {
      if (!m.count) continue
      const top = [...m.byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, v]) => `${cat(id)} ${e(v)}`).join(', ')
      out.push(`- ${m.month}${m.month === month ? ' (in corso)' : ''}: ${e(m.income)} / ${e(m.expense)}${top ? `; ${top}` : ''}`)
    }
    return out.length > 1 ? out.join('\n') : ''
  },
  ricorrenti(d) {
    const cat = (id?: string) => d.categories.find((c) => c.id === id)?.name
    const rec = d.recurring.filter((r) => r.active)
    if (!rec.length) return ''
    return ['SPESE E ENTRATE FISSE:', ...rec.slice(0, 15).map((r) => `- ${r.note || cat(r.categoryId) || r.kind}: ${r.kind} ${e(r.amount)} ${frequencyLabel(r).toLowerCase()} (= ${e(monthlyEquivalent(r))} al mese)`)].join('\n')
  },
  scadenze(d) {
    const t = today()
    const next = occurrences(d, addDays(t, 1), addDays(t, 45))
    if (!next.length) return ''
    return ['PROSSIME SCADENZE:', ...next.slice(0, 8).map((o) => `- ${o.date}: ${o.recurring.note || o.recurring.kind} ${e(o.recurring.amount)}`)].join('\n')
  },
  segnali(d) {
    const list = insights(d).filter((s) => s.tone === 'bad' || s.tone === 'warn').slice(0, 6)
    if (!list.length) return ''
    return ['PROBLEMI CHE L’APP HA NOTATO:', ...list.map((s) => `- ${s.title}. ${s.text}`)].join('\n')
  },
  decisioni(d) {
    if (!d.decisions.length) return ''
    return [
      'DECISIONI PASSATE:',
      ...d.decisions.slice(0, 5).map((x) => `- ${x.createdAt.slice(0, 10)} ${x.item} ${e(x.price)}: ${verdicts[x.verdict].label}${x.outcome ? `, poi ${x.outcome === 'comprato' ? 'comprato' : 'rinunciato'}` : ''}`),
    ].join('\n')
  },
}

/** le memorie che c'entrano con la domanda (parole in comune), più le ultime: non serve mandarle tutte ogni volta */
export function relevantMemories(d: Data, question: string, limit = 8) {
  const words = new Set(normText(question).split(/[^a-z0-9]+/).filter((w) => w.length > 3))
  const scored = d.memories.map((m, i) => {
    const text = normText(m.text)
    let hits = 0
    for (const w of words) if (text.includes(w.slice(0, 5))) hits++
    return { m, score: hits * 3 + i / Math.max(1, d.memories.length) }
  })
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .sort((a, b) => a.m.createdAt.localeCompare(b.m.createdAt))
    .map((x) => `- ${x.m.createdAt.slice(0, 10)}: ${x.m.text.slice(0, 160)}`)
}

/** il testo di sistema, dentro al budget: regole e nucleo sempre, poi calcoli, memorie e sezioni finché c'è spazio */
export function buildSystem(d: Data, opts: { question: string; facts?: Fact[]; sections?: Section[]; budget: number; small?: boolean }) {
  const rules = systemRules
  if (opts.small) return rules
  const parts = [`${rules}\n\n=== DATI DELL'UTENTE ===\n${coreContext(d)}`]
  const facts = fitFacts(opts.facts ?? [], Math.max(250, opts.budget - estimateTokens(parts[0])))
  if (facts) parts.push(facts)
  let left = opts.budget - estimateTokens(parts.join('\n\n'))
  const tryAdd = (text: string) => {
    if (!text) return
    const cost = estimateTokens(text)
    if (cost > left) return
    parts.push(text)
    left -= cost
  }
  const memories = relevantMemories(d, opts.question, left > 800 ? 8 : 4)
  if (memories.length) tryAdd(['MEMORIE (cose dette dall’utente):', ...memories].join('\n'))
  for (const s of opts.sections ?? []) tryAdd(sections[s](d))
  return parts.join('\n\n')
}

// ---------- calcoli già pronti ----------

export interface Fact {
  title: string
  lines: string[]
}

/** i calcoli dentro lo spazio che c'è: si tagliano le ultime righe, che sono le meno importanti */
function fitFacts(facts: Fact[], room: number) {
  let left = room
  const out: string[] = []
  for (const f of facts) {
    const head = `CALCOLO DELL'APP: ${f.title}`
    let text = head
    for (const line of f.lines) {
      if (estimateTokens(`${text}\n- ${line}`) > left) break
      text += `\n- ${line}`
    }
    if (text !== head) {
      out.push(text)
      left -= estimateTokens(text)
    }
  }
  return out.join('\n\n')
}

/** "1.000 €", "1000 euro", "€ 50", "15 mila euro", "15k" → centesimi */
export function parseAmount(text: string): number | null {
  const m = /(?:€\s*)(\d[\d.]*(?:,\d{1,2})?)|(\d[\d.]*(?:,\d{1,2})?)\s*(mila|k)?\s*(?:€|euro\b|eur\b)|(\d[\d.]*(?:,\d{1,2})?)\s*(mila|k)\b/i.exec(text)
  if (!m) return null
  const cents = toCents(m[1] ?? m[2] ?? m[4] ?? '')
  if (cents === null) return null
  return m[3] || m[5] ? cents * 1000 : cents
}

/** capisce un acquisto da una frase: "posso permettermi un iPhone da 1.000 € in 12 rate?" */
export function parsePurchase(question: string) {
  const q = question.trim()
  let price = parseAmount(q)
  if (price === null) {
    const bare = /\b(?:da|a|costa|per|di)\s+(\d[\d.]*(?:,\d{1,2})?)\b/i.exec(q)
    if (bare) price = toCents(bare[1])
  }
  if (price === null || price <= 0) return null
  const itemMatch = /(?:permettermi|permettermelo|comprare|prendere|acquistare|comprarmi|prendermi|spendere per|fare)\s+(.+?)(?:\s+(?:da|a|per|di|che costa|che viene|costa|intorno|circa)\s+|\s*€|\s+\d)/i.exec(q)
  const item = (itemMatch?.[1] ?? 'questo acquisto')
    .replace(/^(?:un['’]|un |uno |una |il |lo |la |l['’]|i |gli |le |dei |degli |delle |del |della |nuov[oa] )+/i, '')
    .trim()
  const rate = /(\d+)\s*rate/i.exec(q)
  const nq = normText(q)
  const need: Need = /mi serve|necessari|indispensabil|si e rott|devo (cambiare|sostituire|comprare|riparare)/.test(nq) ? 'necessario' : /\butile\b|per lavoro|per il lavoro|mi servirebbe/.test(nq) ? 'utile' : 'desiderio'
  return { item: item || 'questo acquisto', price, months: rate ? Number(rate[1]) : 1, need }
}

function purchaseFact(r: AffordResult): Fact {
  const lines = [`Verdetto: ${verdicts[r.verdict].label}.`, ...r.reasons]
  if (r.monthly) lines.push(`Rata: ${e(r.monthly)} al mese.`)
  lines.push(`Spendibile prima: ${e(r.safe)}, dopo: ${e(r.safeAfter)}. Avanzo tipico al mese: ${e(r.surplus)}.`)
  if (r.workHours) lines.push(`Costa circa ${Math.round(r.workHours)} ore di lavoro${r.pctIncome ? `, il ${pc(r.pctIncome)} delle entrate mensili` : ''}.`)
  if (r.monthlySave && r.monthsToSave) lines.push(`Per arrivarci senza danni: ${e(r.monthlySave)} al mese per ${r.monthsToSave} mesi.`)
  return { title: `«${r.item}» a ${e(r.price)}`, lines }
}

function budgetFact(d: Data): Fact {
  const plan = proposeBudgets(d)
  if (plan.needsIncome) return { title: 'budget del mese', lines: ['Non conosco le entrate: chiedile prima di dare qualsiasi cifra.'] }
  const name = (id: string) => d.categories.find((c) => c.id === id)?.name
  const lines = [
    `Entrate ${e(plan.income)} → tetto di spesa consigliato ${e(plan.total)}, da parte ${e(plan.saving)} (${pc(plan.shares.saving)}).`,
    `Necessità ${pc(plan.shares.needs)}, desideri ${pc(plan.shares.wants)} delle entrate.`,
    ...plan.rules.filter((x) => x.tone === 'warn' || x.tone === 'bad').map((x) => `${x.label}: ${x.detail}`),
    `Per categoria: ${plan.lines.slice(0, 8).map((l) => `${name(l.categoryId)} ${e(l.amount)} (di solito ${e(l.usual)})`).join(', ')}.${plan.margin > 0 ? ` Liberi per imprevisti e sfizi: ${e(plan.margin)}.` : ''}`,
  ]
  if (d.settings.monthlyBudget) lines.push(`Budget impostato oggi: ${e(d.settings.monthlyBudget)}.`)
  return { title: 'budget del mese, partendo dalle entrate', lines }
}

function savingFact(d: Data): Fact {
  const list = savingOpportunities(d)
  const typ = typical(d)
  return {
    title: 'dove conviene guardare, in ordine di quanto vale',
    lines: list.length ? [`Avanzo tipico oggi: ${e(typ.surplus)} al mese.`, ...list.map((o) => `${o.title}. ${o.detail}`)] : ['Non ho ancora abbastanza movimenti per dirlo: servono almeno due mesi registrati.'],
  }
}

function debtFact(d: Data): Fact {
  const plan = debtPlan(d)
  if (!plan.rows.length) return { title: 'debiti', lines: ['Nessun debito registrato nell’app.'] }
  return {
    title: `debiti, dal più caro. Aggiungendo ${e(plan.extra)} al mese al primo:`,
    lines: plan.rows.map((x, i) => {
      const base = `${x.debt.name}: restano ${e(x.status.balance)} al ${x.debt.rate}%, rata ${e(x.debt.monthly)}, interessi ${e(x.status.monthlyInterest)} al mese${x.status.monthsLeft ? `, finisce tra ${x.status.monthsLeft} mesi` : ''}${x.status.stuck ? ', LA RATA NON COPRE GLI INTERESSI' : ''}`
      return i === 0 && x.monthsSaved && plan.extra > 0 ? `${base}; con l'aggiunta finisci ${x.monthsSaved} mesi prima e risparmi ${e(x.interestSaved ?? 0)} di interessi` : base
    }),
  }
}

function planFact(d: Data): Fact {
  const plan = moneyPlan(d)
  const steps = plan.steps.filter((s) => !s.done).slice(0, 4)
  return { title: 'la strada, in ordine di priorità', lines: steps.map((s, i) => `${i + 1}. ${s.title}${s.until && s.months ? ` (fino ${atMonth(s.until)}, con ${e(s.monthly)} al mese)` : ''}. ${s.why}`) }
}

/** il mese in corso visto bene: quanto è entrato, quanto è uscito, cosa manca, dove stanno andando i soldi */
function monthFact(d: Data): Fact {
  const month = monthOf(today())
  const { flow: f, limit, free, forecastFree, perDay } = monthSpending(d, month)
  const name = (id: string) => d.categories.find((c) => c.id === id)?.name ?? 'senza categoria'
  const prev = monthTotals(d, shiftMonth(month, -1))
  const lines: string[] = []
  if (f.income <= 0 && f.expense <= 0) return { title: monthLabel(month), lines: ['Nessun movimento e nessuna entrata nota: chiedile prima di dare cifre.'] }
  lines.push(`Entrate ${e(f.income)}${f.estimated ? ' (stima, non ancora arrivate)' : ''}, uscite ${e(f.expense)}, cioè il ${pc(f.share)} delle entrate.`)
  if (limit) {
    lines.push(`Budget ${e(limit.amount)}${limit.chosen ? '' : ' (consigliato: entrate meno la quota da mettere da parte)'}: ${free >= 0 ? `tolte anche le spese fisse ancora da pagare (${e(f.fixedToCome)}) restano ${e(free)} da spendere, circa ${e(perDay)} al giorno per ${f.daysLeft} giorni` : `con le spese fisse ancora da pagare (${e(f.fixedToCome)}) è oltre di ${e(-free)}`}.`)
    lines.push(`A questo ritmo (${e(f.pace)} al giorno di spese normali) a fine mese le uscite arrivano a ${e(f.forecastExpense)}: ${forecastFree >= 0 ? `avanzano circa ${e(forecastFree)} del budget` : `supera il budget di circa ${e(-forecastFree)}`}${f.untracked ? ` (compresi circa ${e(f.untracked)} probabilmente spesi prima del giorno ${f.startDay}, quando l'utente non usava ancora l'app)` : ''}.`)
  }
  const top = [...f.byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  if (top.length) lines.push(`Dove sono andati: ${top.map(([id, v]) => `${name(id)} ${e(v)}${f.income > 0 ? ` (${pc(v / f.income)} delle entrate)` : ''}`).join(', ')}.`)
  if (prev.count) lines.push(`${monthLabel(prev.month)}: entrate ${e(prev.income)}, uscite ${e(prev.expense)}.`)
  return { title: `${monthLabel(month)}, giorno ${f.day} di ${f.days}`, lines }
}

/** i conti con gli amici, gruppo per gruppo */
function groupFact(groups: GroupBrief[]): Fact {
  if (!groups.length) return { title: 'gruppi', lines: ['Non è in nessun gruppo: si può crearne uno dalla sezione Gruppi.'] }
  return {
    title: 'i gruppi con gli amici',
    lines: groups.map((g) => {
      // il nome di chi scrive non serve: per l'AI è "l'utente"
      const who = (x: string) => (x === 'Tu' ? "l'utente" : x)
      const people = g.members.filter((m) => m.id !== g.me).map((m) => m.name).join(', ')
      const owes = g.transfers.length ? g.transfers.map((t) => `${who(t.from)} deve ${e(t.amount)} a ${who(t.to)}`).join('; ') : 'tutti in pari'
      const last = g.recent.slice(0, 3).map((x) => `${x.title} ${e(x.amount)}`).join(', ')
      return `«${g.name}» (l'utente con ${people || 'nessun altro'}): spese totali ${e(g.total)}, la parte dell'utente ${e(g.myShare)}. ${owes}.${last ? ` Ultime spese: ${last}.` : ''}`
    }),
  }
}

function spendingFact(d: Data): Fact {
  const month = monthOf(today())
  const name = (id: string) => d.categories.find((c) => c.id === id)?.name ?? 'senza categoria'
  const describe = (m: string) => {
    const x = monthTotals(d, m)
    const top = [...x.byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, v]) => `${name(id)} ${e(v)}`).join(', ')
    return `${monthLabel(m)}: entrate ${e(x.income)}, spese ${e(x.expense)}${top ? `. ${top}` : ''}`
  }
  const lines = [describe(month), describe(shiftMonth(month, -1))]
  const trend = categoryTrend(d, 6).filter((x) => x.older > 0 && Math.abs(x.recent - x.older) >= 2000).slice(0, 4)
  if (trend.length) lines.push(`Tendenza: ${trend.map((x) => `${x.name} da ${e(x.older)} a ${e(x.recent)} al mese`).join(', ')}.`)
  for (const b of budgetStatus(d, month).slice(0, 5)) lines.push(`Limite ${b.category!.name}: spesi ${e(b.spent)} su ${e(b.budget.monthly)}.`)
  return { title: 'spese recenti', lines }
}

function goalsFact(d: Data): Fact {
  const list = goalTiming(d)
  if (!list.length) return { title: 'obiettivi', lines: ['Nessun salvadanaio creato.'] }
  return {
    title: 'obiettivi',
    lines: list.map((g) => `${g.pot.name}: ${e(g.balance)} su ${e(g.target)}, mancano ${e(g.remaining)}${g.pot.deadline ? `, scadenza ${g.pot.deadline}` : ''}${g.required ? `, servono ${e(g.required)} al mese` : ''}; ritmo attuale ${e(g.pace)} al mese${g.until && g.remaining ? `, ci arrivi ${atMonth(g.until)}` : ''}${g.onTrack ? '' : ' (IN RITARDO)'}.`),
  }
}

// ---------- capire la domanda ----------

export type Intent = 'chiacchiera' | 'registra' | 'gruppi' | 'acquisto' | 'mese' | 'budget' | 'risparmio' | 'debiti' | 'spese' | 'obiettivi' | 'scenario' | 'stato' | 'generale'

const patterns: [Exclude<Intent, 'chiacchiera' | 'generale'>, RegExp][] = [
  ['registra', /\bho (speso|pagato|comprato|preso|ricevuto|incassato|fatto benzina)\b|\bmi hanno (dato|pagato|bonificato)\b|\b(registra|segna|aggiungi)\b.*\d|\be arrivato lo stipendio\b|\bscontrino\b/],
  ['gruppi', /\bgrupp[oi]\b|\bamici\b|\bmi dev(e|ono)\b|\bdevo a\b|\bchi deve\b|\bdivid(i|ila|ilo|iamo|ete|erla|erlo)\b|\bdivis[ao] (con|tra|fra)\b|\bspli(t|dd)|\bsaldare\b|\bpareggi|\bla mia parte\b/],
  ['acquisto', /\bposso (permettermi|permettermelo|comprare|prendere|acquistare)\b|\bposso spendere \d|\bme lo posso\b|\briesco a comprare\b|\b(mi )?conviene (comprare|prendere)\b|\bdovrei (comprare|prendere)\b|\bvale la pena\b|\bquando posso (comprare|prendere)\b/],
  ['mese', /\bquanto mi resta\b|\bmi rimane\b|\bancora spendere\b|\bfine mese\b|\bcome (sta andando|va|e andato) (il|questo|il mio) mese\b|\bquesto mese\b|\bal giorno\b|\bentrate e uscite\b|\brispetto a (quanto|quello che) guadagno\b/],
  ['budget', /\bbudget\b|\bquanto (posso|dovrei|devo) spendere\b|\bcome (divido|dividere|gestire|gestisco)\b.*\b(stipendio|soldi|entrate)\b|\b50.?30.?20\b|\bquanto spendere\b/],
  ['risparmio', /\brisparmi|\btagli|\bdove spendo\b|\bspendo troppo\b|\bmett(ere|endo|o) (da parte|via)\b|\babbonament/],
  ['debiti', /\bdebit|\bprestit|\bmutuo\b|\brata\b|\brate\b|\bfinanziament|\bestingu|\banticipa|\bfiduciari|\bcarta di credito\b/],
  ['spese', /\bquanto (ho speso|spendo|spendero)\b|\bdove (ho speso|spendo|va(nno)?)\b|\bultim[oi] mes|\bmese scorso\b|\bspese di\b|\bcome e andato\b/],
  ['obiettivi', /\bobiettiv|\bsalvadanai|\bquando (arrivo|riesco|ce la faccio)\b|\bmettere via per\b|\bfondo emergenza\b/],
  ['scenario', /\bse (guadagnassi|guadagno|taglio|tagliassi|aumento|aumentano|cambio|cambiassi|risparmio|risparmiassi|lascio|perdo|mettessi|metto|prendo|smetto|tolgo)\b|\bcosa succede se\b|\be se\b/],
  ['stato', /\bcome (sto|vado|sono mess|me la cavo|sta andando)\b|\bcheck.?up\b|\bsituazione\b|\bcosa (devo|dovrei|mi consigli)\b|\bda dove (inizio|comincio|parto)\b|\bprossim[ao] (passo|mossa)\b|\bconsigl/],
]

const smallTalk = /^(ciao|salve|buongiorno|buonasera|grazie|ok|perfetto|va bene|chi sei|come stai|cosa sai fare|che sai fare)\b[^0-9]{0,30}$/

const followUpsByIntent: Record<Intent, string[]> = {
  chiacchiera: ['Come sta andando questo mese?', 'Qual è la mia prossima mossa?'],
  registra: ['Quanto mi resta questo mese?'],
  gruppi: ['Chi mi deve dei soldi?', 'Quanto ho speso con i gruppi questo mese?'],
  acquisto: ['Come ci arrivo senza danni?', 'E se lo prendo a rate?'],
  mese: ['Dove sto spendendo di più?', 'Cosa taglio per arrivare a fine mese?'],
  budget: ['Dove posso tagliare?', 'Imposta questo budget'],
  risparmio: ['Se taglio queste voci, quando finisco il fondo emergenza?', 'Quale taglio pesa di più in un anno?'],
  debiti: ['Se aggiungo 50 € alla rata cosa cambia?', 'Quale debito chiudo per primo?'],
  spese: ['Dove posso tagliare?', 'È tanto rispetto a quello che guadagno?'],
  obiettivi: ['Come ci arrivo prima?', 'Quanto devo mettere via al mese?'],
  scenario: ['E se fosse il doppio?', 'Qual è la mia prossima mossa?'],
  stato: ['Cosa faccio per primo?', 'Dove posso tagliare?'],
  generale: [],
}

export interface Route {
  intents: Intent[]
  facts: Fact[]
  sections: Section[]
  tools: string[]
  followUps: string[]
  /** chiacchiera: basta il minimo */
  small: boolean
  /** verdetto già calcolato per un acquisto scritto nella domanda */
  decision?: AffordResult
}

/**
 * Decide cosa serve a questa domanda. L'idea: se so già che calcolo serve lo faccio prima e lo metto davanti
 * all'AI, così risponde con una sola richiesta e non può saltarlo o sbagliarlo. Gli strumenti restano per il resto.
 */
export function routeQuestion(d: Data, question: string, opts: { hasImage?: boolean; groups?: GroupBrief[] } = {}): Route {
  const q = normText(question)
  const groups = opts.groups ?? []
  if (!opts.hasImage && smallTalk.test(q))
    return { intents: ['chiacchiera'], facts: [], sections: [], tools: [], followUps: followUpsByIntent.chiacchiera, small: true }

  const intents: Intent[] = patterns.filter(([, re]) => re.test(q)).map(([name]) => name)
  // il nome di un amico di un gruppo basta: "Marco mi ha dato 20 euro"
  const words = new Set(q.split(/[^a-z0-9]+/))
  if (!intents.includes('gruppi') && groups.some((g) => g.members.some((m) => m.id !== g.me && m.name.length >= 3 && words.has(normText(m.name))))) intents.push('gruppi')
  if (opts.hasImage && !intents.includes('registra')) intents.unshift('registra')
  if (!intents.length) intents.push('generale')
  const has = (i: Intent) => intents.includes(i)

  const facts: Fact[] = []
  const sections = new Set<Section>()
  const tools = new Set<string>(['salva_memoria'])
  let decision: AffordResult | undefined

  if (has('registra')) tools.add('aggiungi_movimento').add('cerca_movimenti')
  if (has('gruppi')) {
    facts.push(groupFact(groups))
    tools.add('calcola')
    if (groups.length) {
      tools.add('aggiungi_spesa_gruppo').add('segna_pagamento_gruppo')
      // la spesa di un gruppo diventa da sola un movimento: con tutti e due gli strumenti finirebbe registrata due volte
      tools.delete('aggiungi_movimento')
    }
  }
  if (has('acquisto')) {
    const purchase = parsePurchase(question)
    if (purchase) {
      decision = affordability(d, purchase)
      facts.push(purchaseFact(decision))
    } else tools.add('valuta_spesa')
    tools.add('calcola').add('scenario')
    sections.add('decisioni').add('scadenze')
  }
  if (has('mese')) {
    facts.push(monthFact(d))
    tools.add('cerca_movimenti').add('riepilogo_mese').add('calcola')
  }
  if (has('budget')) {
    facts.push(budgetFact(d))
    tools.add('imposta_budget').add('calcola')
  }
  if (has('risparmio')) {
    facts.push(savingFact(d))
    tools.add('cerca_movimenti').add('calcola').add('scenario')
    sections.add('storico')
  }
  if (has('debiti')) {
    facts.push(debtFact(d))
    tools.add('piano_debiti').add('calcola').add('scenario')
  }
  if (has('spese')) {
    facts.push(spendingFact(d))
    tools.add('cerca_movimenti').add('riepilogo_mese').add('calcola')
  }
  if (has('obiettivi')) {
    facts.push(goalsFact(d))
    tools.add('crea_salvadanaio').add('scenario').add('calcola')
    sections.add('salvadanai')
  }
  if (has('scenario')) {
    facts.push(planFact(d))
    tools.add('scenario').add('calcola').add('valuta_spesa')
  }
  if (has('stato')) {
    facts.push(monthFact(d), planFact(d))
    tools.add('calcola').add('riepilogo_mese')
    sections.add('segnali').add('storico')
  }
  if (has('generale')) {
    for (const t of ['cerca_movimenti', 'riepilogo_mese', 'valuta_spesa', 'proponi_budget', 'scenario', 'calcola', 'aggiungi_movimento']) tools.add(t)
    sections.add('segnali')
  }

  return {
    intents,
    // al massimo due blocchi di calcoli: di più non ci stanno nel piano gratuito
    facts: facts.slice(0, 2),
    sections: [...sections],
    tools: [...tools],
    followUps: followUpsByIntent[intents[0]].slice(0, 2),
    small: false,
    decision,
  }
}

/** per il check-up e i commenti: il quadro generale, quando non c'è una domanda precisa */
export function overviewFacts(d: Data): Fact[] {
  return [monthFact(d), planFact(d), savingFact(d)]
}

// ---------- domanda passata all'app Gemini (con l'abbonamento di chi la usa) ----------

/** dove si apre Gemini se non c'è un Gem */
export const geminiHome = 'https://gemini.google.com/app'

/** le istruzioni del Gem «Gruzzolo» in Gemini; senza Gem stanno in cima al testo copiato */
export const geminiRules = `Sei il consulente di Gruzzolo, l'app con cui tengo sotto controllo il mio mese. Ogni volta ti incollo i miei numeri, calcolati dall'app, e una domanda. Parla italiano, dammi del tu, sii franco e concreto, mai giudicante.

LE CIFRE
- Usa SOLO le cifre che ti incollo: sono già verificate dall'app. Non inventarne, non rifare i conti e non contraddirli. Se ti serve un dato che manca, dillo e chiedimelo.
- L'app segue il mese rispetto al budget e alle entrate, i salvadanai, i debiti e i gruppi con gli amici. Non conosce il saldo vero del conto né gli investimenti: non parlarne come se li sapessi.

${reasoningRules}

COME RISPONDI
- Massimo 200 parole se non ti chiedo di più. Frasi corte, da leggere sul telefono, **grassetto** solo per le cifre chiave.
- Niente frasi vuote ("dipende", "valuta attentamente", "consulta un esperto"). Non "potresti ridurre le uscite" ma "due cene fuori in meno al mese".
- Non puoi registrare niente nell'app: se c'è una spesa da segnare, dimmi di segnarla in Gruzzolo.`

/**
 * Il testo da incollare in Gemini: i numeri del mese, i calcoli già fatti per questa domanda, le memorie che c'entrano
 * e la domanda. Come per l'AI dentro l'app: niente nome, niente lavoro, niente codici di sincronizzazione o dei gruppi.
 */
export function handoffText(d: Data, question: string, opts: { groups?: GroupBrief[]; withRules: boolean }) {
  const route = routeQuestion(d, question, { groups: opts.groups })
  const parts: string[] = []
  if (opts.withRules) parts.push(geminiRules)
  parts.push(`=== I MIEI NUMERI (da Gruzzolo, ${fullDate(today())}) ===\n${coreContext(d)}`)
  // qui non c'è un limite stretto come con le chiavi gratuite: i calcoli vanno interi
  const facts = fitFacts(route.facts, 6000)
  if (facts) parts.push(facts)
  const memories = relevantMemories(d, question, 8)
  if (memories.length) parts.push(['COSE CHE TI HO GIÀ DETTO:', ...memories].join('\n'))
  for (const s of route.sections) parts.push(sections[s](d))
  parts.push(`=== LA MIA DOMANDA ===\n${question.trim()}`)
  return parts.filter(Boolean).join('\n\n')
}

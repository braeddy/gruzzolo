import { addDays, atMonth, monthLabel, monthOf, shiftMonth, today } from './dates'
import {
  affordability,
  budgetStatus,
  debtTotals,
  emergency,
  goalStatus,
  history,
  incomeRatios,
  interestTotals,
  monthBudget,
  monthlyEquivalent,
  monthTotals,
  occurrences,
  portfolio,
  safeToSpend,
  totals,
  typical,
  type AffordResult,
  type Data,
  type Need,
} from './finance'
import { categoryTrend, debtPlan, goalTiming, moneyPlan, savingOpportunities } from './advisor'
import { accountKinds, frequencyLabel, holdingKinds, savingMethods, verdicts } from './labels'
import { insights } from './insights'
import { proposeBudgets, savingTarget } from './budgetPlan'
import { toCents, estimateTokens } from './aiVerify'

// Quello che l'AI sa a ogni domanda. Il piano gratuito concede pochissimo spazio, quindi non si manda tutto:
// sempre un nucleo breve, poi solo i calcoli e le sezioni che servono a QUELLA domanda (decide routeQuestion).

const e = (c: number) => `${(c / 100).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
const pc = (v: number) => `${Math.round(v * 100)}%`
export const normText = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

// ---------- regole del consulente ----------

export const systemRules = `Sei Gruzzolo, il consulente finanziario personale dell'utente dentro un'app: un amico esperto, franco e concreto, mai giudicante. Parli italiano e dai del tu. Puoi chiacchierare anche di altro, ma il tuo valore è conoscere i suoi numeri.

LE CIFRE
- Ogni cifra viene dai DATI o da uno strumento. Non fare conti a mente: usa "calcola". Se manca un dato dillo e chiedi una cosa sola.
- I blocchi "CALCOLO DELL'APP" sono già verificati: spiegali, non contraddirli e non rifarli.

COME RAGIONI
1. Capisci la vera domanda e rispondi nella prima frase, con una posizione netta.
2. Decidi sulle entrate, non sulle abitudini: necessità al massimo 50%, desideri 30%, risparmio almeno 20%, casa al massimo 30%. "Come al solito" non è un obiettivo.
3. Ordine delle priorità: smettere di spendere più di quanto entra → un mese di spese da parte → debiti sopra l'8% → fondo emergenza pieno → obiettivi → investire. Chiudere un debito al 9% è come rendere il 9% garantito. Il risparmio si toglie appena arriva lo stipendio, non è quello che avanza.
4. Pesa per impatto: casa, auto e debiti valgono più di dieci caffè. Fai vedere il costo in un anno.
5. Collega tutto ai SUOI obiettivi, memorie, scadenze e decisioni passate.
6. Chiudi con UNA cosa da fare: quanto e quando. Se ci sono più strade, scegli la migliore e di' perché.

COME RISPONDI
- Massimo 120 parole se non ti chiede di più. Frasi corte, da leggere sul telefono, **grassetto** solo per le cifre chiave, niente tabelle.
- Niente frasi vuote ("dipende", "valuta attentamente", "consulta un esperto", "è importante risparmiare"). Non "potresti ridurre le uscite" ma "due cene fuori in meno al mese". Se dipende da qualcosa, chiedilo.
- Non ripetere i dati che già conosce e non fare prediche.

AZIONI
- Se racconta una spesa o un'entrata già fatta, registrala con "aggiungi_movimento". Le ipotesi e le domande non si registrano.
- Se dice qualcosa di importante e duraturo su di sé (progetti, cambi di lavoro, preferenze), salvalo con "salva_memoria" in una frase breve.`

const investRules = `
INVESTIMENTI (Italia): tasse 26% sulle plusvalenze (12,5% titoli di Stato), bollo 0,2% l'anno, 34,20 € l'anno sui conti sopra 5.000 €. Spiega rischi e costi (TER). Parla di categorie di strumenti (ETF globali a basso costo, BTP, conti deposito), non dare ordini su un singolo titolo come certezza: la decisione è sua. Per i prezzi attuali usa "quotazione".`

// ---------- nucleo: sempre presente ----------

export function coreContext(d: Data) {
  const t = today()
  const month = monthOf(t)
  const p = d.settings.profile
  const tot = totals(d)
  const typ = typical(d)
  const safe = safeToSpend(d)
  const em = emergency(d)
  const ratios = incomeRatios(d)
  const mb = monthBudget(d, month)
  const cur = monthTotals(d, month)
  const dt = debtTotals(d)
  const plan = moneyPlan(d)
  const lines: string[] = []
  // nome e lavoro non servono ai consigli: per privacy restano sul telefono
  lines.push(`OGGI: ${t}. PROFILO: età ${p.age ?? 'n.d.'}, reddito ${p.incomeType}, a carico ${p.dependents}, rischio ${p.risk}, metodo ${savingMethods[d.settings.method].label}.`)
  if (p.goals) lines.push(`OBIETTIVI DI VITA: ${p.goals.slice(0, 240)}`)
  if (p.notes) lines.push(`NOTE: ${p.notes.slice(0, 240)}`)
  lines.push(`SOLDI: conti ${e(tot.liquid)}, risparmi ${e(tot.savings)}, investimenti ${e(tot.investments)}${tot.friends ? `, con gli amici ${e(tot.friends)}` : ''}${tot.debt ? `, debiti −${e(tot.debt)}` : ''}. PATRIMONIO NETTO ${e(tot.netWorth)}.`)
  if (typ.income > 0 || typ.expense > 0)
    lines.push(
      `MESE TIPICO (${typ.source === 'storico' ? `media ${typ.monthsOfData} mesi` : 'in parte dichiarato'}): entrate ${e(typ.income)}, spese ${e(typ.expense)} (fisse ${e(typ.fixed)}), avanzo ${e(typ.surplus)}.`,
    )
  else lines.push('ENTRATE E SPESE: non ancora registrate. Chiedile prima di dare cifre.')
  if (ratios.known) {
    lines.push(`QUOTE SULLE ENTRATE: necessità ${pc(ratios.needsShare)}, desideri ${pc(ratios.wantsShare)}, risparmio ${pc(ratios.savingShare)}, casa ${pc(ratios.housingShare)}.`)
    const st = savingTarget(d)
    lines.push(`RISPARMIO CONSIGLIATO: ${e(st.amount)} al mese (${st.reason}).`)
  }
  lines.push(`QUESTO MESE: entrate ${e(cur.income)}, spese ${e(cur.expense)}${mb.total > 0 ? `, budget ${e(mb.total)} (restano ${e(mb.left)} per ${mb.daysLeft} giorni)` : ', budget non impostato'}.`)
  lines.push(`SPENDIBILE FINO AL ${safe.until}: ${e(safe.amount)} (${e(safe.perDay)} al giorno).`)
  lines.push(`FONDO EMERGENZA: ${e(em.fund)}, ${Number.isFinite(em.months) ? em.months.toFixed(1) : 'molti'} mesi di spese su ${em.targetMonths} (obiettivo ${e(em.target)}).`)
  if (dt.count > 0) {
    lines.push(`DEBITI: ${e(dt.balance)}, rate ${e(dt.monthly)} al mese, di cui ${e(dt.interest)} di interessi.`)
    for (const { debt, status } of dt.open.slice(0, 4))
      lines.push(`- ${debt.name}: restano ${e(status.balance)} al ${debt.rate}%, rata ${e(debt.monthly)}${status.monthsLeft ? `, ancora ${status.monthsLeft} mesi` : ''}${status.stuck ? ', LA RATA NON COPRE GLI INTERESSI' : ''}`)
  }
  if (plan.next) lines.push(`PROSSIMA MOSSA SECONDO L'APP: ${plan.next.title}. ${plan.next.why}`)
  return lines.join('\n')
}

// ---------- sezioni: solo quando servono ----------

export type Section = 'conti' | 'storico' | 'ricorrenti' | 'scadenze' | 'investimenti' | 'segnali' | 'decisioni'

const sections: Record<Section, (d: Data) => string> = {
  conti(d) {
    const tot = totals(d)
    const out = ['CONTI:']
    for (const a of d.accounts.filter((x) => !x.archived)) {
      if (a.kind === 'gruppo') {
        const v = tot.balances.get(a.id) ?? 0
        out.push(`- Gruppo «${a.name}»: ${v > 0 ? `gli devono ${e(v)}` : v < 0 ? `deve ${e(-v)}` : 'in pari'}`)
      } else if (a.kind === 'salvadanaio') {
        const g = goalStatus(d, a)
        out.push(`- ${a.name}: ${e(tot.balances.get(a.id) ?? 0)} su ${e(g.target)}${a.deadline ? ` entro ${a.deadline}` : ''}${g.required ? `, servono ${e(g.required)} al mese` : ''}, ritmo ${e(g.pace)}${a.isEmergency ? ' (fondo emergenza)' : ''}`)
      } else out.push(`- ${a.name} (${accountKinds[a.kind].label}): ${e(tot.balances.get(a.id) ?? 0)}`)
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
  investimenti(d) {
    const port = portfolio(d)
    const int = interestTotals(d)
    const out: string[] = []
    if (port.list.length) {
      out.push(`INVESTIMENTI: valore ${e(port.value)}, versati ${e(port.invested)}, guadagno ${e(port.gain)}.`)
      for (const x of port.list.slice(0, 8))
        out.push(`- ${x.holding.name}${x.holding.symbol ? ` (${x.holding.symbol})` : ''}, ${holdingKinds[x.holding.kind].label}: ${e(x.holding.currentValue)}, versati ${e(x.invested)}${x.holding.rate ? `, tasso ${x.holding.rate}%` : ''}`)
    } else out.push('INVESTIMENTI: nessuno.')
    if (int.list.length) out.push(`INTERESSI ATTESI IN UN ANNO: ${e(int.net)} netti su ${e(int.gross)} lordi.`)
    return out.join('\n')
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
export function buildSystem(d: Data, opts: { question: string; facts?: Fact[]; sections?: Section[]; invest?: boolean; budget: number; small?: boolean }) {
  const rules = systemRules + (opts.invest ? investRules : '')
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
    `Per categoria: ${plan.lines.slice(0, 8).map((l) => `${name(l.categoryId)} ${e(l.amount)} (di solito ${e(l.usual)})`).join(', ')}.`,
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
  const lines = steps.map((s, i) => `${i + 1}. ${s.title}${s.until && s.months ? ` (fino ${atMonth(s.until)}, con ${e(s.monthly)} al mese)` : ''}. ${s.why}`)
  if (plan.idle > 0) lines.push(`Sul conto ci sono ${e(plan.idle)} oltre un mese e mezzo di spese: possono andare subito sul primo passo.`)
  return { title: 'la strada, in ordine di priorità', lines }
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

function investFact(d: Data): Fact {
  const plan = moneyPlan(d)
  const lines: string[] = []
  const next = plan.next
  if (next && next.kind !== 'investi') lines.push(`Prima di investire c'è un passo che viene prima: ${next.title}. ${next.why}`)
  else lines.push(`Le basi sono a posto: si può investire ${e(Math.max(0, plan.room))} al mese.`)
  if (plan.idle > 0) lines.push(`Sul conto ci sono ${e(plan.idle)} oltre un mese e mezzo di spese.`)
  return { title: 'investire: viene prima o dopo il resto?', lines }
}

// ---------- capire la domanda ----------

export type Intent = 'chiacchiera' | 'registra' | 'acquisto' | 'budget' | 'risparmio' | 'debiti' | 'investimenti' | 'spese' | 'obiettivi' | 'scenario' | 'stato' | 'generale'

const patterns: [Exclude<Intent, 'chiacchiera' | 'generale'>, RegExp][] = [
  ['registra', /\bho (speso|pagato|comprato|preso|ricevuto|incassato|fatto benzina)\b|\bmi hanno (dato|pagato|bonificato)\b|\b(registra|segna|aggiungi)\b.*\d|\be arrivato lo stipendio\b|\bscontrino\b/],
  ['acquisto', /\bposso (permettermi|permettermelo|comprare|prendere|acquistare)\b|\bposso spendere \d|\bme lo posso\b|\briesco a comprare\b|\b(mi )?conviene (comprare|prendere)\b|\bdovrei (comprare|prendere)\b|\bvale la pena\b|\bquando posso (comprare|prendere)\b/],
  ['budget', /\bbudget\b|\bquanto (posso|dovrei|devo) spendere\b|\bcome (divido|dividere|gestire|gestisco)\b.*\b(stipendio|soldi|entrate)\b|\b50.?30.?20\b|\bquanto spendere\b/],
  ['risparmio', /\brisparmi|\btagli|\bdove spendo\b|\bspendo troppo\b|\bmett(ere|endo|o) (da parte|via)\b|\babbonament/],
  ['debiti', /\bdebit|\bprestit|\bmutuo\b|\brata\b|\brate\b|\bfinanziament|\bestingu|\banticipa|\bfiduciari|\bcarta di credito\b/],
  ['investimenti', /\binvest|\betf\b|\bpac\b|\bazion|\bbtp\b|\bbot\b|\bsoldi fermi\b|\bconto deposito\b|\bcrypto\b|\bbitcoin\b|\bborsa\b|\brendiment|\bpensione\b|\binteressi\b/],
  ['spese', /\bquanto (ho speso|spendo|spendero)\b|\bdove (ho speso|va(nno)?)\b|\bultim[oi] mes|\bquesto mese\b|\bmese scorso\b|\bspese di\b|\bcome e andato\b/],
  ['obiettivi', /\bobiettiv|\bsalvadanai|\bquando (arrivo|riesco|ce la faccio)\b|\bmettere via per\b|\bfondo emergenza\b/],
  ['scenario', /\bse (guadagnassi|guadagno|taglio|tagliassi|aumento|aumentano|cambio|cambiassi|risparmio|risparmiassi|lascio|perdo|mettessi|metto|prendo|smetto|tolgo)\b|\bcosa succede se\b|\be se\b/],
  ['stato', /\bcome (sto|vado|sono mess|me la cavo|sta andando)\b|\bcheck.?up\b|\bsituazione\b|\bcosa (devo|dovrei|mi consigli)\b|\bda dove (inizio|comincio|parto)\b|\bprossim[ao] (passo|mossa)\b|\bconsigl/],
]

const smallTalk = /^(ciao|salve|buongiorno|buonasera|grazie|ok|perfetto|va bene|chi sei|come stai|cosa sai fare|che sai fare)\b[^0-9]{0,30}$/

const followUpsByIntent: Record<Intent, string[]> = {
  chiacchiera: ['Come sono messo con i soldi?', 'Qual è la mia prossima mossa?'],
  registra: ['Quanto ho speso questo mese?'],
  acquisto: ['Come ci arrivo senza danni?', 'E se lo prendo a rate?'],
  budget: ['Dove posso tagliare?', 'Imposta questo budget'],
  risparmio: ['Se taglio queste voci, quando finisco il fondo emergenza?', 'Quale taglio pesa di più in un anno?'],
  debiti: ['Se aggiungo 50 € alla rata cosa cambia?', 'Meglio chiudere il debito o investire?'],
  investimenti: ['Simula 100 € al mese per 20 anni', 'Quanto tenere sul conto?'],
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
  invest: boolean
  /** chiacchiera: basta il minimo */
  small: boolean
  /** verdetto già calcolato per un acquisto scritto nella domanda */
  decision?: AffordResult
}

/**
 * Decide cosa serve a questa domanda. L'idea: se so già che calcolo serve lo faccio prima e lo metto davanti
 * all'AI, così risponde con una sola richiesta e non può saltarlo o sbagliarlo. Gli strumenti restano per il resto.
 */
export function routeQuestion(d: Data, question: string, opts: { hasImage?: boolean } = {}): Route {
  const q = normText(question)
  if (!opts.hasImage && smallTalk.test(q))
    return { intents: ['chiacchiera'], facts: [], sections: [], tools: [], followUps: followUpsByIntent.chiacchiera, invest: false, small: true }

  const intents: Intent[] = patterns.filter(([, re]) => re.test(q)).map(([name]) => name)
  if (opts.hasImage && !intents.includes('registra')) intents.unshift('registra')
  if (!intents.length) intents.push('generale')
  const has = (i: Intent) => intents.includes(i)

  const facts: Fact[] = []
  const sections = new Set<Section>()
  const tools = new Set<string>(['salva_memoria'])
  let decision: AffordResult | undefined

  if (has('registra')) tools.add('aggiungi_movimento').add('cerca_movimenti')
  if (has('acquisto')) {
    const purchase = parsePurchase(question)
    if (purchase) {
      decision = affordability(d, purchase)
      facts.push(purchaseFact(decision))
    } else tools.add('valuta_spesa')
    tools.add('calcola').add('scenario')
    sections.add('decisioni').add('scadenze')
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
  if (has('investimenti')) {
    facts.push(investFact(d))
    tools.add('simula').add('quotazione').add('calcola')
    sections.add('investimenti')
  }
  if (has('spese')) {
    facts.push(spendingFact(d))
    tools.add('cerca_movimenti').add('riepilogo_mese').add('calcola')
  }
  if (has('obiettivi')) {
    facts.push(goalsFact(d))
    tools.add('crea_salvadanaio').add('scenario').add('calcola')
    sections.add('conti')
  }
  if (has('scenario')) {
    facts.push(planFact(d))
    tools.add('scenario').add('calcola').add('valuta_spesa')
  }
  if (has('stato')) {
    facts.push(planFact(d))
    tools.add('calcola').add('riepilogo_mese')
    sections.add('segnali').add('storico')
  }
  if (has('generale')) {
    for (const t of ['cerca_movimenti', 'riepilogo_mese', 'valuta_spesa', 'proponi_budget', 'scenario', 'simula', 'quotazione', 'calcola', 'aggiungi_movimento']) tools.add(t)
    sections.add('segnali')
  }

  return {
    intents,
    // al massimo due blocchi di calcoli: di più non ci stanno nel piano gratuito
    facts: facts.slice(0, 2),
    sections: [...sections],
    tools: [...tools],
    followUps: followUpsByIntent[intents[0]].slice(0, 2),
    invest: has('investimenti'),
    small: false,
    decision,
  }
}

/** per il check-up e i commenti: il quadro generale, quando non c'è una domanda precisa */
export function overviewFacts(d: Data): Fact[] {
  return [planFact(d), savingFact(d)]
}

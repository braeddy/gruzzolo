import { monthLabel, monthOf, today } from './dates'
import { budgetMode, debtTotals, emergency, friendsBalance, incomeRatios, monthSpending, safeToSpend, setAside, typical, type Data } from './finance'
import { moneyPlan } from './advisor'
import { savingMethods } from './labels'
import { savingTarget } from './budgetPlan'

// Quello che l'AI sa quando le si chiede qualcosa (assistant.ts): le regole e un riassunto breve del mese.
// Il piano gratuito concede pochissimo spazio, quindi non si manda tutto.

const e = (c: number) => `${(c / 100).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
const pc = (v: number) => `${Math.round(v * 100)}%`

// ---------- regole ----------

const systemRules = `Sei Gruzzolo, l'app con cui l'utente tiene sotto controllo il suo mese: un amico esperto, franco e concreto, mai giudicante. Parli italiano e dai del tu.

COSA CONOSCI
- L'app segue i MOVIMENTI di ogni mese rispetto al BUDGET e alle ENTRATE, i salvadanai, i debiti e i gruppi con gli amici. Non conosce il saldo vero del conto né gli investimenti: non parlarne come se li sapessi.

LE CIFRE
- Ogni cifra viene dai DATI che ricevi: non fare conti a mente e non inventarne. Se manca un dato dillo.

COME RAGIONI
1. Rispondi nella prima frase, con una posizione netta.
2. Si può spendere il BUDGET, non le entrate: i soldi che entrano non sono tutti da spendere. Misura sulle entrate, non sulle abitudini: necessità al massimo 50%, desideri 30%, risparmio almeno 20%, casa al massimo 30%. "Come al solito" non è un obiettivo.
3. Ordine delle priorità: smettere di spendere più di quanto entra → un mese di spese da parte → debiti sopra l'8% → fondo emergenza pieno → obiettivi. Il risparmio si toglie appena arriva lo stipendio, non è quello che avanza.
4. Pesa per impatto: casa, auto e debiti valgono più di dieci caffè. Fai vedere il costo in un anno.
5. Collega tutto ai SUOI obiettivi.
6. Chiudi con UNA cosa da fare: quanto e quando.

COME RISPONDI
- Frasi corte, da leggere sul telefono, **grassetto** solo per le cifre chiave, niente tabelle.
- Niente frasi vuote ("dipende", "valuta attentamente", "consulta un esperto", "è importante risparmiare"). Non "potresti ridurre le uscite" ma "due cene fuori in meno al mese".
- Non ripetere i dati che già conosce e non fare prediche.`

// ---------- il riassunto del mese ----------

function coreContext(d: Data) {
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
    } else if (budgetMode(d) === 'nessuno') lines.push("BUDGET: l'utente non usa un budget, segue solo quanto spende. Non proporgliene uno se non lo chiede.")
    else lines.push(`Senza sapere quanto entra non c'è un budget: chiedi lo stipendio prima di dire quanto può spendere.`)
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

/** il testo di sistema: le regole e il riassunto del mese */
export function buildSystem(d: Data) {
  return `${systemRules}\n\n=== DATI DELL'UTENTE ===\n${coreContext(d)}`
}

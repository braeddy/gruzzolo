import { chatCompletion, parseJsonLoose, type ApiMessage, type ContentPart, type ToolDef } from './ai'
import { db, newId, nowIso, type AiSettings, type ChatCard, type ChatMessage, type TxKind } from './db'
import { addDays, monthLabel, monthOf, shiftMonth, today } from './dates'
import {
  affordability,
  budgetStatus,
  emergency,
  goalStatus,
  history,
  loadData,
  monthBudget,
  monthlyEquivalent,
  monthTotals,
  debtTotals,
  interestTotals,
  incomeRatios,
  occurrences,
  portfolio,

  safeToSpend,
  simulate,
  totals,
  typical,
  type AffordInput,
  type AffordResult,
  type Data,
  type Need,
} from './finance'
import { accountKinds, frequencyLabel, holdingKinds, savingMethods, verdicts } from './labels'
import { createAccount, saveTransaction } from './ops'
import { insights, txContext } from './insights'
import { plannedIncome, proposeBudgets, savingTarget, type BudgetLine, type BudgetPlan } from './budgetPlan'
import { fetchQuotes, formatPrice, priceEur, searchSymbols, typeLabels } from './markets'

// Tutto quello che l'AI sa di te e tutto quello che può fare.

const e = (c: number) => `${(c / 100).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`

/** fotografia compatta della situazione, rimandata all'AI a ogni messaggio */
export function snapshot(d: Data) {
  const t = today()
  const month = monthOf(t)
  const p = d.settings.profile
  const tot = totals(d)
  const typ = typical(d)
  const safe = safeToSpend(d)
  const em = emergency(d)
  const port = portfolio(d)
  const cat = (id: string) => d.categories.find((c) => c.id === id)
  const lines: string[] = []

  lines.push(`OGGI: ${t}`)
  lines.push(
    // nome e lavoro non servono ai consigli: per privacy restano sul telefono
    `PROFILO: età ${p.age ?? 'n.d.'}; reddito ${p.incomeType}; persone a carico ${p.dependents}; propensione al rischio ${p.risk}; fondo emergenza desiderato ${p.emergencyMonths} mesi.`,
  )
  if (p.goals) lines.push(`OBIETTIVI DI VITA: ${p.goals}`)
  if (p.notes) lines.push(`NOTE DELL'UTENTE: ${p.notes}`)
  lines.push(`METODO DI RISPARMIO: ${savingMethods[d.settings.method].label}`)

  lines.push('', 'CONTI:')
  for (const a of d.accounts.filter((x) => !x.archived)) {
    if (a.kind === 'gruppo') {
      const v = tot.balances.get(a.id) ?? 0
      lines.push(`- Gruppo di spese condivise «${a.name}»: ${v > 0 ? `gli amici gli devono ${e(v)}` : v < 0 ? `deve ${e(-v)} agli amici` : 'in pari'}`)
      continue
    }
    let extra = ''
    if (a.kind === 'salvadanaio') {
      const g = goalStatus(d, a)
      extra = ` | obiettivo ${e(g.target)}${a.deadline ? ` entro ${a.deadline}` : ''}, ${Math.round(g.progress * 100)}%, ritmo ${e(g.pace)}/mese${g.required ? `, servono ${e(g.required)}/mese` : ''}${a.isEmergency ? ', È IL FONDO EMERGENZA' : ''}`
    }
    lines.push(`- ${a.name} (${accountKinds[a.kind].label}): ${e(tot.balances.get(a.id) ?? 0)}${extra}`)
  }
  lines.push(
    `TOTALI: liquidi ${e(tot.liquid)}, risparmi ${e(tot.savings)}, investimenti ${e(tot.investments)}, PATRIMONIO NETTO ${e(tot.netWorth)}`,
  )
  lines.push(
    `MESE TIPICO (${typ.source === 'storico' ? `media ultimi ${typ.monthsOfData} mesi` : 'in parte dichiarato dall’utente'}): entrate ${e(typ.income)}, spese ${e(typ.expense)} (fisse ${e(typ.fixed)}, variabili ${e(typ.variable)}), risparmio ${e(typ.surplus)}/mese`,
  )
  lines.push(
    `SPENDIBILE FINO AL ${safe.until} (${safe.untilIncome ? "giorno prima della prossima entrata" : "fine mese"}): ${e(safe.amount)} (${e(safe.perDay)} al giorno per ${safe.daysLeft} giorni; calcolato da liquidi ${e(safe.liquid)} + altre entrate previste ${e(safe.expectedIn)} − uscite fisse previste ${e(safe.expectedOut)} − spese variabili stimate ${e(safe.variableRest)} − cuscinetto ${e(safe.cushion)}${safe.owed ? ` − debiti con gli amici dei gruppi ${e(safe.owed)}` : ''})`,
  )
  const dt = debtTotals(d)
  if (dt.count > 0) {
    lines.push('', `DEBITI: ${e(dt.balance)} da restituire, ${e(dt.monthly)} al mese di rate (${e(dt.interest)} al mese di soli interessi)`)
    for (const { debt, status } of dt.open)
      lines.push(
        `- ${debt.name} (${debt.kind}${debt.lender ? `, ${debt.lender}` : ''}): restano ${e(status.balance)} al ${debt.rate}% annuo, rata ${e(debt.monthly)}${status.monthsLeft ? `, finisce tra ${status.monthsLeft} mesi` : ''}${status.stuck ? ' — ATTENZIONE: la rata non copre gli interessi' : ''}`,
      )
  }
  lines.push(
    `FONDO EMERGENZA: ${e(em.fund)} = ${Number.isFinite(em.months) ? em.months.toFixed(1) : 'molti'} mesi di spese (obiettivo ${em.targetMonths} mesi = ${e(em.target)})`,
  )

  // le percentuali su cui ragionano le regole classiche: l'AI deve partire da queste, non dalle abitudini
  const ratios = incomeRatios(d)
  if (ratios.known) {
    const p = (v: number) => `${Math.round(v * 100)}%`
    lines.push(
      `QUOTE SULLE ENTRATE (mese tipico): necessità ${e(ratios.needs)} = ${p(ratios.needsShare)} (limite consigliato 50%); desideri ${e(ratios.wants)} = ${p(ratios.wantsShare)} (limite 30%); risparmio ${e(ratios.saving)} = ${p(ratios.savingShare)} (minimo consigliato 20%); casa e bollette ${e(ratios.housing)} = ${p(ratios.housingShare)} (limite 30%)`,
    )
    const st = savingTarget(d)
    lines.push(
      `RISPARMIO CHE DOVREBBE METTERE DA PARTE: ${e(st.amount)} al mese (${Math.round(st.share * 100)}% delle entrate) — ${st.reason}`,
    )
  } else {
    lines.push('QUOTE SULLE ENTRATE: non calcolabili, mancano le entrate o le spese registrate. Chiediglielo prima di dare cifre.')
  }

  lines.push('', 'ULTIMI 6 MESI (entrate / spese / investito; categorie principali):')
  for (const m of history(d, 6)) {
    const top = [...m.byCategory.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, v]) => `${cat(id)?.name ?? 'senza categoria'} ${e(v)}`)
      .join(', ')
    lines.push(`- ${m.month}${m.month === month ? ' (in corso)' : ''}: ${e(m.income)} / ${e(m.expense)} / ${e(m.invested)}${top ? ` — ${top}` : ''}`)
  }

  const budgets = budgetStatus(d, month)
  const mb = monthBudget(d, month)
  if (mb.total > 0) lines.push('', `BUDGET TOTALE DEL MESE: ${e(mb.total)}, spesi ${e(mb.spent)}, restano ${e(mb.left)} per ${mb.daysLeft} giorni`)
  if (budgets.length) {
    lines.push('', 'BUDGET DEL MESE PER CATEGORIA:')
    for (const b of budgets) lines.push(`- ${b.category!.name}: spesi ${e(b.spent)} su ${e(b.budget.monthly)}`)
  }

  const rec = d.recurring.filter((r) => r.active)
  if (rec.length) {
    lines.push('', 'MOVIMENTI RICORRENTI:')
    for (const r of rec)
      lines.push(
        `- ${r.note || cat(r.categoryId ?? '')?.name || r.kind}: ${r.kind} ${e(r.amount)} ${frequencyLabel(r).toLowerCase()} (= ${e(monthlyEquivalent(r))} al mese), prossimo ${r.nextDate}${r.endDate ? `, ultimo ${r.endDate}` : ''}`,
      )
  }
  const next = occurrences(d, addDays(t, 1), addDays(t, 60))
  if (next.length) {
    lines.push('', 'PROSSIMI 60 GIORNI:')
    for (const o of next.slice(0, 15)) lines.push(`- ${o.date}: ${o.recurring.note || o.recurring.kind} ${e(o.recurring.amount)}`)
  }

  const int = interestTotals(d)
  if (int.list.length)
    lines.push(
      '',
      `INTERESSI ATTESI IN UN ANNO (conti deposito e titoli a tasso): ${e(int.net)} netti su ${e(int.gross)} lordi — ${int.list.map((x) => `${x.holding.name} al ${x.holding.rate}%: ${e(x.year.net)} netti`).join('; ')}`,
    )

  if (port.list.length) {
    lines.push('', `INVESTIMENTI: valore ${e(port.value)}, versati ${e(port.invested)}, guadagno ${e(port.gain)}`)
    for (const x of port.list)
      lines.push(
        `- ${x.holding.name}${x.holding.symbol ? ` (${x.holding.symbol})` : x.holding.ticker ? ` (${x.holding.ticker})` : ''}, ${holdingKinds[x.holding.kind].label}: valore ${e(x.holding.currentValue)} aggiornato al ${x.holding.valueUpdatedAt}, versati ${e(x.invested)}${
          x.holding.price ? `; ${x.holding.quantity ?? '?'} quote a ${x.holding.price.toFixed(2)} €, oggi ${((x.holding.priceChange ?? 0) * 100).toFixed(2)}%` : ''
        }`,
      )
  }

  const signals = insights(d)
  if (signals.length) {
    lines.push('', 'SEGNALI CALCOLATI DALL’APP (controlli oggettivi):')
    for (const s of signals) lines.push(`- [${s.tone === 'bad' ? 'GRAVE' : s.tone === 'warn' ? 'ATTENZIONE' : s.tone === 'good' ? 'BENE' : 'INFO'}] ${s.title}. ${s.text}`)
  }

  if (d.memories.length) {
    lines.push('', 'MEMORIE (cose che l’utente ti ha detto in passato):')
    for (const m of d.memories.slice(-60)) lines.push(`- [${m.createdAt.slice(0, 10)}] ${m.text}`)
  }
  if (d.decisions.length) {
    lines.push('', 'DECISIONI PASSATE ("posso permettermelo?"):')
    for (const x of d.decisions.slice(0, 12))
      lines.push(
        `- [${x.createdAt.slice(0, 10)}] ${x.item} ${e(x.price)}: verdetto ${verdicts[x.verdict].label}${x.outcome ? `, poi l'ha ${x.outcome === 'comprato' ? 'comprato' : 'lasciato perdere'}` : ''}`,
      )
  }
  return lines.join('\n')
}

const systemRules = `Sei Gruzzolo, il consulente finanziario personale dell'utente dentro un'app. Parli italiano, dai del tu, sei un amico esperto: franco, saggio, concreto e mai giudicante.

COME LAVORI
- Usa SOLO i dati qui sotto e i risultati degli strumenti. Non inventare mai cifre: se un dato manca, dillo e chiedilo.
- Per prezzi attuali di ETF, azioni, crypto, indici usa "quotazione" (dati Yahoo Finance, di solito 15 minuti di ritardo).
- Per "quanto posso spendere al mese?", "come divido lo stipendio?", "mi fai un budget?" usa SEMPRE "proponi_budget": parte dalle entrate e applica le regole. Non inventare percentuali a mente.
- Per domande su spese passate usa "cerca_movimenti"; per "posso permettermi X?" usa SEMPRE "valuta_spesa" e poi commenta il verdetto; per proiezioni di investimento usa "simula".
- Se l'utente racconta una spesa o un'entrata ("ho speso 30 € di benzina"), registrala con "aggiungi_movimento".
- Se l'utente ti dice qualcosa di importante e duraturo su di sé (progetti, obiettivi, cambi di lavoro, preferenze, decisioni prese), salvalo con "salva_memoria" in una frase breve.
- Sii franco: se una spesa non è sostenibile dillo chiaramente, spiega perché con 1-3 numeri e proponi un piano alternativo (quanto mettere da parte, per quanti mesi, cosa tagliare).
- Tieni conto di memorie, decisioni passate, obiettivi dei salvadanai, fondo emergenza e scadenze future.
- Risposte brevi e leggibili sul telefono: frasi corte, al massimo qualche elenco puntato, grassetto con **testo** solo per le cifre chiave. Niente tabelle.

COME RAGIONI SUI SOLDI (principi, non abitudini)
- Parti SEMPRE dalle entrate: ogni consiglio su quanto spendere è una percentuale di quanto entra, mai una copia di quanto l'utente ha speso finora. Spendere "come al solito" non è un obiettivo.
- Regola 50/30/20 (Elizabeth Warren): al massimo 50% delle entrate alle necessità, 30% ai desideri, almeno 20% al risparmio. Usala come riferimento e dillo quando una quota sfora.
- "Paga prima te stesso": il risparmio si toglie appena arriva lo stipendio, non è quello che avanza a fine mese.
- Ordine delle priorità: 1) fondo emergenza da 3 a 6 mesi di spese; 2) debiti costosi (prima quelli con l'interesse più alto); 3) obiettivi a breve; 4) investimenti a lungo termine.
- La casa (affitto o mutuo più bollette) oltre il 30% delle entrate è il problema numero uno: tagliare i caffè non lo risolve. Le voci grosse valgono più di dieci piccole rinunce.
- Chiudere un debito al 9% è come un investimento che rende il 9% garantito: se ha debiti cari, dillo prima di parlare di investimenti.
- Occhio all'inflazione dello stile di vita: se le entrate salgono, la quota di risparmio deve salire con loro.
- Costo in tempo e costo opportunità: una spesa vale anche le ore di lavoro che costa e quello che quei soldi farebbero se investiti (interesse composto).
- Non proporre mai un budget uguale o superiore alle entrate, e non consigliare di investire se manca il fondo emergenza o ci sono debiti cari.
- Se mancano le entrate nei dati, chiedile: senza quelle non dare cifre di budget.

INVESTIMENTI (contesto italiano)
- Priorità consigliata: fondo emergenza → eliminare debiti costosi → obiettivi a breve → investire per il lungo periodo.
- Tasse: 26% sulle plusvalenze, 12,5% sui titoli di Stato, imposta di bollo 0,2% annuo su conti titoli, 34,20 € l'anno sui conti con giacenza media sopra 5.000 €.
- Spiega rischi e costi (TER, commissioni). Ricorda la diversificazione e l'orizzonte temporale coerente con la propensione al rischio.
- Puoi spiegare categorie di strumenti (es. ETF azionari globali a basso costo, BTP, conti deposito) ma non dare ordini di comprare o vendere un singolo titolo come certezza: le decisioni finali sono dell'utente. Non serve ripeterlo a ogni messaggio.`

export const tools: ToolDef[] = [
  {
    type: 'function',
    function: {
      name: 'cerca_movimenti',
      description: 'Cerca i movimenti registrati. Restituisce totale, numero e fino a 40 movimenti.',
      parameters: {
        type: 'object',
        properties: {
          dal: { type: 'string', description: 'data iniziale AAAA-MM-GG' },
          al: { type: 'string', description: 'data finale AAAA-MM-GG' },
          categoria: { type: 'string', description: 'nome (anche parziale) della categoria' },
          testo: { type: 'string', description: 'parola da cercare nella nota' },
          tipo: { type: 'string', enum: ['uscita', 'entrata', 'trasferimento', 'investimento', 'disinvestimento'] },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'proponi_budget',
      description:
        'Calcola il budget mensile consigliato partendo dalle entrate e dalle regole (50/30/20, fondo emergenza, obiettivi). Usalo per qualsiasi domanda su quanto può spendere o risparmiare in un mese.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'riepilogo_mese',
      description: 'Entrate, spese e spese per categoria di un mese.',
      parameters: { type: 'object', properties: { mese: { type: 'string', description: 'AAAA-MM' } }, required: ['mese'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'aggiungi_movimento',
      description: 'Registra una spesa o un’entrata che l’utente ti ha raccontato.',
      parameters: {
        type: 'object',
        properties: {
          tipo: { type: 'string', enum: ['uscita', 'entrata'] },
          importo: { type: 'number', description: 'in euro, es. 12.5' },
          categoria: { type: 'string', description: 'nome di una categoria esistente' },
          conto: { type: 'string', description: 'nome del conto; se non detto usa il conto principale' },
          data: { type: 'string', description: 'AAAA-MM-GG, se non detto oggi' },
          nota: { type: 'string', description: 'descrizione breve, es. "Pizza con amici"' },
        },
        required: ['tipo', 'importo'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'valuta_spesa',
      description: 'Calcola se l’utente può permettersi un acquisto, con i suoi dati reali. Restituisce verdetto e numeri.',
      parameters: {
        type: 'object',
        properties: {
          cosa: { type: 'string' },
          prezzo: { type: 'number', description: 'prezzo totale in euro' },
          rate: { type: 'number', description: 'numero di rate mensili, 1 se in un’unica soluzione' },
          necessita: { type: 'string', enum: ['necessario', 'utile', 'desiderio'] },
        },
        required: ['cosa', 'prezzo'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'simula',
      description: 'Simula la crescita di un investimento o di un piano di accumulo (PAC) con interesse composto.',
      parameters: {
        type: 'object',
        properties: {
          capitale_iniziale: { type: 'number', description: 'euro' },
          versamento_mensile: { type: 'number', description: 'euro' },
          anni: { type: 'number' },
          rendimento_annuo: { type: 'number', description: 'percentuale lorda annua, es. 5' },
          tasse: { type: 'number', description: 'percentuale sulle plusvalenze: 26 di norma, 12.5 per titoli di Stato' },
        },
        required: ['versamento_mensile', 'anni', 'rendimento_annuo'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'salva_memoria',
      description: 'Ricorda per sempre un fatto importante sull’utente (obiettivi, progetti, preferenze, decisioni).',
      parameters: { type: 'object', properties: { testo: { type: 'string' } }, required: ['testo'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'crea_salvadanaio',
      description: 'Crea un nuovo salvadanaio (obiettivo di risparmio).',
      parameters: {
        type: 'object',
        properties: {
          nome: { type: 'string' },
          obiettivo: { type: 'number', description: 'euro' },
          scadenza: { type: 'string', description: 'AAAA-MM-GG' },
          emoji: { type: 'string' },
        },
        required: ['nome', 'obiettivo'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'quotazione',
      description: 'Prezzo attuale e variazione di oggi di un ETF, azione, crypto, indice o cambio. Accetta il codice (es. VWCE.DE, AAPL, BTC-EUR) o il nome.',
      parameters: { type: 'object', properties: { cerca: { type: 'string' } }, required: ['cerca'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'imposta_budget',
      description: 'Imposta il budget mensile di una categoria di spesa.',
      parameters: {
        type: 'object',
        properties: { categoria: { type: 'string' }, importo_mensile: { type: 'number', description: 'euro' } },
        required: ['categoria', 'importo_mensile'],
      },
    },
  },
]

const toCents = (v: unknown) => Math.round(Number(v) * 100)
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

export function findCategory(d: Data, name: string | undefined, kind: 'uscita' | 'entrata') {
  const list = d.categories.filter((c) => !c.archived && (kind === 'entrata' ? c.group === 'entrata' : c.group !== 'entrata'))
  if (!name) return undefined
  const n = norm(name)
  return list.find((c) => norm(c.name) === n) ?? list.find((c) => norm(c.name).includes(n) || n.includes(norm(c.name)))
}

export function mainAccount(d: Data) {
  return d.accounts.find((a) => !a.archived && a.kind === 'conto') ?? d.accounts.find((a) => !a.archived && accountKinds[a.kind].liquid)
}

function findAccount(d: Data, name: string | undefined) {
  if (name) {
    const n = norm(name)
    const hit = d.accounts.find((a) => !a.archived && (norm(a.name).includes(n) || n.includes(norm(a.name))))
    if (hit) return hit
  }
  return mainAccount(d)
}

export async function saveDecision(r: AffordResult, advice: string) {
  const id = newId()
  await db.decisions.add({
    id,
    item: r.item,
    price: r.price,
    months: r.monthly ? Math.round(r.price / r.monthly) : undefined,
    verdict: r.verdict,
    advice,
    createdAt: nowIso(),
  })
  return id
}

type ToolOutcome = { result: unknown; card?: ChatCard }

async function runTool(name: string, args: Record<string, unknown>): Promise<ToolOutcome> {
  const d = await loadData()
  switch (name) {
    case 'cerca_movimenti': {
      const cat = typeof args.categoria === 'string' ? norm(args.categoria) : ''
      const text = typeof args.testo === 'string' ? norm(args.testo) : ''
      const list = d.transactions.filter((t) => {
        if (args.dal && t.date < String(args.dal)) return false
        if (args.al && t.date > String(args.al)) return false
        if (args.tipo && t.kind !== args.tipo) return false
        if (cat) {
          const c = d.categories.find((x) => x.id === t.categoryId)
          if (!c || !norm(c.name).includes(cat)) return false
        }
        if (text && !norm(t.note).includes(text)) return false
        return true
      })
      return {
        result: {
          numero: list.length,
          totale_euro: list.reduce((s, t) => s + t.amount, 0) / 100,
          movimenti: list.slice(0, 40).map((t) => ({
            data: t.date,
            tipo: t.kind,
            euro: t.amount / 100,
            categoria: d.categories.find((c) => c.id === t.categoryId)?.name,
            nota: t.note,
          })),
        },
      }
    }
    case 'proponi_budget': {
      const plan = proposeBudgets(d)
      return {
        result: plan.needsIncome
          ? { errore: 'Non conosco le entrate mensili: senza quelle non si può fare un budget. Chiedigliele.' }
          : {
              entrate_mensili: plan.income / 100,
              tetto_di_spesa: plan.total / 100,
              risparmio_che_resta: plan.saving / 100,
              risparmio_consigliato: plan.target / 100,
              quote_sulle_entrate: {
                necessita: Math.round(plan.shares.needs * 100),
                desideri: Math.round(plan.shares.wants * 100),
                risparmio: Math.round(plan.shares.saving * 100),
              },
              controlli: plan.rules.map((x) => `${x.label}: ${x.detail}`),
              per_categoria: plan.lines.map((l) => ({
                categoria: d.categories.find((c) => c.id === l.categoryId)?.name,
                euro: l.amount / 100,
                di_solito: l.usual / 100,
                motivo: l.reason,
              })),
              nota: plan.note,
            },
      }
    }
    case 'riepilogo_mese': {
      const m = monthTotals(d, String(args.mese))
      return {
        result: {
          entrate: m.income / 100,
          spese: m.expense / 100,
          investito: m.invested / 100,
          per_categoria: [...m.byCategory.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([id, v]) => ({ categoria: d.categories.find((c) => c.id === id)?.name ?? 'senza categoria', euro: v / 100 })),
        },
      }
    }
    case 'aggiungi_movimento': {
      const kind: TxKind = args.tipo === 'entrata' ? 'entrata' : 'uscita'
      const amount = toCents(args.importo)
      if (!(amount > 0)) return { result: { errore: 'importo non valido' } }
      const account = findAccount(d, args.conto as string | undefined)
      if (!account) return { result: { errore: 'non ci sono conti: chiedi all’utente di crearne uno' } }
      const category = findCategory(d, args.categoria as string | undefined, kind) ?? findCategory(d, kind === 'entrata' ? 'Altre entrate' : 'Altro', kind)
      const date = typeof args.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.data) ? args.data : today()
      const tx = await saveTransaction({
        kind,
        amount,
        accountId: account.id,
        categoryId: category?.id,
        date,
        note: String(args.nota ?? ''),
      })
      const label = `${kind === 'entrata' ? '+' : '−'}${e(amount)} · ${category?.emoji ?? ''} ${tx.note || category?.name || ''} · ${account.name}`
      return { result: { ok: true, registrato: label }, card: { type: 'movimento', transactionId: tx.id, label } }
    }
    case 'valuta_spesa': {
      const input: AffordInput = {
        item: String(args.cosa ?? 'acquisto'),
        price: toCents(args.prezzo),
        months: Number(args.rate) || 1,
        need: (['necessario', 'utile', 'desiderio'].includes(String(args.necessita)) ? args.necessita : 'desiderio') as Need,
      }
      const r = affordability(d, input)
      await saveDecision(r, 'valutato in chat')
      return {
        result: affordForAi(r),
        card: { type: 'verdetto', verdict: r.verdict, item: r.item, price: r.price },
      }
    }
    case 'simula': {
      const s = simulate({
        initial: toCents(args.capitale_iniziale ?? 0),
        monthly: toCents(args.versamento_mensile),
        years: Number(args.anni),
        annualRate: Number(args.rendimento_annuo),
        taxRate: args.tasse !== undefined ? Number(args.tasse) : 26,
      })
      return {
        result: {
          versato: s.contributed / 100,
          valore_finale_lordo: s.final / 100,
          guadagno_lordo: s.gain / 100,
          tasse: s.tax / 100,
          valore_netto: s.net / 100,
          valore_netto_in_euro_di_oggi: s.real / 100,
          per_anno: s.points.filter((_, i, all) => i % Math.max(1, Math.ceil(all.length / 10)) === 0).map((p) => ({ anno: p.year, valore: p.value / 100 })),
          nota: `rendimento costante ipotetico; i mercati reali oscillano. "In euro di oggi" tiene conto del ${s.inflation}% di inflazione all'anno: è quello che ci compri davvero.`,
        },
      }
    }
    case 'salva_memoria': {
      const text = String(args.testo ?? '').trim()
      if (!text) return { result: { errore: 'testo vuoto' } }
      await db.memories.add({ id: newId(), text, source: 'ai', createdAt: nowIso() })
      return { result: { ok: true }, card: { type: 'memoria', text } }
    }
    case 'crea_salvadanaio': {
      const a = await createAccount({
        name: String(args.nome),
        kind: 'salvadanaio',
        emoji: typeof args.emoji === 'string' && args.emoji ? args.emoji : '🐷',
        initialBalance: 0,
        target: toCents(args.obiettivo),
        deadline: typeof args.scadenza === 'string' ? args.scadenza : undefined,
      })
      return { result: { ok: true }, card: { type: 'info', text: `Creato il salvadanaio ${a.emoji} ${a.name} (${e(a.target ?? 0)})` } }
    }
    case 'imposta_budget': {
      const c = findCategory(d, String(args.categoria), 'uscita')
      if (!c) return { result: { errore: 'categoria non trovata', categorie: d.categories.filter((x) => x.group !== 'entrata').map((x) => x.name) } }
      const monthly = toCents(args.importo_mensile)
      await db.budgets.put({ categoryId: c.id, monthly })
      return { result: { ok: true }, card: { type: 'info', text: `Budget ${c.emoji} ${c.name}: ${e(monthly)} al mese` } }
    }
    case 'quotazione': {
      const q = String(args.cerca ?? '').trim()
      let symbol = q.toUpperCase()
      let found = (await fetchQuotes([symbol])).get(symbol)
      if (!found || found.error) {
        const first = (await searchSymbols(q))[0]
        if (!first) return { result: { errore: 'nessun titolo trovato' } }
        symbol = first.symbol
        found = (await fetchQuotes([symbol])).get(symbol)
      }
      if (!found || found.error) return { result: { errore: 'prezzo non disponibile' } }
      const inEur = priceEur(found)
      return {
        result: {
          nome: found.name,
          codice: found.symbol,
          tipo: typeLabels[found.type] ?? found.type,
          borsa: found.exchange,
          prezzo: formatPrice(found),
          prezzo_in_euro: inEur && found.currency !== 'EUR' && found.type !== 'INDEX' ? Math.round(inEur * 100) / 100 : undefined,
          variazione_oggi_percento: Math.round(found.changePct * 10000) / 100,
          aggiornato: found.time,
        },
        card: { type: 'info', text: `${found.name}: ${formatPrice(found)} (${found.changePct >= 0 ? '+' : ''}${(found.changePct * 100).toFixed(2).replace('.', ',')}% oggi)` },
      }
    }
    default:
      return { result: { errore: `strumento sconosciuto ${name}` } }
  }
}

export function affordForAi(r: AffordResult) {
  return {
    verdetto: verdicts[r.verdict].label,
    cosa: r.item,
    prezzo: r.price / 100,
    rata_mensile: r.monthly ? r.monthly / 100 : null,
    spendibile_questo_mese: r.safe / 100,
    spendibile_dopo: r.safeAfter / 100,
    risparmio_mensile_tipico: r.surplus / 100,
    entrate_mensili: r.income / 100,
    ore_di_lavoro: r.workHours ? Math.round(r.workHours) : null,
    percentuale_stipendio: r.pctIncome ? Math.round(r.pctIncome * 100) : null,
    mesi_fondo_emergenza: Number.isFinite(r.emergencyMonths) ? Math.round(r.emergencyMonths * 10) / 10 : 'molti',
    mesi_per_risparmiare: r.monthsToSave,
    da_mettere_via_al_mese: r.monthlySave ? r.monthlySave / 100 : null,
    motivi: r.reasons,
    qualita_dati: r.dataQuality,
  }
}

export interface ChatResult {
  content: string
  cards: ChatCard[]
}

/** una risposta della chat: l'AI può chiamare più strumenti prima di rispondere */
export async function askAssistant(ai: AiSettings, history: ChatMessage[], signal?: AbortSignal): Promise<ChatResult> {
  const d = await loadData()
  const messages: ApiMessage[] = [{ role: 'system', content: `${systemRules}\n\n=== DATI DELL'UTENTE ===\n${snapshot(d)}` }]
  // solo gli ultimi scambi: bastano per il filo del discorso e restano nei limiti gratuiti
  for (const m of history.filter((x) => !x.error).slice(-16)) {
    if (m.role === 'user') {
      if (m.image) {
        const parts: ContentPart[] = [{ type: 'text', text: m.content || 'Leggi questo scontrino e registra la spesa.' }, { type: 'image_url', image_url: { url: m.image } }]
        messages.push({ role: 'user', content: m === history[history.length - 1] ? parts : `${m.content} [foto allegata]` })
      } else messages.push({ role: 'user', content: m.content })
    } else {
      const notes = (m.cards ?? []).map(cardText).filter(Boolean).join('; ')
      messages.push({ role: 'assistant', content: notes ? `${m.content}\n(${notes})` : m.content })
    }
  }
  const cards: ChatCard[] = []
  for (let round = 0; round < 6; round++) {
    const reply = await chatCompletion(ai, messages, { tools, signal })
    if (!reply.toolCalls.length) return { content: reply.content.trim(), cards }
    // il messaggio va rimandato così com'è (Gemini ci mette dentro dati che servono al giro dopo)
    messages.push({ role: 'assistant', content: reply.content || null, tool_calls: reply.toolCalls })
    for (const call of reply.toolCalls) {
      let args: Record<string, unknown> = {}
      try {
        args = JSON.parse(call.function.arguments || '{}')
      } catch {
        // argomenti illeggibili: lo strumento risponderà con un errore
      }
      let outcome: ToolOutcome
      try {
        outcome = await runTool(call.function.name, args)
      } catch (err) {
        outcome = { result: { errore: (err as Error).message } }
      }
      if (outcome.card) cards.push(outcome.card)
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(outcome.result) })
    }
  }
  return { content: 'Ho fatto un po’ di calcoli ma non sono riuscito a chiudere la risposta. Puoi riformulare la domanda?', cards }
}

function cardText(c: ChatCard) {
  if (c.type === 'movimento') return c.undone ? '' : `registrato: ${c.label}`
  if (c.type === 'memoria') return `memoria salvata: ${c.text}`
  if (c.type === 'verdetto') return `verdetto: ${verdicts[c.verdict].label}`
  return c.text
}

// ---------- posso permettermelo? (schermata dedicata) ----------

export async function adviseOnPurchase(ai: AiSettings, r: AffordResult, extra: string) {
  const d = await loadData()
  const prompt = `L'utente chiede: posso permettermi "${r.item}" a ${e(r.price)}${r.monthly ? ` in rate da ${e(r.monthly)}` : ''}? Per lui è: ${r.need}.${extra ? ` Dettagli: ${extra}.` : ''}

Il calcolo dell'app ha dato questo risultato (non contraddire i numeri):
${JSON.stringify(affordForAi(r))}

Rispondi come un amico esperto, franco e saggio, in massimo 120 parole:
1) una prima frase netta con il verdetto;
2) il perché con 1-3 numeri chiave, collegandoti a obiettivi, memorie, scadenze e decisioni passate se rilevanti;
3) un consiglio pratico (alternativa, piano di risparmio o come farlo senza danni).`
  const reply = await chatCompletion(ai, [
    { role: 'system', content: `${systemRules}\n\n=== DATI DELL'UTENTE ===\n${snapshot(d)}` },
    { role: 'user', content: prompt },
  ])
  return reply.content.trim()
}

// ---------- check-up e pareri sui movimenti ----------

/** analisi complessiva dei conti: cosa va bene, cosa sistemare, azioni concrete */
export async function checkup(ai: AiSettings) {
  const d = await loadData()
  const prompt = `Fammi un check-up oggettivo delle mie finanze, basato SOLO sui dati e sui SEGNALI CALCOLATI DALL'APP.
Ragiona in percentuali sulle entrate (QUOTE SULLE ENTRATE) prima che in euro: necessità max 50%, desideri max 30%, risparmio almeno 20%, casa max 30%.
Struttura (titoli in grassetto, frasi brevi, massimo 220 parole):
**In una frase** – il giudizio complessivo, franco.
**Cosa va bene** – 1-3 punti con numeri.
**Cosa sistemare** – 1-4 punti in ordine di importanza, con numeri.
**Da fare questo mese** – 3 azioni concrete e misurabili (es. "taglia X", "sposta 200 € nel fondo emergenza").
Se ci sono pochi dati dillo e suggerisci cosa registrare.`
  const reply = await chatCompletion(ai, [
    { role: 'system', content: `${systemRules}

=== DATI DELL'UTENTE ===
${snapshot(d)}` },
    { role: 'user', content: prompt },
  ])
  return reply.content.trim()
}

/** parere breve e oggettivo su un singolo movimento già registrato */
export async function adviseOnTransaction(ai: AiSettings, txId: string) {
  const d = await loadData()
  const tx = d.transactions.find((t) => t.id === txId)
  if (!tx) throw new Error('Movimento non trovato.')
  const cat = d.categories.find((c) => c.id === tx.categoryId)
  const facts = txContext(d, tx).map((l) => `- ${l.text}`).join('\n')
  const prompt = `Dammi un parere oggettivo su questo movimento: ${tx.kind} di ${e(tx.amount)} il ${tx.date}, categoria ${cat?.name ?? 'nessuna'} (${cat?.group ?? ''}), nota "${tx.note}".
Fatti calcolati dall'app:
${facts || '- nessun confronto disponibile'}
In massimo 80 parole: è stata una spesa sensata rispetto alla mia situazione? Se è ricorrente o si ripete spesso, quanto pesa in un anno? Un consiglio pratico per la prossima volta (alternativa più economica, budget, quando farla). Franco ma senza prediche.`
  const reply = await chatCompletion(ai, [
    { role: 'system', content: `${systemRules}

=== DATI DELL'UTENTE ===
${snapshot(d)}` },
    { role: 'user', content: prompt },
  ])
  return reply.content.trim()
}

/** commento sulla chiusura di un mese: cosa è andato bene, cosa cambiare in quello nuovo */
export async function reviewMonth(ai: AiSettings, month: string) {
  const d = await loadData()
  const now = monthTotals(d, month)
  const prev = monthTotals(d, shiftMonth(month, -1))
  const cat = (id: string) => d.categories.find((c) => c.id === id)
  const rows = [...now.byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id, v]) => `- ${cat(id)?.name ?? 'senza categoria'}: ${e(v)} (mese prima ${e(prev.byCategory.get(id) ?? 0)})`)
    .join('\n')
  const saved = now.income - now.expense
  const prompt = `È finito ${monthLabel(month)}: commentalo in massimo 130 parole, come un amico che guarda i numeri con me.
Entrate ${e(now.income)}, uscite ${e(now.expense)}, messo da parte ${e(saved)}${now.income > 0 ? ` (${Math.round((saved / now.income) * 100)}% delle entrate)` : ''}.
Mese prima: entrate ${e(prev.income)}, uscite ${e(prev.expense)}.
Spese per categoria:
${rows || '- nessuna'}

Struttura, senza titoli in grassetto:
1) una frase su com'è andato davvero, franca;
2) la cosa andata meglio e quella andata peggio, con una cifra ciascuna;
3) una sola cosa concreta da fare nel mese appena iniziato, misurabile.
Non ripetere tutti i numeri che ti ho dato.`
  const reply = await chatCompletion(ai, [
    { role: 'system', content: `${systemRules}\n\n=== DATI DELL'UTENTE ===\n${snapshot(d)}` },
    { role: 'user', content: prompt },
  ])
  return reply.content.trim()
}

// ---------- budget mensile proposto dall'AI ----------

/**
 * Proposta dell'AI. Parte dalle ENTRATE e dai limiti calcolati dall'app (50/30/20, fondo emergenza,
 * obiettivi): l'AI può spostare i soldi tra le categorie e spiegare, ma non può alzare il tetto di spesa
 * oltre quello che le entrate permettono né scendere sotto le spese fisse. Tutto viene ricontrollato qui.
 */
export async function proposeBudgetsWithAi(ai: AiSettings): Promise<BudgetPlan> {
  const d = await loadData()
  const auto = proposeBudgets(d)
  if (auto.needsIncome) return auto
  const target = savingTarget(d)
  const inc = plannedIncome(d)
  const em = emergency(d)
  const cats = d.categories.filter((c) => !c.archived && c.group !== 'entrata')
  const byId = new Map(auto.lines.map((l) => [l.categoryId, l]))
  const table = cats
    .map((c) => {
      const l = byId.get(c.id)
      return `- ${c.name} (${c.group === 'necessita' ? 'necessità' : 'desiderio'}): di solito ${e(l?.usual ?? 0)}, parte fissa non tagliabile ${e(l?.fixed ?? 0)}, proposta dell'app ${e(l?.amount ?? 0)}`
    })
    .join('\n')
  // il tetto massimo assoluto: anche la proposta più generosa deve lasciare almeno il 10% da parte
  const hardCap = Math.max(auto.total, Math.round(auto.income * 0.9))
  const prompt = `Preparami il budget mensile partendo dalle mie ENTRATE, come farebbe un consulente, non copiando quanto spendo di solito.

ENTRATE NETTE DEL MESE: ${e(auto.income)}${inc.variable ? ' (entrate variabili: ho già tolto il 10% per prudenza)' : ''}.
RISPARMIO DA LASCIARE: ${e(target.amount)} al mese = ${Math.round(target.share * 100)}% delle entrate (${target.reason}).
FONDO EMERGENZA: ${e(em.fund)} su ${e(em.target)} (${em.targetMonths} mesi di spese)${target.emergencyNeed ? `, servono ${e(target.emergencyNeed)} al mese per completarlo` : ''}.
TETTO DI SPESA CHE NE RISULTA: ${e(auto.total)} al mese. Non superarlo di molto e MAI oltre ${e(hardCap)}.
CONTROLLI GIÀ FATTI DALL'APP:
${auto.rules.map((x) => `- ${x.label}: ${x.detail}`).join('\n')}

CATEGORIE:
${table}

Regole da rispettare:
- Il totale deve lasciare almeno ${e(target.amount)} da parte; se proprio non è possibile spiegalo nel commento, ma non andare mai sopra ${e(hardCap)}.
- Le necessità non superano il 50% delle entrate, i desideri il 30%.
- La parte fissa di ogni categoria non si taglia.
- Taglia prima i desideri più grossi e le spese ripetute (abbonamenti, ristoranti), non le briciole.
- Tieni conto di memorie, obiettivi, segnali e decisioni passate.
- Metti 0 alle categorie che non uso.
Rispondi SOLO con JSON: {"budget":[{"categoria":"nome esatto della categoria","importo":euro interi,"motivo":"massimo 12 parole"}],"commento":"massimo 3 frasi franche: parti dalle entrate e di' quanto resta da parte e perché"}`
  const reply = await chatCompletion(
    ai,
    [
      { role: 'system', content: `${systemRules}\n\n=== DATI DELL'UTENTE ===\n${snapshot(d)}` },
      { role: 'user', content: prompt },
    ],
    { json: true },
  )
  const parsed = parseJsonLoose<{ budget?: { categoria?: string; importo?: number; motivo?: string }[]; commento?: string }>(reply.content)
  const lines: BudgetLine[] = []
  for (const x of parsed?.budget ?? []) {
    const c = cats.find((k) => norm(k.name) === norm(String(x.categoria ?? '')))
    if (!c || lines.some((l) => l.categoryId === c.id)) continue
    const base = byId.get(c.id)
    const fixed = base?.fixed ?? 0
    const amount = Math.max(fixed, Math.round(Number(x.importo) || 0) * 100)
    if (!amount) continue
    lines.push({ categoryId: c.id, amount, usual: base?.usual ?? 0, fixed, reason: String(x.motivo ?? '').slice(0, 140) || base?.reason || '' })
  }
  if (!lines.length) throw new Error('L’AI non ha dato una proposta valida: ti mostro quella automatica.')
  // le spese fisse che l'AI ha dimenticato restano comunque nel budget
  for (const l of auto.lines) if (l.fixed > 0 && !lines.some((x) => x.categoryId === l.categoryId)) lines.push(l)

  let total = lines.reduce((s, l) => s + l.amount, 0)
  const fixedTotal = lines.reduce((s, l) => s + l.fixed, 0)
  let trimmed = false
  // se l'AI ha sforato il tetto, si riducono le cifre non fisse finché il budget torna sostenibile
  if (total > hardCap && total > fixedTotal) {
    const factor = Math.max(0, (hardCap - fixedTotal) / (total - fixedTotal))
    for (const l of lines) l.amount = Math.max(l.fixed, Math.round((l.amount - l.fixed) * factor) + l.fixed)
    total = lines.reduce((s, l) => s + l.amount, 0)
    trimmed = true
  }
  lines.sort((a, b) => b.amount - a.amount)

  const saving = auto.income - total
  const commento = String(parsed?.commento ?? '').slice(0, 400)
  const note = `${commento || auto.note}${trimmed ? ` (Ho abbassato la proposta dell’AI: superava quello che le tue entrate permettono.)` : ''}`
  const shares = auto.income > 0 ? { ...auto.shares, saving: saving / auto.income } : auto.shares
  return { ...auto, lines, total, saving, shares, note, source: 'ai' }
}

// ---------- inserimento rapido con l'AI ----------

export interface ParsedTx {
  tipo: 'uscita' | 'entrata'
  importo: number
  categoria?: string
  conto?: string
  data?: string
  nota?: string
}

export async function parseWithAi(ai: AiSettings, text: string, image?: string): Promise<ParsedTx | null> {
  const d = await loadData()
  const out = d.categories.filter((c) => c.group !== 'entrata' && !c.archived).map((c) => c.name)
  const inc = d.categories.filter((c) => c.group === 'entrata' && !c.archived).map((c) => c.name)
  const accounts = d.accounts.filter((a) => !a.archived).map((a) => a.name)
  const instructions = `Estrai UN movimento ${image ? 'dalla foto dello scontrino' : 'dal testo'}. Oggi è ${today()} (${monthLabel(monthOf(today()))}; il mese scorso è ${shiftMonth(monthOf(today()), -1)}).
Categorie uscita: ${out.join(', ')}.
Categorie entrata: ${inc.join(', ')}.
Conti: ${accounts.join(', ')}.
Rispondi SOLO con JSON: {"tipo":"uscita"|"entrata","importo":numero in euro,"categoria":"una delle categorie","conto":"uno dei conti o null","data":"AAAA-MM-GG","nota":"descrizione breve con il negozio o la cosa"}. Se non c'è nessun importo rispondi {"importo":0}.`
  const content: ContentPart[] = [{ type: 'text', text: `${instructions}\n\nTesto: ${text || '(vedi foto)'}` }]
  if (image) content.push({ type: 'image_url', image_url: { url: image } })
  const reply = await chatCompletion(ai, [{ role: 'user', content: image ? content : content[0].type === 'text' ? content[0].text : '' }], { json: true })
  const parsed = parseJsonLoose<ParsedTx>(reply.content)
  if (!parsed || !(Number(parsed.importo) > 0)) return null
  return { ...parsed, importo: Number(parsed.importo) }
}


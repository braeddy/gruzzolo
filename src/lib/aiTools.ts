import type { ToolDef } from './ai'
import { db, newId, nowIso, setSetting, type ChatCard, type TxKind } from './db'
import { today } from './dates'
import { affordability, monthTotals, simulate, type AffordInput, type AffordResult, type Data, type Need } from './finance'
import { accountKinds, verdicts } from './labels'
import { createAccount, saveTransaction } from './ops'
import { proposeBudgets } from './budgetPlan'
import { calculate, debtPlan, savingOpportunities, scenario } from './advisor'
import { fetchQuotes, formatPrice, priceEur, searchSymbols, typeLabels } from './markets'
import { normText, parseAmount } from './aiContext'

// Gli strumenti dell'AI: tutti i conti li fa l'app, l'AI li chiede. Descrizioni brevi perché vanno mandate a ogni richiesta.

const e = (c: number) => `${(c / 100).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
const toCents = (v: unknown) => Math.round(Number(v) * 100)
const str = (description: string) => ({ type: 'string', description })
const num = (description: string) => ({ type: 'number', description })

const def = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []): ToolDef => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, ...(required.length ? { required } : {}) } },
})

const allTools: ToolDef[] = [
  def('calcola', 'Fa un conto esatto. Usalo per ogni cifra che non è già nei dati.', { espressione: str('es. (140*12)-300 oppure 1600*20%') }, ['espressione']),
  def('cerca_movimenti', 'Cerca i movimenti registrati: totale e dettagli.', {
    dal: str('AAAA-MM-GG'),
    al: str('AAAA-MM-GG'),
    categoria: str('nome anche parziale'),
    testo: str('parola nella nota'),
    tipo: { type: 'string', enum: ['uscita', 'entrata', 'trasferimento', 'investimento', 'disinvestimento'] },
  }),
  def('riepilogo_mese', 'Entrate, spese e spese per categoria di un mese.', { mese: str('AAAA-MM') }, ['mese']),
  def('valuta_spesa', 'Verdetto dell’app su un acquisto. Sempre per "posso permettermi X?".', { cosa: str('cosa'), prezzo: num('euro'), rate: num('numero di rate, 1 se subito'), necessita: { type: 'string', enum: ['necessario', 'utile', 'desiderio'] } }, ['cosa', 'prezzo']),
  def('proponi_budget', 'Budget mensile consigliato, partendo dalle entrate.'),
  def('dove_risparmiare', 'Le voci dove conviene tagliare, in ordine di quanto valgono.'),
  def(
    'scenario',
    'Cosa cambia se variano entrate o spese: avanzo e date del piano prima e dopo. In euro.',
    { entrate_in_piu: num('al mese'), spese_in_meno: num('al mese'), spese_in_piu: num('al mese'), entrata_una_tantum: num('una volta'), spesa_una_tantum: num('una volta') },
  ),
  def('piano_debiti', 'I debiti dal più caro e quanto si risparmia aggiungendo una cifra alla rata.', { extra_mensile: num('euro al mese in più') }),
  def('simula', 'Crescita di un investimento o PAC con interesse composto, tasse e inflazione.', { capitale_iniziale: num('euro'), versamento_mensile: num('euro'), anni: num('anni'), rendimento_annuo: num('% lorda, es. 5'), tasse: num('% plusvalenze: 26, o 12.5 titoli di Stato') }, ['versamento_mensile', 'anni', 'rendimento_annuo']),
  def('quotazione', 'Prezzo attuale di ETF, azione, crypto, indice o cambio.', { cerca: str('codice o nome') }, ['cerca']),
  def('aggiungi_movimento', 'Registra una spesa o entrata GIÀ fatta che l’utente ha raccontato.', { tipo: { type: 'string', enum: ['uscita', 'entrata'] }, importo: num('euro'), categoria: str('nome categoria'), conto: str('nome conto'), data: str('AAAA-MM-GG, se non detto oggi'), nota: str('descrizione breve') }, ['tipo', 'importo']),
  def('salva_memoria', 'Ricorda un fatto importante e duraturo sull’utente.', { testo: str('una frase') }, ['testo']),
  def('crea_salvadanaio', 'Crea un obiettivo di risparmio, se l’utente lo chiede.', { nome: str('nome'), obiettivo: num('euro'), scadenza: str('AAAA-MM-GG'), emoji: str('emoji') }, ['nome', 'obiettivo']),
  def('imposta_budget', 'Imposta il budget del mese (senza categoria) o il limite di una categoria, solo se l’utente lo chiede.', { categoria: str('vuoto per il budget generale'), importo_mensile: num('euro') }, ['importo_mensile']),
]

export const pickTools = (names: string[]) => allTools.filter((t) => names.includes(t.function.name))
export const toolLabels: Record<string, string> = {
  calcola: 'Faccio i conti…',
  cerca_movimenti: 'Cerco tra i tuoi movimenti…',
  riepilogo_mese: 'Guardo il mese…',
  valuta_spesa: 'Valuto la spesa…',
  proponi_budget: 'Calcolo il budget…',
  dove_risparmiare: 'Cerco dove risparmiare…',
  scenario: 'Provo a cambiare i conti…',
  piano_debiti: 'Guardo i debiti…',
  simula: 'Simulo l’investimento…',
  quotazione: 'Controllo il prezzo…',
  aggiungi_movimento: 'Registro il movimento…',
  salva_memoria: 'Me lo segno…',
  crea_salvadanaio: 'Creo il salvadanaio…',
  imposta_budget: 'Imposto il budget…',
}

export function findCategory(d: Data, name: string | undefined, kind: 'uscita' | 'entrata') {
  const list = d.categories.filter((c) => !c.archived && (kind === 'entrata' ? c.group === 'entrata' : c.group !== 'entrata'))
  if (!name) return undefined
  const n = normText(name)
  return list.find((c) => normText(c.name) === n) ?? list.find((c) => normText(c.name).includes(n) || n.includes(normText(c.name)))
}

export function mainAccount(d: Data) {
  return d.accounts.find((a) => !a.archived && a.kind === 'conto') ?? d.accounts.find((a) => !a.archived && accountKinds[a.kind].liquid)
}

function findAccount(d: Data, name: string | undefined) {
  if (name) {
    const n = normText(name)
    const hit = d.accounts.find((a) => !a.archived && (normText(a.name).includes(n) || n.includes(normText(a.name))))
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

export type ToolOutcome = { result: unknown; card?: ChatCard }

export interface ToolContext {
  d: Data
  /** l'ultima cosa detta dall'utente: serve a non registrare cifre mai dette */
  question: string
  hasImage?: boolean
  /** prova: nessuna scrittura nel database (esame del consulente) */
  dryRun?: boolean
  /** quanti movimenti restituire al massimo */
  maxItems: number
}

/** frase ipotetica: "se spendessi 30 euro", "posso spendere 30 euro?" */
const hypothetical = /\b(se|posso|potrei|dovrei|vorrei|conviene|quanto costa|e se|immagina)\b/
const factual = /\bho (speso|pagato|comprato|preso|ricevuto|incassato|fatto)\b|\bmi hanno\b|\bscontrino\b|\bregistra\b|\bsegna\b|\baggiungi\b/

/** l'AI non può registrare movimenti da sola: la cifra deve essere nelle parole dell'utente (o nella foto) */
function movementGuard(ctx: ToolContext, cents: number): string | null {
  if (ctx.hasImage) return null
  const q = normText(ctx.question)
  if (hypothetical.test(q) && !factual.test(q)) return 'Sembra un’ipotesi, non una spesa già fatta: non registrare, chiedi conferma.'
  const said = parseAmount(ctx.question)
  const digits = [...ctx.question.matchAll(/\d[\d.,]*/g)].map((m) => Math.round(Number(m[0].replace(/\./g, '').replace(',', '.')) * 100))
  if (said === null && !digits.length) return null // cifra scritta a parole: "trenta euro"
  return said === cents || digits.includes(cents) ? null : `L’utente non ha detto questa cifra (${e(cents)}): chiedi conferma prima di registrare.`
}

export async function runTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutcome> {
  const { d, dryRun } = ctx
  switch (name) {
    case 'calcola': {
      try {
        return { result: { risultato: calculate(String(args.espressione ?? '')) } }
      } catch {
        return { result: { errore: 'Espressione non valida: usa numeri e + - * / ( ) %' } }
      }
    }
    case 'cerca_movimenti': {
      const cat = typeof args.categoria === 'string' ? normText(args.categoria) : ''
      const text = typeof args.testo === 'string' ? normText(args.testo) : ''
      const list = d.transactions.filter((t) => {
        if (args.dal && t.date < String(args.dal)) return false
        if (args.al && t.date > String(args.al)) return false
        if (args.tipo && t.kind !== args.tipo) return false
        if (cat) {
          const c = d.categories.find((x) => x.id === t.categoryId)
          if (!c || !normText(c.name).includes(cat)) return false
        }
        if (text && !normText(t.note).includes(text)) return false
        return true
      })
      return {
        result: {
          numero: list.length,
          totale_euro: list.reduce((s, t) => s + t.amount, 0) / 100,
          ...(list.length > ctx.maxItems ? { mostrati: ctx.maxItems } : {}),
          movimenti: list.slice(0, ctx.maxItems).map((t) => ({ data: t.date, euro: t.amount / 100, categoria: d.categories.find((c) => c.id === t.categoryId)?.name, nota: t.note })),
        },
      }
    }
    case 'riepilogo_mese': {
      const m = monthTotals(d, String(args.mese))
      if (!m.count) return { result: { nessun_movimento: true, mese: String(args.mese) } }
      return {
        result: {
          entrate: m.income / 100,
          spese: m.expense / 100,
          investito: m.invested / 100,
          per_categoria: [...m.byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, v]) => ({ categoria: d.categories.find((c) => c.id === id)?.name ?? 'senza categoria', euro: v / 100 })),
        },
      }
    }
    case 'valuta_spesa': {
      const input: AffordInput = {
        item: String(args.cosa ?? 'acquisto'),
        price: toCents(args.prezzo),
        months: Number(args.rate) || 1,
        need: (['necessario', 'utile', 'desiderio'].includes(String(args.necessita)) ? args.necessita : 'desiderio') as Need,
      }
      if (!(input.price > 0)) return { result: { errore: 'prezzo non valido: chiedilo all’utente' } }
      const r = affordability(d, input)
      if (!dryRun) await saveDecision(r, 'valutato in chat')
      return { result: affordForAi(r), card: { type: 'verdetto', verdict: r.verdict, item: r.item, price: r.price } }
    }
    case 'proponi_budget': {
      const plan = proposeBudgets(d)
      if (plan.needsIncome) return { result: { errore: 'Non conosco le entrate: chiedile prima di dare cifre.' } }
      return {
        result: {
          entrate: plan.income / 100,
          tetto_di_spesa: plan.total / 100,
          da_parte: plan.saving / 100,
          quote: { necessita: Math.round(plan.shares.needs * 100), desideri: Math.round(plan.shares.wants * 100), risparmio: Math.round(plan.shares.saving * 100) },
          avvisi: plan.rules.filter((x) => x.tone === 'warn' || x.tone === 'bad').map((x) => `${x.label}: ${x.detail}`),
          per_categoria: plan.lines.slice(0, 10).map((l) => ({ categoria: d.categories.find((c) => c.id === l.categoryId)?.name, euro: l.amount / 100, di_solito: l.usual / 100 })),
        },
      }
    }
    case 'dove_risparmiare':
      return { result: { voci: savingOpportunities(d).map((o) => ({ voce: o.title, dettaglio: o.detail, al_mese: o.monthly / 100, in_un_anno: (o.monthly * 12) / 100 })) } }
    case 'scenario': {
      const s = scenario(d, {
        moreIncome: toCents(args.entrate_in_piu ?? 0),
        lessExpense: toCents(args.spese_in_meno ?? 0),
        moreExpense: toCents(args.spese_in_piu ?? 0),
        cashIn: toCents(args.entrata_una_tantum ?? 0),
        cashOut: toCents(args.spesa_una_tantum ?? 0),
      })
      return {
        result: {
          avanzo_al_mese_prima: s.roomBefore / 100,
          avanzo_al_mese_dopo: s.roomAfter / 100,
          differenza_in_un_anno: s.yearly / 100,
          quota_risparmio_prima: `${Math.round(s.rateBefore * 100)}%`,
          quota_risparmio_dopo: `${Math.round(s.rateAfter * 100)}%`,
          piano: s.steps.slice(0, 5).map((x) => ({ passo: x.title, mesi_prima: x.monthsBefore, mesi_dopo: x.monthsAfter, finisce_prima: x.before, finisce_dopo: x.after })),
        },
      }
    }
    case 'piano_debiti': {
      const plan = debtPlan(d, args.extra_mensile !== undefined ? toCents(args.extra_mensile) : undefined)
      if (!plan.rows.length) return { result: { nessun_debito: true } }
      return {
        result: {
          extra_al_mese: plan.extra / 100,
          debiti: plan.rows.map((x) => ({
            nome: x.debt.name,
            tasso: x.debt.rate,
            residuo: x.status.balance / 100,
            rata: x.debt.monthly / 100,
            interessi_al_mese: x.status.monthlyInterest / 100,
            mesi_che_mancano: x.status.monthsLeft,
            mesi_con_extra: x.faster.months,
            interessi_risparmiati: x.interestSaved !== null ? x.interestSaved / 100 : null,
          })),
        },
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
          valore_lordo: s.final / 100,
          tasse: s.tax / 100,
          valore_netto: s.net / 100,
          netto_in_euro_di_oggi: s.real / 100,
          nota: `rendimento costante ipotetico, i mercati oscillano. "In euro di oggi" tiene conto del ${s.inflation}% di inflazione.`,
        },
      }
    }
    case 'quotazione': {
      const q = String(args.cerca ?? '').trim()
      if (!q) return { result: { errore: 'cosa cerco?' } }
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
          prezzo: formatPrice(found),
          prezzo_in_euro: inEur && found.currency !== 'EUR' && found.type !== 'INDEX' ? Math.round(inEur * 100) / 100 : undefined,
          variazione_oggi_percento: Math.round(found.changePct * 10000) / 100,
          aggiornato: found.time,
        },
        card: { type: 'info', text: `${found.name}: ${formatPrice(found)} (${found.changePct >= 0 ? '+' : ''}${(found.changePct * 100).toFixed(2).replace('.', ',')}% oggi)` },
      }
    }
    case 'aggiungi_movimento': {
      const kind: TxKind = args.tipo === 'entrata' ? 'entrata' : 'uscita'
      const amount = toCents(args.importo)
      if (!(amount > 0)) return { result: { errore: 'importo non valido' } }
      const stop = movementGuard(ctx, amount)
      if (stop) return { result: { errore: stop } }
      const account = findAccount(d, args.conto as string | undefined)
      if (!account) return { result: { errore: 'non ci sono conti: chiedi all’utente di crearne uno' } }
      const category = findCategory(d, args.categoria as string | undefined, kind) ?? findCategory(d, kind === 'entrata' ? 'Altre entrate' : 'Altro', kind)
      const date = typeof args.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.data) && args.data <= today() ? args.data : today()
      const note = String(args.nota ?? '')
      const label = `${kind === 'entrata' ? '+' : '−'}${e(amount)} · ${category?.emoji ?? ''} ${note || category?.name || ''} · ${account.name}`
      if (dryRun) return { result: { ok: true, registrato: label } }
      const tx = await saveTransaction({ kind, amount, accountId: account.id, categoryId: category?.id, date, note })
      return { result: { ok: true, registrato: label }, card: { type: 'movimento', transactionId: tx.id, label } }
    }
    case 'salva_memoria': {
      const text = String(args.testo ?? '').trim()
      if (!text) return { result: { errore: 'testo vuoto' } }
      // non serve ricordare due volte la stessa cosa
      if (d.memories.some((m) => normText(m.text) === normText(text))) return { result: { ok: true, gia_saputo: true } }
      if (!dryRun) await db.memories.add({ id: newId(), text, source: 'ai', createdAt: nowIso() })
      return { result: { ok: true }, card: dryRun ? undefined : { type: 'memoria', text } }
    }
    case 'crea_salvadanaio': {
      const target = toCents(args.obiettivo)
      if (!(target > 0)) return { result: { errore: 'obiettivo non valido' } }
      if (dryRun) return { result: { ok: true } }
      const a = await createAccount({
        name: String(args.nome),
        kind: 'salvadanaio',
        emoji: typeof args.emoji === 'string' && args.emoji ? args.emoji : '🐷',
        initialBalance: 0,
        target,
        deadline: typeof args.scadenza === 'string' ? args.scadenza : undefined,
      })
      return { result: { ok: true }, card: { type: 'info', text: `Creato il salvadanaio ${a.emoji} ${a.name} (${e(a.target ?? 0)})` } }
    }
    case 'imposta_budget': {
      const monthly = toCents(args.importo_mensile)
      if (!(monthly > 0)) return { result: { errore: 'importo non valido' } }
      const asked = /budget|limite|tetto|imposta/.test(normText(ctx.question))
      if (!asked) return { result: { errore: 'L’utente non ha chiesto di impostare un budget: proponilo soltanto.' } }
      if (!args.categoria) {
        const income = proposeBudgets(d).income
        if (income > 0 && monthly >= income) return { result: { errore: `Un budget di ${e(monthly)} è pari o oltre le entrate (${e(income)}): spiegalo e non impostarlo.` } }
        if (dryRun) return { result: { ok: true } }
        await setSetting('monthlyBudget', monthly)
        return { result: { ok: true }, card: { type: 'info', text: `Budget del mese: ${e(monthly)}` } }
      }
      const c = findCategory(d, String(args.categoria), 'uscita')
      if (!c) return { result: { errore: 'categoria non trovata', categorie: d.categories.filter((x) => x.group !== 'entrata' && !x.archived).map((x) => x.name) } }
      if (dryRun) return { result: { ok: true } }
      await db.budgets.put({ categoryId: c.id, monthly })
      return { result: { ok: true }, card: { type: 'info', text: `Limite ${c.name}: ${e(monthly)} al mese` } }
    }
  }
  return { result: { errore: `strumento sconosciuto: ${name}` } }
}

import { buildPdf, type Block } from './pdf'
import { fullDate, monthLabel, today } from './dates'
import type { MonthPlan } from './db'
import type { Data } from './finance'
import { budgetLine, checkLine, compareItems, fixedLine, goalText, groupPeriod, otherLines, paceNote, r0, rateLine, type GroupReport, type MonthReport, type YearReport } from './report'

// I resoconti come elenco di blocchi per il PDF. Prima pagina: il riassunto che basta da solo. Dopo: i dettagli.

const made = () => `Resoconto di Gruzzolo, creato il ${fullDate(today())}`
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function monthPdf(d: Data, rep: MonthReport, plan: MonthPlan | undefined, comment: string | null, friends: string[]) {
  const name = monthLabel(rep.month)
  const b: Block[] = [{ type: 'title', text: `Com'è andato ${name}`, sub: made() }]
  b.push({ type: 'hero', label: rep.saved >= 0 ? 'Hai risparmiato' : 'Hai speso più di quanto è entrato', value: r0(Math.abs(rep.saved)), note: rateLine(rep) ?? undefined })
  b.push({ type: 'stats', items: [{ label: 'Entrate', value: r0(rep.income) }, { label: 'Uscite', value: r0(rep.expense) }, ...(rep.budget ? [{ label: 'Budget', value: r0(rep.budget.amount) }] : [])] })
  const budget = budgetLine(rep)
  if (budget) b.push({ type: 'text', text: budget })
  if (rep.check) b.push({ type: 'text', text: checkLine(rep.check) })

  b.push({ type: 'heading', text: 'Dove sono andati i soldi' })
  const fixed = fixedLine(rep)
  if (fixed) b.push({ type: 'text', text: fixed, muted: true })
  b.push({ type: 'bars', items: rep.categories.slice(0, 8).map((c) => ({ label: c.name, value: c.amount, right: `${r0(c.amount)} - ${Math.round((c.amount / Math.max(1, rep.expense)) * 100)}%` })) })

  const goal = plan?.goal ?? rep.suggestion
  if (goal) {
    b.push({ type: 'heading', text: 'Obiettivo per il mese dopo' })
    b.push({ type: 'text', text: goalText(d, goal) })
  }
  if (plan?.note) {
    b.push({ type: 'heading', text: 'La tua nota' })
    b.push({ type: 'text', text: plan.note })
  }

  b.push({ type: 'pagebreak' })
  if (rep.usualMonths > 0) {
    b.push({ type: 'heading', text: 'Rispetto al solito' })
    b.push({ type: 'text', text: `La tacca è quanto spendi di solito (media degli ultimi ${rep.usualMonths === 1 ? 'mese' : `${rep.usualMonths} mesi`}).`, muted: true })
    b.push({ type: 'compare', items: compareItems(rep) })
  }
  b.push({ type: 'heading', text: 'Come hai speso nel mese' })
  b.push({ type: 'pace', daily: rep.daily, days: rep.days, budget: rep.dailyBudget, note: paceNote(rep) })
  if (rep.income > 0) {
    b.push({ type: 'heading', text: 'Necessità, desideri, risparmio' })
    b.push({ type: 'split', ...rep.split })
  }
  if (rep.top.length) {
    b.push({ type: 'heading', text: 'Le spese più grandi' })
    b.push({ type: 'list', items: rep.top.map((x) => ({ left: x.note, right: r0(x.amount), sub: `${x.category} - ${fullDate(x.date)}${x.rare ? ' - spesa straordinaria' : ''}` })) })
  }
  const extra = otherLines(rep, friends)
  if (extra.length) {
    b.push({ type: 'heading', text: 'Salvadanai, debiti e amici' })
    b.push({ type: 'list', items: extra })
  }
  if (comment) {
    b.push({ type: 'heading', text: 'Il parere del consulente' })
    b.push({ type: 'text', text: comment.replace(/\*\*/g, '') })
  }
  return { blob: buildPdf(`Resoconto ${name}`, b), name: `Gruzzolo ${rep.month}.pdf` }
}

export function yearPdf(rep: YearReport, comment: string | null) {
  const b: Block[] = [{ type: 'title', text: `Il tuo ${rep.year} in Gruzzolo`, sub: made() }]
  b.push({ type: 'hero', label: rep.saved >= 0 ? 'Hai risparmiato' : 'Hai speso più di quanto è entrato', value: r0(Math.abs(rep.saved)), note: rateLine({ ...rep, income: rep.income }) ?? undefined })
  b.push({ type: 'stats', items: [{ label: 'Entrate', value: r0(rep.income) }, { label: 'Uscite', value: r0(rep.expense) }, { label: 'Messi da parte', value: r0(Math.max(0, rep.setAside)) }] })
  if (rep.best) b.push({ type: 'text', text: `Il mese migliore: ${monthLabel(rep.best.month)} (${rep.best.saved >= 0 ? `risparmiati ${r0(rep.best.saved)}` : `${r0(-rep.best.saved)} più del guadagnato`}).` })
  if (rep.worst) b.push({ type: 'text', text: `Il mese più difficile: ${monthLabel(rep.worst.month)} (${rep.worst.saved >= 0 ? `risparmiati ${r0(rep.worst.saved)}` : `${r0(-rep.worst.saved)} più del guadagnato`}).` })
  if (rep.goals.total) b.push({ type: 'text', text: `Obiettivi del mese raggiunti: ${rep.goals.done} su ${rep.goals.total}.` })
  b.push({ type: 'heading', text: 'Mese per mese' })
  const first = Math.max(0, rep.months.findIndex((m) => m.income > 0 || m.expense > 0))
  b.push({ type: 'columns', items: rep.months.slice(first).map((m) => ({ label: cap(monthLabel(m.month)).slice(0, 3), value: m.expense, ref: m.budget })), note: 'Le colonne sono le uscite di ogni mese; la lineetta è il budget.' })
  b.push({ type: 'heading', text: "Dove sono andati i soldi nell'anno" })
  b.push({ type: 'text', text: fixedLine(rep) ?? '', muted: true })
  b.push({ type: 'bars', items: rep.categories.slice(0, 10).map((c) => ({ label: c.name, value: c.amount, right: `${r0(c.amount)} - ${Math.round((c.amount / Math.max(1, rep.expense)) * 100)}%` })) })
  b.push({ type: 'pagebreak' })
  if (rep.income > 0) {
    b.push({ type: 'heading', text: 'Necessità, desideri, risparmio' })
    b.push({ type: 'split', ...rep.split })
  }
  if (rep.top.length) {
    b.push({ type: 'heading', text: "Le spese più grandi dell'anno" })
    b.push({ type: 'list', items: rep.top.map((x) => ({ left: x.note, right: r0(x.amount), sub: `${x.category} - ${fullDate(x.date)}` })) })
  }
  if (rep.yearlyFixed.length) {
    b.push({ type: 'heading', text: "Spese fisse e abbonamenti: quanto costano in un anno" })
    b.push({ type: 'list', items: rep.yearlyFixed.slice(0, 12).map((x) => ({ left: x.name, right: `${r0(x.yearly)} all'anno` })) })
  }
  const extra = otherLines({ ...rep, newFixed: [] }, [])
  if (extra.length) {
    b.push({ type: 'heading', text: 'Salvadanai, debiti e amici' })
    b.push({ type: 'list', items: extra })
  }
  if (comment) {
    b.push({ type: 'heading', text: 'Il parere del consulente' })
    b.push({ type: 'text', text: comment.replace(/\*\*/g, '') })
  }
  return { blob: buildPdf(`Il tuo ${rep.year}`, b), name: `Gruzzolo anno ${rep.year}.pdf` }
}

export { deliverPdf } from './pdf'

export function groupPdf(rep: GroupReport) {
  const b: Block[] = [{ type: 'title', text: `Resoconto «${rep.name}»`, sub: [groupPeriod(rep), made()].filter(Boolean).join(' - ') }]
  b.push({ type: 'hero', label: 'Spesi in tutto', value: r0(rep.total), note: `${rep.count} spese${rep.days > 1 ? `, ${rep.days} giorni` : ''}` })
  b.push({ type: 'stats', items: [{ label: 'A testa', value: r0(rep.perPerson) }, ...(rep.days > 1 ? [{ label: 'Al giorno', value: r0(rep.perDay) }] : [])] })
  b.push({ type: 'heading', text: 'Chi ha pagato' })
  b.push({ type: 'list', items: rep.people.map((p) => ({ left: p.name, right: r0(p.paid), sub: `la sua parte ${r0(p.share)} - ${p.balance === 0 ? 'in pari' : p.balance > 0 ? `deve ricevere ${r0(p.balance)}` : `deve dare ${r0(-p.balance)}`}` })) })
  b.push({ type: 'heading', text: rep.transfers.length ? 'Per sistemare i conti' : 'Tutti in pari' })
  if (rep.transfers.length) b.push({ type: 'list', items: rep.transfers.map((t) => ({ left: `${t.from} dà a ${t.to}`, right: r0(t.amount) })) })
  if (rep.categories.length) {
    b.push({ type: 'heading', text: 'In cosa' })
    b.push({ type: 'bars', items: rep.categories.map((c) => ({ label: c.label, value: c.amount, right: `${r0(c.amount)} - ${Math.round((c.amount / Math.max(1, rep.total)) * 100)}%` })) })
  }
  if (rep.top.length) {
    b.push({ type: 'heading', text: 'Le spese più grandi' })
    b.push({ type: 'list', items: rep.top.map((x) => ({ left: x.title, right: r0(x.amount), sub: `pagata da ${x.paidBy} - ${fullDate(x.date)}` })) })
  }
  return { blob: buildPdf(`Resoconto ${rep.name}`, b), name: `Gruzzolo ${rep.name.replace(/[\/:*?"<>|]/g, '')}.pdf` }
}

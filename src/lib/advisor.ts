import { addDays, monthOf, shiftMonth, today } from './dates'
import {
  debtTotals,
  emergency,
  goalStatus,
  payoff,
  pots,
  typical,
  type Data,
} from './finance'
import { eur } from './money'

// Il ragionamento del consulente, senza AI: che cosa conviene fare adesso, dove si può risparmiare
// e cosa succede se cambia qualcosa. Sempre gli stessi conti per tutti: funziona anche senza chiave,
// e quando l'AI c'è riceve questi risultati invece di doverli immaginare.
// Tutto parte da quanto entra e quanto esce ogni mese, mai da un saldo.

const r = (c: number) => eur(c, { round: true })

/** sopra questo tasso un debito viene prima del fondo emergenza completo */
const expensiveRate = 8
/** sotto questo tasso non vale la pena anticipare: basta pagare la rata */
const worthPrepayingRate = 4

// ---------- la strada da seguire ----------

export interface PlanStep {
  id: string
  kind: 'entrate' | 'perdita' | 'cuscinetto' | 'debito-caro' | 'fondo' | 'debito' | 'obiettivi' | 'ritmo'
  title: string
  why: string
  /** quanto manca per finire questo passo */
  gap: number
  /** quanto metterci ogni mese */
  monthly: number
  /** quanti mesi ci vogliono (0: fatto, null: non si può dire) */
  months: number | null
  /** il mese in cui finisce (AAAA-MM) */
  until: string | null
  done: boolean
  to?: string
}

export interface MoneyPlan {
  steps: PlanStep[]
  next: PlanStep | null
  /** quanto avanza ogni mese */
  room: number
  income: number
}

/**
 * Il piano in ordine di priorità: si fa un passo alla volta, usando tutto quello che avanza.
 * L'ordine è quello classico: smettere di perdere soldi, un mese di spese da parte, debiti cari,
 * fondo emergenza pieno, altri debiti, obiettivi. Quando un debito finisce, la sua rata si libera.
 */
export function moneyPlan(d: Data): MoneyPlan {
  const typ = typical(d)
  const now = monthOf(today())
  const income = typ.income
  if (typ.income <= 0) {
    const ask: PlanStep = {
      id: 'entrate',
      kind: 'entrate',
      title: 'Dimmi quanto entra ogni mese',
      why: 'Senza le entrate non posso dirti niente di serio: tutto il resto si calcola da lì.',
      gap: 0,
      monthly: 0,
      months: null,
      until: null,
      done: false,
      to: '/impostazioni/profilo',
    }
    return { steps: [ask], next: ask, room: 0, income: 0 }
  }

  const em = emergency(d)
  const dt = debtTotals(d)
  let room = typ.surplus
  const startRoom = room
  let elapsed: number | null = 0
  const steps: PlanStep[] = []

  /** aggiunge un passo, che si fa con quello che avanza ogni mese */
  function add(step: Pick<PlanStep, 'id' | 'kind' | 'title' | 'why' | 'to'>, gap: number, months?: (left: number) => number | null) {
    const left = gap
    const done = left <= 0
    const need: number | null = done ? 0 : months ? months(left) : room > 0 ? Math.ceil(left / room) : null
    if (elapsed !== null) elapsed = need === null ? null : elapsed + need
    steps.push({ ...step, gap: left, monthly: done ? 0 : Math.max(0, room), months: need, until: elapsed === null ? null : shiftMonth(now, elapsed), done })
  }

  if (room <= 0)
    steps.push({
      id: 'perdita',
      kind: 'perdita',
      title: 'Smetti di spendere più di quanto entra',
      why: room < 0 ? `Ogni mese escono ${r(-room)} più di quanti ne entrano. Finché è così, qualsiasi altro piano regge poco.` : 'Entra esattamente quanto esce: basta un imprevisto per andare sotto.',
      gap: -room,
      monthly: 0,
      months: null,
      until: null,
      done: false,
      to: '/movimenti',
    })

  const monthCost = typ.expense
  const fund = em.fund
  if (monthCost > 0) {
    add(
      {
        id: 'cuscinetto',
        kind: 'cuscinetto',
        title: 'Metti da parte il primo mese di spese',
        why: `Nei salvadanai ci sono ${r(fund)} e ogni mese spendi ${r(monthCost)}: oggi un imprevisto finirebbe su carta o a debito.`,
        to: '/obiettivi',
      },
      Math.max(0, monthCost - fund),
    )
  }

  /** quando un debito finisce e la sua rata era già tra le spese, quei soldi si liberano per il passo dopo */
  const pays = (debtId: string) =>
    d.recurring.some((x) => x.active && x.debtId === debtId) || d.transactions.some((t) => t.debtId === debtId && t.date >= addDays(today(), -62))

  const open = dt.open.slice().sort((a, b) => b.debt.rate - a.debt.rate)
  const debtStep = (x: (typeof open)[number], kind: 'debito-caro' | 'debito') => {
    const rate = x.debt.rate.toLocaleString('it-IT')
    add(
      {
        id: `debito-${x.debt.id}`,
        kind,
        title: kind === 'debito-caro' ? `Chiudi ${x.debt.name}` : `Anticipa ${x.debt.name}`,
        why:
          kind === 'debito-caro'
            ? `Al ${rate}% ti costa ${r(x.status.monthlyInterest)} al mese di soli interessi: chiuderlo è il risparmio più sicuro che hai.`
            : `Al ${rate}% restituirlo prima ti fa risparmiare interessi, senza rischi.`,
        to: `/debiti/${x.debt.id}`,
      },
      x.status.balance,
      (left) => payoff(left, x.debt.rate, x.debt.monthly + Math.max(0, room)).months,
    )
    if (pays(x.debt.id)) room += x.debt.monthly
  }
  for (const x of open.filter((o) => o.debt.rate >= expensiveRate)) debtStep(x, 'debito-caro')

  if (em.target > 0)
    add(
      {
        id: 'fondo',
        kind: 'fondo',
        title: `Completa il fondo emergenza (${em.targetMonths} mesi di spese)`,
        why: `L’obiettivo è ${r(em.target)}: è la rete che ti permette di non indebitarti quando succede qualcosa.`,
        to: '/obiettivi',
      },
      Math.max(0, em.target - Math.max(fund, monthCost)),
    )

  for (const x of open.filter((o) => o.debt.rate >= worthPrepayingRate && o.debt.rate < expensiveRate)) debtStep(x, 'debito')

  const goals = pots(d)
    .filter((p) => !p.isEmergency && (p.target ?? 0) > 0)
    .map((p) => ({ pot: p, g: goalStatus(d, p) }))
    .filter((x) => x.g.remaining > 0)
  if (goals.length) {
    const remaining = goals.reduce((s, x) => s + x.g.remaining, 0)
    const required = goals.reduce((s, x) => s + x.g.required, 0)
    add(
      {
        id: 'obiettivi',
        kind: 'obiettivi',
        title: goals.length === 1 ? `Riempi «${goals[0].pot.name}»` : 'Riempi i salvadanai',
        why: `Mancano ${r(remaining)}${required > Math.max(0, room) ? `: per le scadenze che hai dato servirebbero ${r(required)} al mese, più di quello che avanza` : ''}.`,
        to: '/obiettivi',
      },
      remaining,
    )
  }

  if (room > 0)
    steps.push({
      id: 'ritmo',
      kind: 'ritmo',
      title: 'Tieni questo ritmo',
      why: `Le basi sono a posto e ogni mese ti avanzano ${r(room)}: spostali appena arriva lo stipendio, così non si sciolgono nelle spese.`,
      gap: 0,
      monthly: room,
      months: null,
      until: null,
      done: false,
      to: '/obiettivi',
    })

  return { steps, next: steps.find((s) => !s.done) ?? null, room: startRoom, income }
}

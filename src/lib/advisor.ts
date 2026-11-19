import { monthOf, shiftMonth, today } from './dates'
import { emergency, goalStatus, pots, typical, type Data } from './finance'
import { eur } from './money'

// La prossima mossa, senza AI: che cosa conviene fare adesso con i soldi che avanzano. Sempre gli stessi conti per
// tutti; quando l'AI c'è riceve questo risultato invece di doverlo immaginare.
// Tutto parte da quanto entra e quanto esce ogni mese, mai da un saldo.

const r = (c: number) => eur(c, { round: true })

// ---------- la strada da seguire ----------

export interface PlanStep {
  id: string
  kind: 'entrate' | 'perdita' | 'cuscinetto' | 'fondo' | 'obiettivi' | 'ritmo'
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
 * L'ordine è quello classico: smettere di perdere soldi, un mese di spese da parte, fondo emergenza pieno, obiettivi.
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
  const room = typ.surplus
  const startRoom = room
  let elapsed: number | null = 0
  const steps: PlanStep[] = []

  /** aggiunge un passo, che si fa con quello che avanza ogni mese */
  function add(step: Pick<PlanStep, 'id' | 'kind' | 'title' | 'why' | 'to'>, gap: number) {
    const left = gap
    const done = left <= 0
    const need: number | null = done ? 0 : room > 0 ? Math.ceil(left / room) : null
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

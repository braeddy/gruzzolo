import { useState } from 'react'
import { useParams } from 'react-router'
import { CalendarCheck, Sparkles } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { RichText } from '../components/RichText'
import { Button, ButtonLink, Card, ErrorMessage, SectionTitle } from '../components/ui'
import { monthLabel, monthOf, shiftMonth, today } from '../lib/dates'
import { monthSaved, monthTotals, type Data } from '../lib/finance'
import { eur, pct } from '../lib/money'
import { nowIso, setSetting } from '../lib/db'
import { reviewMonth } from '../lib/assistant'
import { useData } from '../lib/useData'

const r = (c: number) => eur(c, { round: true })

/** il mese appena finito: quello che si guarda nei primi giorni del mese nuovo */
export function lastClosedMonth() {
  return shiftMonth(monthOf(today()), -1)
}

export interface MonthReview {
  month: string
  income: number
  expense: number
  saved: number
  rate: number
  /** differenza di spesa rispetto al mese prima */
  diff: number
  prevExpense: number
  /** categorie cresciute e calate di più (solo scostamenti veri) */
  up: { name: string; emoji: string; now: number; before: number }[]
  down: { name: string; emoji: string; now: number; before: number }[]
  budget: number
  empty: boolean
}

/** Tutti i numeri della chiusura: calcolati qui, così la pagina e il riquadro dicono le stesse cose. */
export function monthReview(d: Data, month: string): MonthReview {
  const now = monthTotals(d, month)
  const prev = monthTotals(d, shiftMonth(month, -1))
  const saved = now.income - now.expense
  const cats = d.categories
  const rows = cats
    .filter((c) => c.group !== 'entrata')
    .map((c) => ({ name: c.name, emoji: c.emoji, now: now.byCategory.get(c.id) ?? 0, before: prev.byCategory.get(c.id) ?? 0 }))
    .filter((x) => x.now > 0 || x.before > 0)
  // conta solo chi cambia di almeno 20 € e del 15%: il resto è rumore
  const moved = (x: { now: number; before: number }) => Math.abs(x.now - x.before) >= 2000 && (x.before === 0 || Math.abs(x.now - x.before) / x.before >= 0.15)
  return {
    month,
    income: now.income,
    expense: now.expense,
    saved,
    rate: now.income > 0 ? saved / now.income : 0,
    diff: now.expense - prev.expense,
    prevExpense: prev.expense,
    up: rows.filter((x) => x.now > x.before && moved(x)).sort((a, b) => b.now - b.before - (a.now - a.before)).slice(0, 3),
    down: rows.filter((x) => x.now < x.before && moved(x)).sort((a, b) => a.now - a.before - (b.now - b.before)).slice(0, 3),
    budget: monthSaved(d, month).saved,
    empty: now.count === 0,
  }
}

export function MonthReviewPage() {
  const { month: param } = useParams()
  const data = useData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!data) return <Splash />
  const month = /^\d{4}-\d{2}$/.test(param ?? '') ? param! : lastClosedMonth()
  const m = monthReview(data, month)
  const ai = data.settings.ai
  const saved = data.settings.monthReview
  const comment = saved?.month === month ? saved.text : ''

  async function askAi() {
    if (!ai) return
    setBusy(true)
    setError('')
    try {
      await setSetting('monthReview', { month, text: await reviewMonth(ai, month), createdAt: nowIso() })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (m.empty)
    return (
      <Screen title={`Com’è andato ${monthLabel(month)}`} back="/">
        <Card>
          <p className="text-base">Di {monthLabel(month)} non ho movimenti registrati, quindi non posso raccontarti com’è andato.</p>
        </Card>
      </Screen>
    )

  return (
    <Screen title={`Com’è andato ${monthLabel(month)}`} back="/">
      <div className="space-y-4">
        <Card>
          <p className="text-base text-muted">{m.saved >= 0 ? 'Hai messo da parte' : 'Hai speso più di quanto è entrato'}</p>
          <p className={`text-[2.5rem] leading-tight font-bold tabular-nums ${m.saved >= 0 ? '' : 'text-bad-ink'}`}>{r(Math.abs(m.saved))}</p>
          {m.income > 0 && (
            <p className="text-base">
              {m.saved >= 0 ? (
                <>
                  il <strong>{pct(m.rate)}</strong> di quello che è entrato
                  {m.rate >= 0.2 ? ' — sopra il 20% consigliato' : m.rate > 0 ? ' — il riferimento è il 20%' : ''}
                </>
              ) : (
                'hai usato i risparmi per arrivare a fine mese'
              )}
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
            <div>
              <p className="text-sm font-semibold text-muted">Entrate</p>
              <p className="text-lg font-bold tabular-nums">{r(m.income)}</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-muted">Uscite</p>
              <p className="text-lg font-bold tabular-nums">{r(m.expense)}</p>
            </div>
          </div>
          {m.prevExpense > 0 && (
            <p className="mt-3 text-base">
              {m.diff === 0
                ? 'Hai speso esattamente come il mese prima.'
                : m.diff > 0
                  ? `Hai speso ${r(m.diff)} in più del mese prima (${r(m.prevExpense)}).`
                  : `Hai speso ${r(-m.diff)} in meno del mese prima (${r(m.prevExpense)}). 👏`}
            </p>
          )}
        </Card>

        {(m.up.length > 0 || m.down.length > 0) && (
          <Card>
            <p className="text-base font-semibold">Cosa è cambiato</p>
            <ul className="mt-2 divide-y divide-line">
              {[...m.up, ...m.down].map((x) => {
                const delta = x.now - x.before
                return (
                  <li key={x.name} className="flex items-center gap-3 py-2.5">
                    <span className="text-2xl" aria-hidden="true">
                      {x.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold">{x.name}</span>
                      <span className="block text-sm text-muted">
                        {r(x.now)} · prima {r(x.before)}
                      </span>
                    </span>
                    <span className={`shrink-0 text-base font-bold tabular-nums ${delta > 0 ? 'text-bad-ink' : 'text-good-ink'}`}>
                      {delta > 0 ? '+' : '−'}
                      {r(Math.abs(delta))}
                    </span>
                  </li>
                )
              })}
            </ul>
          </Card>
        )}

        <SectionTitle>Il parere del consulente</SectionTitle>
        <Card>
          {comment ? (
            <div className="text-base">
              <RichText text={comment} />
            </div>
          ) : (
            <p className="text-base text-muted">
              {ai
                ? 'L’AI guarda questi numeri e ti dice in poche righe cosa è andato bene e cosa provare a cambiare nel mese nuovo.'
                : 'Con l’AI collegata (gratis) qui trovi un commento scritto sui numeri di questo mese.'}
            </p>
          )}
          {ai ? (
            <Button variant={comment ? 'secondary' : 'primary'} onClick={askAi} busy={busy} className="mt-3 w-full">
              {!busy && <Sparkles className="size-5" aria-hidden="true" />}
              {comment ? 'Rifai il commento' : 'Chiedi il commento'}
            </Button>
          ) : (
            <ButtonLink to="/impostazioni/ai" className="mt-3 w-full">
              Collega l’AI
            </ButtonLink>
          )}
          {error && (
            <div className="mt-3">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
        </Card>

        <ButtonLink to="/movimenti" variant="secondary" className="w-full">
          <CalendarCheck className="size-5" aria-hidden="true" />
          Vedi i movimenti
        </ButtonLink>
      </div>
    </Screen>
  )
}

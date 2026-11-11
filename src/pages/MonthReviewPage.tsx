import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarCheck, Sparkles } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { RichText } from '../components/RichText'
import { CategoryBars, CompareBars, PaceLine, SplitBar } from '../components/charts'
import { GoalEditor, NoteEditor, PdfButton, useFriendLines } from '../components/ReportParts'
import { Button, ButtonLink, Card, ErrorMessage, SectionTitle, Widget } from '../components/ui'
import { monthLabel, monthOf, shiftMonth, shortDate, today } from '../lib/dates'
import { nowIso, setSetting } from '../lib/db'
import { reviewMonth } from '../lib/assistant'
import { budgetLine, checkLine, compareItems, fixedLine, lastClosedMonth, monthReport, otherLines, r0, rateLine } from '../lib/report'
import { useData } from '../lib/useData'

export function MonthReviewPage() {
  const { month: param } = useParams()
  const data = useData()
  const friends = useFriendLines()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!data) return <Splash />
  const month = /^\d{4}-\d{2}$/.test(param ?? '') ? param! : lastClosedMonth()
  const rep = monthReport(data, month)
  const ai = data.settings.ai
  const saved = data.settings.monthReview
  const comment = saved?.month === month ? saved.text : ''
  const plan = data.settings.monthPlans?.[month]
  const nextLabel = monthLabel(shiftMonth(month, 1)).split(' ')[0]
  const budget = budgetLine(rep)
  const fixed = fixedLine(rep)
  const rate = rateLine(rep)
  const others = otherLines(rep, friends)
  const year = month.slice(0, 4)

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

  if (rep.empty)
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
          <p className="text-base text-muted">{rep.saved >= 0 ? (rep.current ? 'Finora hai risparmiato' : 'Hai risparmiato') : 'Hai speso più di quanto è entrato'}</p>
          <p className={`text-[2.5rem] leading-tight font-bold tabular-nums ${rep.saved >= 0 ? '' : 'text-bad-ink'}`}>{r0(Math.abs(rep.saved))}</p>
          {rate && <p className="text-base">{rate}</p>}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
            <div>
              <p className="text-sm font-semibold text-muted">Entrate</p>
              <p className="text-lg font-bold tabular-nums">{r0(rep.income)}</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-muted">Uscite</p>
              <p className="text-lg font-bold tabular-nums">{r0(rep.expense)}</p>
            </div>
          </div>
          {budget && <p className="mt-3 text-base">{budget}</p>}
          {rep.prevExpense > 0 && (
            <p className="mt-1 text-base text-muted">
              {rep.expense === rep.prevExpense
                ? 'Hai speso esattamente come il mese prima.'
                : rep.expense > rep.prevExpense
                  ? `Hai speso ${r0(rep.expense - rep.prevExpense)} in più del mese prima.`
                  : `Hai speso ${r0(rep.prevExpense - rep.expense)} in meno del mese prima.`}
            </p>
          )}
        </Card>

        {rep.check && (
          <div className={`rounded-2xl p-4 text-base ${rep.check.done ? 'bg-good-soft' : 'bg-warn-soft'}`}>
            <p className="font-semibold">{rep.check.done ? '🎯 Obiettivo raggiunto' : 'Obiettivo mancato'}</p>
            <p>{checkLine(rep.check).replace(/^Obiettivo (raggiunto|mancato): /, '')}</p>
          </div>
        )}

        <PdfButton make={(m) => m.monthPdf(data, rep, plan, comment || null, friends)} />

        <Widget title="Dove sono andati i soldi">
          {fixed && <p className="mb-3 text-base text-muted">{fixed}</p>}
          <CategoryBars items={rep.categories.slice(0, 8).map((c) => ({ key: c.id, label: c.name, emoji: c.emoji, value: c.amount }))} total={rep.expense} />
        </Widget>

        {rep.usualMonths > 0 && (
          <Widget title="Rispetto al solito">
            <p className="mb-3 text-sm text-muted">La lineetta nera è quanto spendi di solito. In colore solo le voci davvero cambiate.</p>
            <CompareBars items={compareItems(rep)} />
          </Widget>
        )}

        <Widget title="Come hai speso nel mese">
          <PaceLine daily={rep.daily} days={rep.days} budget={rep.dailyBudget} />
        </Widget>

        {rep.income > 0 && (
          <Widget title="Necessità, desideri, risparmio">
            <SplitBar {...rep.split} />
          </Widget>
        )}

        {rep.top.length > 0 && (
          <Widget title="Le spese più grandi" flush>
            <ul className="divide-y divide-line">
              {rep.top.map((x) => (
                <li key={x.id}>
                  <Link to={`/movimento/${x.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                    <span className="text-2xl" aria-hidden="true">
                      {x.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold">{x.note}</span>
                      <span className="block text-sm text-muted">
                        {shortDate(x.date)}
                        {x.rare ? ' · spesa straordinaria' : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-base font-bold tabular-nums">{r0(x.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Widget>
        )}

        {others.length > 0 && (
          <Widget title="Salvadanai, debiti e amici" flush>
            <ul className="divide-y divide-line">
              {others.map((o) => (
                <li key={o.left} className="flex items-start gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold">{o.left}</span>
                    {o.sub && <span className="block text-sm text-muted">{o.sub}</span>}
                  </span>
                  <span className="shrink-0 text-right text-base font-bold tabular-nums">{o.right}</span>
                </li>
              ))}
            </ul>
          </Widget>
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

        <SectionTitle>Obiettivo per {nextLabel}</SectionTitle>
        <GoalEditor data={data} month={month} suggestion={rep.suggestion} nextLabel={nextLabel} />

        <div className="rounded-2xl bg-card p-4">
          <NoteEditor data={data} month={month} />
        </div>

        {(month.endsWith('-12') || (monthOf(today()).endsWith('-01') && year < today().slice(0, 4))) && (
          <ButtonLink to={`/anno/${year}`} variant="secondary" className="w-full">
            Il tuo {year} in Gruzzolo
          </ButtonLink>
        )}
        <ButtonLink to={`/movimenti?mese=${month}`} variant="secondary" className="w-full">
          <CalendarCheck className="size-5" aria-hidden="true" />
          Vedi i movimenti
        </ButtonLink>
      </div>
    </Screen>
  )
}

import { Link, useParams } from 'react-router'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { CategoryBars, MonthBars, SplitBar } from '../components/charts'
import { PdfButton } from '../components/ReportParts'
import { ButtonLink, Card, Widget } from '../components/ui'
import { monthLabel, monthShort, shortDate } from '../lib/dates'
import { fixedLine, otherLines, r0, rateLine, reviewYear, yearReport } from '../lib/report'
import { useData } from '../lib/useData'

/** il tuo anno in AuraGruzzolo: gli stessi conti del mese, sull'anno intero, e il PDF da tenere */
export function YearReviewPage() {
  const { year: param } = useParams()
  const data = useData()
  if (!data) return <Splash />
  const year = /^\d{4}$/.test(param ?? '') ? param! : reviewYear()
  const rep = yearReport(data, year)
  const rate = rateLine(rep)
  const fixed = fixedLine(rep)
  const others = otherLines({ ...rep, newFixed: [] }, [])

  if (rep.empty)
    return (
      <Screen title={`Il tuo ${year}`} back="/">
        <Card>
          <p className="text-base">Del {year} non ho movimenti registrati.</p>
        </Card>
      </Screen>
    )

  return (
    <Screen title={`Il tuo ${year}`} back="/">
      <div className="space-y-4">
        <Card>
          <p className="text-base text-muted">{rep.saved >= 0 ? 'Hai risparmiato' : 'Hai speso più di quanto è entrato'}</p>
          <p className={`text-[2.5rem] leading-tight font-bold tabular-nums ${rep.saved >= 0 ? '' : 'text-bad-ink'}`}>{r0(Math.abs(rep.saved))}</p>
          {rate && <p className="text-base">{rate}</p>}
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3">
            <div>
              <p className="text-sm font-semibold text-muted">Entrate</p>
              <p className="text-lg font-bold tabular-nums">{r0(rep.income)}</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-muted">Uscite</p>
              <p className="text-lg font-bold tabular-nums">{r0(rep.expense)}</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-muted">Da parte</p>
              <p className="text-lg font-bold tabular-nums">{r0(Math.max(0, rep.setAside))}</p>
            </div>
          </div>
          {(rep.best || rep.goals.total > 0) && (
            <ul className="mt-3 space-y-1 text-base">
              {rep.best && (
                <li>
                  Il mese migliore: <strong>{monthLabel(rep.best.month)}</strong>
                  {rep.best.saved > 0 ? `, risparmiati ${r0(rep.best.saved)}` : ''}.
                </li>
              )}
              {rep.worst && (
                <li>
                  Il più difficile: <strong>{monthLabel(rep.worst.month)}</strong>
                  {rep.worst.saved < 0 ? `, ${r0(-rep.worst.saved)} più del guadagnato` : ''}.
                </li>
              )}
              {rep.goals.total > 0 && (
                <li>
                  Obiettivi del mese raggiunti: <strong>{rep.goals.done} su {rep.goals.total}</strong>.
                </li>
              )}
            </ul>
          )}
        </Card>

        <PdfButton make={(m) => m.yearPdf(rep, null)} />

        <Widget title="Mese per mese">
          {/* dal primo mese con qualcosa di segnato: i mesi prima di cominciare a usare l'app non sono mesi a zero */}
          <MonthBars
            months={rep.months.slice(Math.max(0, rep.months.findIndex((m) => m.income > 0 || m.expense > 0))).map((m) => ({ label: monthShort(m.month), income: m.income, expense: m.expense }))}
          />
          <ul className="mt-3 divide-y divide-line">
            {rep.months
              .filter((m) => m.income > 0 || m.expense > 0)
              .map((m) => (
                <li key={m.month}>
                  <Link to={`/mese/${m.month}`} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-base">
                    <span className="capitalize">{monthLabel(m.month).split(' ')[0]}</span>
                    <span className={`tabular-nums ${m.saved < 0 ? 'text-bad-ink' : 'text-muted'}`}>
                      {m.saved >= 0 ? `+${r0(m.saved)}` : `−${r0(-m.saved)}`}
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </Widget>

        <Widget title="Dove sono andati i soldi">
          {fixed && <p className="mb-3 text-base text-muted">{fixed}</p>}
          <CategoryBars items={rep.categories.slice(0, 10).map((c) => ({ key: c.id, label: c.name, emoji: c.emoji, value: c.amount }))} total={rep.expense} />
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
                      <span className="block text-sm text-muted">{shortDate(x.date)}</span>
                    </span>
                    <span className="shrink-0 text-base font-bold tabular-nums">{r0(x.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Widget>
        )}

        {rep.yearlyFixed.length > 0 && (
          <Widget title="Spese fisse: quanto costano in un anno" flush>
            <ul className="divide-y divide-line">
              {rep.yearlyFixed.slice(0, 12).map((x) => (
                <li key={x.name} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-base">
                  <span className="min-w-0 truncate">{x.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{r0(x.yearly)}</span>
                </li>
              ))}
            </ul>
          </Widget>
        )}

        {others.length > 0 && (
          <Widget title="Salvadanai e amici" flush>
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

        <ButtonLink to={`/mese/${rep.months.at(-1)?.month ?? `${year}-12`}`} variant="secondary" className="w-full">
          L’ultimo mese
        </ButtonLink>
      </div>
    </Screen>
  )
}

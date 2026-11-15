import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Share2 } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Avatar, shareText } from '../../components/groupParts'
import { CategoryBars } from '../../components/charts'
import { PdfButton } from '../../components/ReportParts'
import { Button, Card, Widget } from '../../components/ui'
import { shortDate } from '../../lib/dates'
import { useGroup } from '../../lib/groups'
import { eur } from '../../lib/money'
import { groupPeriod, groupReport, groupReportText, r0 } from '../../lib/report'

/** il resoconto di un gruppo, per esempio a fine vacanza: da mandare nella chat del gruppo o da salvare in PDF */
export function GroupReportPage() {
  const { id = '' } = useParams()
  const view = useGroup(id)
  const [note, setNote] = useState('')
  if (view === undefined) return <Splash />
  if (view === null) return <Navigate to="/gruppi" replace />
  const rep = groupReport(view.state, view.group.memberId)

  async function share() {
    const how = await shareText(groupReportText(rep))
    setNote(how === 'copiato' ? 'Resoconto copiato: incollalo nella chat del gruppo.' : how === 'errore' ? 'Non riesco a preparare il messaggio.' : '')
  }

  return (
    <Screen title={`Resoconto ${rep.emoji} ${rep.name}`} back={`/gruppi/${id}`}>
      {rep.count === 0 ? (
        <Card>
          <p className="text-base">Nel gruppo non ci sono ancora spese.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <p className="text-base text-muted">Spesi in tutto{rep.from ? `, ${groupPeriod(rep)}` : ''}</p>
            <p className="text-[2.5rem] leading-tight font-bold tabular-nums">{r0(rep.total)}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
              <div>
                <p className="text-sm font-semibold text-muted">A testa</p>
                <p className="text-lg font-bold tabular-nums">{r0(rep.perPerson)}</p>
              </div>
              {rep.days > 1 && (
                <div>
                  <p className="text-sm font-semibold text-muted">Al giorno</p>
                  <p className="text-lg font-bold tabular-nums">{r0(rep.perDay)}</p>
                </div>
              )}
            </div>
          </Card>

          <div className="grid gap-2 sm:grid-cols-2">
            <Button onClick={share} className="w-full">
              <Share2 className="size-5" aria-hidden="true" />
              Manda nel gruppo
            </Button>
            <PdfButton make={(m) => m.groupPdf(rep)} />
          </div>
          {note && <p className="px-1 text-sm text-muted">{note}</p>}

          <Widget title={rep.transfers.length ? 'Per sistemare i conti' : 'Tutti in pari'} flush>
            {rep.transfers.length > 0 ? (
              <ul className="divide-y divide-line">
                {rep.transfers.map((t) => (
                  <li key={`${t.from}-${t.to}`} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-base">
                    <span className="min-w-0">
                      <strong className="font-semibold">{t.from}</strong> dà a <strong className="font-semibold">{t.to}</strong>
                    </span>
                    <span className="shrink-0 font-bold tabular-nums">{eur(t.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3 text-base text-muted">Nessuno deve niente a nessuno.</p>
            )}
          </Widget>

          <Widget title="Chi ha pagato" flush>
            <ul className="divide-y divide-line">
              {rep.people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={p.name} tone={view.state.tone(p.id)} photo={view.state.photo(p.id)} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium">{p.name}</span>
                    <span className="block text-sm text-muted tabular-nums">la sua parte {r0(p.share)}</span>
                  </span>
                  <span className="shrink-0 text-base font-semibold tabular-nums">{r0(p.paid)}</span>
                </li>
              ))}
            </ul>
          </Widget>

          {rep.categories.length > 0 && (
            <Widget title="In cosa">
              <CategoryBars items={rep.categories.map((c) => ({ key: c.key, label: c.label, emoji: c.emoji, value: c.amount }))} total={rep.total} />
            </Widget>
          )}

          <Widget title="Le spese più grandi" flush>
            <ul className="divide-y divide-line">
              {rep.top.map((x) => (
                <li key={x.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold">{x.title}</span>
                    <span className="block text-sm text-muted">
                      pagata da {x.paidBy} · {shortDate(x.date)}
                    </span>
                  </span>
                  <span className="shrink-0 text-base font-bold tabular-nums">{r0(x.amount)}</span>
                </li>
              ))}
            </ul>
          </Widget>
        </div>
      )}
    </Screen>
  )
}

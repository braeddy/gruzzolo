import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { AllocationBar, otherColor, series } from '../components/charts'
import { ButtonLink, Card, Empty, Notice, SectionTitle, Stat } from '../components/ui'
import type { HoldingKind } from '../lib/db'
import { daysBetween, today } from '../lib/dates'
import { portfolio } from '../lib/finance'
import { holdingKinds } from '../lib/labels'
import { eur, pct } from '../lib/money'
import { useData } from '../lib/useData'

/** colore fisso per tipo di investimento: il colore segue il tipo, non la posizione */
export function kindColor(kind: HoldingKind) {
  const i = (Object.keys(holdingKinds) as HoldingKind[]).indexOf(kind)
  return i < series.length ? series[i] : otherColor
}

export function InvestmentsPage() {
  const data = useData()
  if (!data) return <Splash />
  const p = portfolio(data)
  const stale = p.list.filter((x) => daysBetween(x.holding.valueUpdatedAt, today()) > 30)

  const byKind = new Map<HoldingKind, number>()
  for (const x of p.list) byKind.set(x.holding.kind, (byKind.get(x.holding.kind) ?? 0) + x.holding.currentValue)
  const slices = (Object.keys(holdingKinds) as HoldingKind[])
    .filter((k) => (byKind.get(k) ?? 0) > 0)
    .map((k) => ({ key: k, label: holdingKinds[k].label.replace(/ \(.*\)/, ''), value: byKind.get(k)!, color: kindColor(k) }))

  return (
    <Screen
      title="Investimenti"
      leftTitle
      right={
        <HeaderLink to="/investimenti/nuovo" label="Aggiungi investimento">
          <Plus className="size-7" strokeWidth={1.8} />
        </HeaderLink>
      }
    >
      {p.list.length === 0 ? (
        <>
          <Empty emoji="🌱" title="Nessun investimento">
            ETF, azioni, BTP, crypto, conti deposito, fondo pensione… aggiungili qui e aggiorna il valore quando vuoi.
          </Empty>
          <ButtonLink to="/investimenti/nuovo" className="w-full">
            Aggiungi il primo
          </ButtonLink>
          <Notice className="mt-4">
            Non sai da dove partire? Chiedi in chat: «Ho 3.000 € da parte, come dovrei iniziare a investire?»
          </Notice>
        </>
      ) : (
        <>
          <Card className="p-4">
            <p className="text-sm font-semibold text-muted">Valore totale</p>
            <p className="text-[40px] leading-tight font-bold tracking-tight">{eur(p.value, { round: true })}</p>
            <p className={`text-sm font-semibold ${p.gain >= 0 ? 'text-good-ink' : 'text-bad-ink'}`}>
              {p.gain >= 0 ? '▲' : '▼'} {eur(p.gain, { round: true, sign: true })} ({pct(p.gainPct, 1)}) su {eur(p.invested, { round: true })} versati
            </p>
            <div className="mt-4">
              <AllocationBar slices={slices} />
            </div>
          </Card>

          {stale.length > 0 && (
            <Notice tone="warn" className="mt-3">
              {stale.length === 1 ? `Il valore di ${stale[0].holding.name} non è aggiornato` : `${stale.length} valori non sono aggiornati`} da più di un mese. Tocca
              l’investimento e premi «Aggiorna valore».
            </Notice>
          )}

          <SectionTitle>I tuoi investimenti</SectionTitle>
          <div className="-mx-4">
            {p.list
              .sort((a, b) => b.holding.currentValue - a.holding.currentValue)
              .map((x) => (
                <Link key={x.holding.id} to={`/investimenti/${x.holding.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-black/[.04]">
                  <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-fill text-xl" aria-hidden="true">
                    {holdingKinds[x.holding.kind].emoji}
                    <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full ring-2 ring-white" style={{ background: kindColor(x.holding.kind) }} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{x.holding.name}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {holdingKinds[x.holding.kind].label}
                      {x.holding.ticker ? ` · ${x.holding.ticker}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[15px] font-semibold tabular-nums">{eur(x.holding.currentValue, { round: true })}</span>
                    <span className={`block text-[13px] tabular-nums ${x.gain >= 0 ? 'text-good-ink' : 'text-bad-ink'}`}>
                      {x.gain >= 0 ? '▲' : '▼'} {pct(x.gainPct, 1)}
                    </span>
                  </span>
                </Link>
              ))}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Stat label="Versati" value={eur(p.invested, { round: true })} />
            <Stat label="Guadagno" value={eur(p.gain, { round: true, sign: true })} detail="prima delle tasse" />
          </div>
          <p className="mt-4 text-[13px] text-muted">
            I valori li aggiorni tu: Gruzzolo non è collegato a banche o broker. Sulle plusvalenze in Italia si paga di norma il 26% (12,5% sui titoli di Stato).
          </p>
        </>
      )}
    </Screen>
  )
}

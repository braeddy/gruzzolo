import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Plus } from 'lucide-react'
import { Gain, gainText, PricesLine, signedPct, sourceText, TrendCard } from '../../components/invest'
import { HeaderLink, Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { SymbolSearch } from '../../components/SymbolSearch'
import { SwipeRow } from '../../components/SwipeRow'
import { ButtonLink, Disclosure, Empty, IconTile, Segmented, TextLink, Widget } from '../../components/ui'
import type { InvestTargets } from '../../lib/db'
import { holdingKinds } from '../../lib/labels'
import { stockPath, useFreshPrices, usePortfolio } from '../../lib/markets'
import { eur, pct } from '../../lib/money'
import { removeHolding } from '../../lib/ops'
import { composition, portfolio, type Portfolio, type Position } from '../../lib/portfolio'
import { useData } from '../../lib/useData'

/**
 * Gli investimenti, separati dal mese (scelta del proprietario): qui non si leggono budget e spese, e nessun numero di
 * questa pagina arriva nel mese o all'AI.
 */
export function InvestPage() {
  useFreshPrices()
  const navigate = useNavigate()
  const data = usePortfolio()
  const settings = useData()?.settings
  if (!data || !settings) return <Splash />
  const p = portfolio(data)
  const empty = p.open.length + p.closed.length === 0
  return (
    <Screen
      title="Investimenti"
      back="/"
      right={
        <HeaderLink to="/investimenti/nuovo" label="Nuovo investimento">
          <Plus className="size-7" strokeWidth={2} />
        </HeaderLink>
      }
    >
      <div className="mb-5">
        <SymbolSearch browse onPick={(s) => navigate(stockPath(s.symbol))} />
      </div>
      {empty ? (
        <div className="rounded-2xl bg-card">
          <Empty emoji="📈" title="Ancora nessun investimento">
            <p>ETF, azioni, obbligazioni, crypto, conti deposito, oro. Restano fuori dal mese e dal budget.</p>
            <ButtonLink to="/investimenti/nuovo" className="mt-4">
              Aggiungi il primo
            </ButtonLink>
          </Empty>
        </div>
      ) : (
        <>
          <PortfolioHero p={p} />
          <PricesLine />
          <TrendCard data={data} positions={[...p.open, ...p.closed]} />
          {p.open.length > 0 && (
            <Widget title="I tuoi investimenti" flush>
              <div className="divide-y divide-line">
                {p.open.map((x, i) => (
                  <PositionRow key={x.holding.id} p={x} peek={i === 0} />
                ))}
              </div>
            </Widget>
          )}
          {p.value > 0 && <CompositionCard p={p} targets={settings.investTargets} />}
          {p.closed.length > 0 && (
            <div className="mb-6 overflow-hidden rounded-2xl bg-card">
              <Disclosure summary="Venduti" detail={`${p.closed.length}`}>
                <div className="-mx-4 divide-y divide-line">
                  {p.closed.map((x) => (
                    <PositionRow key={x.holding.id} p={x} />
                  ))}
                </div>
              </Disclosure>
            </div>
          )}
        </>
      )}
    </Screen>
  )
}

function PortfolioHero({ p }: { p: Portfolio }) {
  const other = p.realized + p.income - p.costs
  return (
    <section className="hero-surface mb-6 rounded-3xl p-5 pt-6">
      <p className="text-base text-white/85">Valgono</p>
      <p className="mt-1 text-[min(3.75rem,15vw)] leading-[0.95] font-extrabold tracking-[-0.035em] tabular-nums">{eur(p.value, { round: true })}</p>
      <dl className="mt-5 space-y-2 border-t border-white/[.12] pt-3 text-base">
        <HeroLine label="Versati" value={eur(p.cost)} />
        <HeroLine label="Guadagno sulla carta" value={gainText(p.paper, p.cost)} />
        {other !== 0 && <HeroLine label="Già incassato" value={eur(other, { sign: true })} />}
        {p.dayChange !== null && <HeroLine label="Oggi" value={gainText(p.dayChange, p.value - p.dayChange)} />}
      </dl>
    </section>
  )
}

function HeroLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-white/85">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

function PositionRow({ p, peek }: { p: Position; peek?: boolean }) {
  const h = p.holding
  return (
    <SwipeRow label={h.name} peek={peek} onDelete={() => removeHolding(h)}>
      <Link to={`/investimenti/${h.id}`} draggable={false} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-fill/60 active:bg-fill">
        <IconTile icon={holdingKinds[h.kind].emoji} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold">{h.name}</span>
          <span className="block text-sm text-muted">{sourceText(p)}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-base font-semibold tabular-nums">{p.closed ? <Gain cents={p.total} /> : eur(p.value)}</span>
          {!p.closed && p.source !== 'costo' && p.cost > 0 && (
            <span className="block text-sm">
              <GainPct value={p.paper / p.cost} />
            </span>
          )}
        </span>
      </Link>
    </SwipeRow>
  )
}

function GainPct({ value }: { value: number }) {
  return <span className={`tabular-nums ${value > 0 ? 'text-good-ink' : value < 0 ? 'text-bad-ink' : 'text-muted'}`}>{signedPct(value)}</span>
}

/** quanto pesa ogni parte: barre di una tinta sola, la tacca è la percentuale che vorresti */
function CompositionCard({ p, targets }: { p: Portfolio; targets: InvestTargets }) {
  const [by, setBy] = useState<keyof InvestTargets>('tipo')
  const slices = composition(p, by, targets)
  const hasTargets = slices.some((s) => s.target !== null)
  const name = (key: string) =>
    by === 'tipo' ? holdingKinds[key as keyof typeof holdingKinds].label : ([...p.open, ...p.closed].find((x) => x.holding.id === key)?.holding.name ?? '')
  return (
    <Widget title="Composizione" action={<TextLink to="/investimenti/obiettivi">Obiettivi</TextLink>}>
      <Segmented
        label="Dividi per"
        value={by}
        onChange={setBy}
        options={[
          { value: 'tipo', label: 'Per tipo' },
          { value: 'titolo', label: 'Per titolo' },
        ]}
      />
      <ul className="mt-4 space-y-4">
        {slices.map((s) => (
          <li key={s.key}>
            <div className="flex items-baseline justify-between gap-3 text-base">
              <span className="min-w-0 truncate">{name(s.key)}</span>
              <span className="shrink-0 tabular-nums">
                <strong>{pct(s.weight, 1)}</strong> <span className="text-sm text-muted">{eur(s.value, { round: true })}</span>
              </span>
            </div>
            <div className="relative mt-1.5 h-2.5 rounded-full bg-fill" aria-hidden="true">
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, s.weight * 100)}%` }} />
              {s.target !== null && (
                <span className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-ink ring-2 ring-card" style={{ left: `${Math.min(99, Math.max(1, s.target * 100))}%` }} />
              )}
            </div>
            {s.target !== null && s.gap !== null && (
              <p className="mt-1.5 text-sm text-muted tabular-nums">
                Obiettivo {pct(s.target, 1)}: {Math.abs(s.gap) < 100 ? 'ci sei' : `${eur(Math.abs(s.gap), { round: true })} in ${s.gap > 0 ? 'più' : 'meno'}`}
              </p>
            )}
          </li>
        ))}
      </ul>
      {hasTargets && (
        <p className="mt-4 text-sm text-muted">La tacca sulla barra è il tuo obiettivo.</p>
      )}
    </Widget>
  )
}

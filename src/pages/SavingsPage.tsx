import { Link } from 'react-router'
import { LifeBuoy, LineChart as LineIcon, Plus, Wallet } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { LineChart } from '../components/charts'
import { MethodWidget, PotsWidget } from '../components/widgets'
import { Change, Meter, TextLink, Widget } from '../components/ui'
import { activeAccounts, emergency, history, projection, totals, typical } from '../lib/finance'
import { accountKinds, savingMethods } from '../lib/labels'
import { addMonths, fullDate, monthShort, today } from '../lib/dates'
import { eur } from '../lib/money'
import { useData } from '../lib/useData'

const r = (c: number) => eur(c, { round: true })

// Risparmi: obiettivi (salvadanai), fondo emergenza, metodo di risparmio, conti e proiezione futura
export function SavingsPage() {
  const data = useData()
  if (!data) return <Splash />
  const tot = totals(data)
  const em = emergency(data)
  const typ = typical(data)
  const proj = projection(data, 12)
  const past = history(data, 6).filter((m) => m.count > 0)
  const accounts = activeAccounts(data).filter((a) => a.kind !== 'salvadanaio')

  return (
    <Screen
      wide
      title="Risparmi"
      subtitle={`Metodo: ${savingMethods[data.settings.method].label}`}
      right={
        <HeaderLink to="/conti/nuovo?tipo=salvadanaio" label="Nuovo salvadanaio">
          <Plus className="size-6" strokeWidth={2} />
        </HeaderLink>
      }
    >
      <div className="gap-4 md:columns-2">
        <Widget title="Fondo emergenza" icon={LifeBuoy} action={!em.flagged ? <TextLink to="/conti/nuovo?tipo=salvadanaio&emergenza=1">Crealo</TextLink> : undefined}>
          <p className="text-[32px] leading-none font-bold tracking-tight tabular-nums">{r(em.fund)}</p>
          <p className="mt-1.5 text-sm text-muted">
            {typ.expense > 0
              ? `${Number.isFinite(em.months) ? em.months.toFixed(1).replace('.', ',') : 'molti'} mesi di spese coperti su ${em.targetMonths} · obiettivo ${r(em.target)}`
              : 'Registra le spese per sapere quanto ti serve.'}
          </p>
          {em.target > 0 && (
            <div className="mt-3">
              <Meter ratio={em.fund / em.target} label="Fondo emergenza" />
            </div>
          )}
          <p className="mt-3 text-sm">
            {em.ok
              ? '✓ Completo: sei coperto anche da imprevisti seri.'
              : em.target > 0
                ? `Mancano ${r(em.target - em.fund)}. È la prima cosa da costruire, prima di investire.`
                : ''}
          </p>
        </Widget>

        <PotsWidget data={data} />
        <MethodWidget data={data} />

        <Widget title="Conti" icon={Wallet} action={<TextLink to="/conti/nuovo">+ Nuovo</TextLink>}>
          <div className="divide-y divide-line">
            {accounts.map((a) => (
              <Link key={a.id} to={`/conti/${a.id}`} className="flex items-center gap-3 py-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-fill text-lg" aria-hidden="true">
                  {a.emoji || accountKinds[a.kind].emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{a.name}</span>
                  <span className="block text-[13px] text-muted">{accountKinds[a.kind].label}</span>
                </span>
                <span className="font-semibold tabular-nums">{r(tot.balances.get(a.id) ?? 0)}</span>
              </Link>
            ))}
          </div>
          <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm">
            <span className="text-muted">Liquidi + risparmi</span>
            <span className="font-bold tabular-nums">{r(tot.liquid + tot.savings)}</span>
          </div>
        </Widget>

        <Widget title="Il tuo patrimonio tra un anno" icon={LineIcon}>
          <LineChart points={proj.map((p) => ({ label: monthShort(p.month), value: p.value }))} label="Proiezione del patrimonio" height={150} />
          <p className="mt-2 text-sm">
            <strong className="tabular-nums">{r(proj[proj.length - 1].value)}</strong> al {fullDate(addMonths(today(), 12))}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            Se continui così: {eur(typ.surplus, { round: true, sign: true })} al mese
            {typ.source !== 'storico' ? ' (stima su quanto hai dichiarato)' : ` (media degli ultimi ${typ.monthsOfData} mesi)`}. Investimenti a valore costante.
          </p>
          {past.length > 0 && (
            <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              {past.map((m) => {
                const saved = m.income - m.expense
                return (
                  <li key={m.month} className="flex justify-between">
                    <span className="text-muted capitalize">Risparmio di {monthShort(m.month)}</span>
                    <Change value={saved}>{eur(saved, { round: true, sign: true })}</Change>
                  </li>
                )
              })}
            </ul>
          )}
        </Widget>
      </div>
    </Screen>
  )
}

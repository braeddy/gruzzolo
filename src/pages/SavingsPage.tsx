import { Link } from 'react-router'
import { Landmark, LineChart as LineIcon, PiggyBank, Wallet } from 'lucide-react'
import { LineChart } from '../components/charts'
import { MethodWidget, PotRows } from '../components/widgets'
import { BalanceText } from '../components/groupParts'
import { Term } from '../components/Term'
import { Change, Meter, TextLink, Widget } from '../components/ui'
import { debtTotals, emergency, friendsBalance, history, ownAccounts, projection, totals, typical, type Data } from '../lib/finance'
import { accountKinds, debtKinds } from '../lib/labels'
import { addMonths, fullDate, monthShort, today } from '../lib/dates'
import { eur } from '../lib/money'

const r = (c: number) => eur(c, { round: true })

/** Patrimonio → Risparmi: conti, salvadanai (con il fondo emergenza), metodo e proiezione */
export function SavingsView({ data }: { data: Data }) {
  const tot = totals(data)
  const em = emergency(data)
  const typ = typical(data)
  const proj = projection(data, 12)
  const past = history(data, 6).filter((m) => m.count > 0)
  const accounts = ownAccounts(data).filter((a) => a.kind !== 'salvadanaio')
  const friends = friendsBalance(data)
  const debts = debtTotals(data)
  const showMethod = data.settings.method !== 'nessuno' || data.budgets.length > 0

  return (
    <div className="gap-4 md:columns-2">
      <Widget title="Conti" icon={Wallet} action={<TextLink to="/conti/nuovo">+ Nuovo</TextLink>}>
        <div className="divide-y divide-line">
          {accounts.map((a) => (
            <Link key={a.id} to={`/conti/${a.id}`} className="flex items-center gap-3 py-2.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
                {a.emoji || accountKinds[a.kind].emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold">{a.name}</span>
                <span className="block text-sm text-muted">{accountKinds[a.kind].label}</span>
              </span>
              <span className="text-base font-semibold tabular-nums">{r(tot.balances.get(a.id) ?? 0)}</span>
            </Link>
          ))}
          {friends.net !== 0 && (
            <Link to="/gruppi" className="flex items-center gap-3 py-2.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
                👥
              </span>
              <span className="min-w-0 flex-1 text-base font-semibold">Con gli amici</span>
              <BalanceText balance={friends.net} />
            </Link>
          )}
        </div>
      </Widget>

      <Widget title="Debiti e rate" icon={Landmark} action={<TextLink to="/debiti">{debts.count ? 'Vedi tutti' : '+ Aggiungi'}</TextLink>}>
        {debts.count === 0 ? (
          <p className="text-base text-muted">Nessun debito. Se hai un prestito, un finanziamento o soldi avuti da qualcuno, aggiungili: vengono tolti dal patrimonio.</p>
        ) : (
          <div className="divide-y divide-line">
            {debts.open.map(({ debt, status }) => (
              <Link key={debt.id} to={`/debiti/${debt.id}`} className="flex items-center gap-3 py-2.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fill text-xl" aria-hidden="true">
                  {debtKinds[debt.kind].emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">{debt.name}</span>
                  <span className="block text-sm text-muted">
                    {debt.rate > 0 ? `${debt.rate.toLocaleString('it-IT')}% · ` : ''}
                    {status.monthsLeft ? `ancora ${status.monthsLeft} ${status.monthsLeft === 1 ? 'mese' : 'mesi'}` : 'senza rata fissa'}
                  </span>
                </span>
                <span className="text-base font-semibold tabular-nums text-bad-ink">−{r(status.balance)}</span>
              </Link>
            ))}
          </div>
        )}
      </Widget>

      <Widget title="Salvadanai" icon={PiggyBank} action={<TextLink to="/conti/nuovo?tipo=salvadanaio">+ Nuovo</TextLink>}>
        {typ.expense > 0 && (
          <div className="mb-3 rounded-xl bg-fill p-3">
            <p className="text-base">
              <Term word="emergenza" />:{' '}
              <strong>
                {em.ok ? 'completo' : `${Number.isFinite(em.months) ? em.months.toFixed(1).replace('.', ',') : 'molti'} mesi su ${em.targetMonths}`}
              </strong>
            </p>
            <div className="mt-2">
              <Meter ratio={em.target ? em.fund / em.target : 0} label="Fondo emergenza" />
            </div>
            {!em.ok && <p className="mt-2 text-sm text-muted">Mancano {r(Math.max(0, em.target - em.fund))}. Viene prima di qualsiasi investimento.</p>}
            {!em.flagged && (
              <Link to="/conti/nuovo?tipo=salvadanaio&emergenza=1" className="mt-2 inline-block text-base font-semibold text-brand">
                Crea il salvadanaio del fondo emergenza →
              </Link>
            )}
          </div>
        )}
        <PotRows data={data} />
      </Widget>

      {showMethod && <MethodWidget data={data} />}

      <Widget title="Tra un anno" icon={LineIcon}>
        <LineChart points={proj.map((p) => ({ label: monthShort(p.month), value: p.value }))} label="Proiezione del patrimonio" height={150} />
        <p className="mt-2 text-base">
          <strong className="tabular-nums">{r(proj[proj.length - 1].value)}</strong> al {fullDate(addMonths(today(), 12))}, se continui a mettere da parte{' '}
          {r(Math.max(0, typ.surplus))} al mese.
        </p>
        {past.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-line pt-3 text-base">
            {past.map((m) => {
              const saved = m.income - m.expense
              return (
                <li key={m.month} className="flex justify-between">
                  <span className="text-muted capitalize">Messi via a {monthShort(m.month)}</span>
                  <Change value={saved}>{eur(saved, { round: true, sign: true })}</Change>
                </li>
              )
            })}
          </ul>
        )}
      </Widget>
    </div>
  )
}

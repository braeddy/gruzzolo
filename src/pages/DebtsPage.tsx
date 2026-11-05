import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Plus, TrendingDown } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { Term } from '../components/Term'
import { Button, ButtonLink, Card, Empty, ErrorMessage, Meter, MoneyField, SelectField, TextField, Toggle } from '../components/ui'
import { debtStatus, debtTotals, ownAccounts, type Data } from '../lib/finance'
import type { Debt, DebtKind } from '../lib/db'
import { debtKinds } from '../lib/labels'
import { monthLabel, today } from '../lib/dates'
import { centsToInput, eur, parseAmount } from '../lib/money'
import { payDebt, removeDebt, saveDebt } from '../lib/ops'
import { useData } from '../lib/useData'

const r = (c: number) => eur(c, { round: true })

// I debiti: quanto manca davvero, quanto costano di interessi e quando finiscono.
// Il residuo non è un numero scritto a mano: è il debito iniziale meno le rate registrate.

export function DebtsPage() {
  const data = useData()
  if (!data) return <Splash />
  const t = debtTotals(data)
  return (
    <Screen
      title="Debiti e rate"
      back="/patrimonio"
      right={
        <ButtonLink to="/debiti/nuovo" size="sm">
          <Plus className="size-5" aria-hidden="true" />
          Aggiungi
        </ButtonLink>
      }
    >
      {t.count === 0 ? (
        <Empty emoji="🎉" title="Nessun debito">
          Se hai un prestito, un finanziamento, una carta a rate o soldi avuti da qualcuno, mettili qui: l’app li toglie dal patrimonio e ti dice quanto ti
          costano davvero.
        </Empty>
      ) : (
        <div className="space-y-4">
          <Card>
            <p className="text-base text-muted">Ti manca da restituire</p>
            <p className="text-[2.5rem] leading-tight font-bold tabular-nums">{r(t.balance)}</p>
            <p className="text-base">
              {r(t.monthly)} al mese di rate
              {t.interest > 0 && (
                <>
                  , di cui <strong className="text-bad-ink">{r(t.interest)} di soli interessi</strong>
                </>
              )}
            </p>
            {t.worst && t.worst.debt.rate > 0 && (
              <p className="mt-2 text-sm text-muted">
                Il più caro è «{t.worst.debt.name}» al {t.worst.debt.rate.toLocaleString('it-IT')}%: conviene chiudere prima quello, anche se non è il più grosso.
              </p>
            )}
          </Card>
          {t.list.map(({ debt, status }) => (
            <Link key={debt.id} to={`/debiti/${debt.id}`} className="block rounded-2xl border border-line bg-card p-4 shadow-card hover:bg-fill/40">
              <div className="flex items-start gap-3">
                <span className="text-2xl" aria-hidden="true">
                  {debtKinds[debt.kind].emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold">{debt.name}</p>
                  <p className="text-sm text-muted">
                    {debtKinds[debt.kind].label}
                    {debt.lender ? ` · ${debt.lender}` : ''}
                    {debt.rate > 0 ? ` · ${debt.rate.toLocaleString('it-IT')}%` : ' · senza interessi'}
                  </p>
                </div>
                <p className="shrink-0 text-lg font-bold tabular-nums">{status.done ? '✓' : r(status.balance)}</p>
              </div>
              <div className="mt-3">
                <Meter ratio={status.progress} label={`${debt.name}: restituito`} />
              </div>
              <p className="mt-2 text-sm text-muted">
                {status.done
                  ? 'Restituito tutto.'
                  : status.stuck
                    ? `⚠ La rata di ${r(debt.monthly)} non copre nemmeno gli interessi (${r(status.monthlyInterest)} al mese): così il debito non scende.`
                    : status.monthsLeft
                      ? `Restituito ${r(status.principalPaid)} su ${r(debt.initialBalance)}${status.interestPaid ? ` (più ${r(status.interestPaid)} di interessi)` : ''} · finisce tra ${status.monthsLeft} ${status.monthsLeft === 1 ? 'mese' : 'mesi'}${status.freeAt ? ` (${monthLabel(status.freeAt)})` : ''}`
                      : `Restituito ${r(status.principalPaid)} su ${r(debt.initialBalance)} · nessuna rata fissa`}
              </p>
            </Link>
          ))}
        </div>
      )}
    </Screen>
  )
}

// ---------- aggiungi o modifica ----------

export function DebtEditPage() {
  const { id } = useParams()
  const data = useData()
  const navigate = useNavigate()
  if (!data) return <Splash />
  const debt = id ? data.debts.find((x) => x.id === id) : undefined
  if (id && !debt) return <Screen title="Debito" back="/debiti">Non trovato.</Screen>
  return <DebtForm key={debt?.id ?? 'nuovo'} data={data} debt={debt} onDone={() => navigate('/debiti')} />
}

function DebtForm({ data, debt, onDone }: { data: Data; debt?: Debt; onDone: () => void }) {
  const accounts = ownAccounts(data)
  const status = debt ? debtStatus(data, debt) : null
  const [name, setName] = useState(debt?.name ?? '')
  const [kind, setKind] = useState<DebtKind>(debt?.kind ?? 'prestito')
  const [balance, setBalance] = useState(status ? centsToInput(status.balance) : '')
  const [rate, setRate] = useState(debt ? String(debt.rate).replace('.', ',') : '')
  const [monthly, setMonthly] = useState(debt?.monthly ? centsToInput(debt.monthly) : '')
  const [lender, setLender] = useState(debt?.lender ?? '')
  const [endDate, setEndDate] = useState(debt?.endDate ?? '')
  const [auto, setAuto] = useState(!debt)
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [nextDate, setNextDate] = useState(today())
  const [error, setError] = useState('')

  async function save() {
    const initialBalance = parseAmount(balance) ?? 0
    if (!name.trim()) return setError('Dai un nome al debito (es. «Prestito auto»).')
    if (initialBalance <= 0) return setError('Scrivi quanto ti manca da restituire.')
    await saveDebt(
      {
        id: debt?.id,
        name: name.trim(),
        kind,
        // la cifra cambiata a mano (estratto della banca) diventa il nuovo punto di partenza
        initialBalance: debt && status && Math.abs(initialBalance - status.balance) < 100 ? debt.initialBalance : initialBalance,
        balanceAt: debt && status && Math.abs(initialBalance - status.balance) < 100 ? debt.balanceAt : debt ? today() : undefined,
        rate: Number(rate.replace(',', '.')) || 0,
        monthly: parseAmount(monthly) ?? 0,
        lender: lender.trim() || undefined,
        endDate: endDate || undefined,
      },
      auto && accountId ? { accountId, nextDate } : undefined,
    )
    onDone()
  }

  return (
    <Screen title={debt ? 'Modifica debito' : 'Nuovo debito'} back="/debiti">
      <div className="space-y-4">
        <TextField label="Che debito è" placeholder="Es. Prestito auto" value={name} onChange={(e) => setName(e.target.value)} />
        <SelectField label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as DebtKind)} hint={debtKinds[kind].hint}>
          {Object.entries(debtKinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v.emoji} {v.label}
            </option>
          ))}
        </SelectField>
        <MoneyField
          label="Quanto ti manca da restituire"
          value={balance}
          onChange={(e) => setBalance(e.target.value)}
          hint={debt ? 'Stima dalle rate registrate, interessi compresi. Se la banca ti dà una cifra diversa, scrivi quella: vale la sua.' : 'La cifra che devi ancora, non quella iniziale del prestito.'}
        />
        <TextField
          label="Tasso annuo (TAEG)"
          inputMode="decimal"
          placeholder="Es. 7,5"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          hint="Lo trovi nel contratto. Se sono soldi di un familiare senza interessi, lascia 0."
        />
        <MoneyField label="Rata mensile" value={monthly} onChange={(e) => setMonthly(e.target.value)} hint="Lascia vuoto se lo restituisci quando puoi." />
        <TextField label="A chi (facoltativo)" placeholder="Es. Banca, Findomestic, papà" value={lender} onChange={(e) => setLender(e.target.value)} />
        <TextField label="Ultima rata (facoltativo)" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />

        {accounts.length > 0 && (
          <div className="rounded-xl bg-fill p-3">
            <Toggle checked={auto} onChange={setAuto} label="Registra la rata ogni mese da sola" hint="Diventa un movimento programmato: non devi ricordartene." />
            {auto && (
              <div className="mt-3 grid gap-3">
                <SelectField label="Da quale conto esce" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.emoji} {a.name}
                    </option>
                  ))}
                </SelectField>
                <TextField label="Prossima rata" type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
              </div>
            )}
          </div>
        )}

        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button onClick={save} className="w-full">
          Salva
        </Button>

        {debt && status && (
          <>
            <PayBox data={data} debt={debt} />
            <Card>
              <p className="text-base font-semibold">Quanto ti costa</p>
              <p className="mt-1 text-base">
                Al {debt.rate.toLocaleString('it-IT')}% paghi circa <strong className="tabular-nums">{r(status.monthlyInterest)}</strong> al mese di soli{' '}
                <Term word="interessi">interessi</Term>.
                {status.monthsLeft && status.totalInterest > 0 && (
                  <>
                    {' '}
                    Da qui alla fine saranno circa <strong className="tabular-nums">{r(status.totalInterest)}</strong> in tutto.
                  </>
                )}
              </p>
              {status.monthsLeft !== null && status.monthsLeft > 0 && debt.monthly > 0 && (
                <p className="mt-2 text-sm text-muted">
                  Aggiungendo {r(Math.round(debt.monthly * 0.2))} alla rata (il 20% in più) finiresti prima e pagheresti meno interessi.
                </p>
              )}
            </Card>
            <Button
              variant="danger"
              className="w-full"
              onClick={async () => {
                if (confirm('Togliere questo debito? Le rate già registrate restano tra i movimenti.')) {
                  await removeDebt(debt.id)
                  onDone()
                }
              }}
            >
              <TrendingDown className="size-5" aria-hidden="true" />
              Togli il debito
            </Button>
          </>
        )}
      </div>
    </Screen>
  )
}

/** registrare una rata pagata a mano (quelle programmate si registrano da sole) */
function PayBox({ data, debt }: { data: Data; debt: Debt }) {
  const accounts = ownAccounts(data)
  const [amount, setAmount] = useState(debt.monthly ? centsToInput(debt.monthly) : '')
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [done, setDone] = useState('')
  const status = debtStatus(data, debt)
  if (status.done) return null
  return (
    <Card>
      <p className="text-base font-semibold">Ho pagato una rata</p>
      <p className="mt-1 text-sm text-muted">Diventa un’uscita normale, collegata a questo debito.</p>
      <div className="mt-3 grid gap-3">
        <MoneyField label="Quanto" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <SelectField label="Da quale conto" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.emoji} {a.name}
            </option>
          ))}
        </SelectField>
        <Button
          variant="secondary"
          onClick={async () => {
            const cents = parseAmount(amount) ?? 0
            if (!cents || !accountId) return
            await payDebt(debt.id, cents, accountId)
            setDone(`Registrata la rata di ${r(cents)}.`)
          }}
        >
          Registra la rata
        </Button>
        {done && <p className="text-base text-good-ink">✓ {done}</p>}
      </div>
    </Card>
  )
}

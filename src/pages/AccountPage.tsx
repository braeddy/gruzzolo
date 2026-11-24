import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Pencil } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { ProgressRing } from '../components/ProgressRing'
import { TxRow } from '../components/TxRow'
import { Button, ButtonLink, Card, IconTile, MoneyField, SectionTitle, Stat } from '../components/ui'
import { db } from '../lib/db'
import { fullDate, monthLabel, monthOf, today } from '../lib/dates'
import { balances, goalStatus } from '../lib/finance'
import { accountKinds } from '../lib/labels'
import { centsToInput, eur, parseAmount, pct } from '../lib/money'
import { useData } from '../lib/useData'

export function AccountPage() {
  const { id } = useParams()
  const data = useData()
  const [fixing, setFixing] = useState(false)
  const [real, setReal] = useState('')
  if (!data) return <Splash />
  const a = data.accounts.find((x) => x.id === id)
  if (!a) return <Navigate to="/impostazioni/conti" replace />
  // il conto di un gruppo si guarda dalla pagina del gruppo
  if (a.kind === 'gruppo') return <Navigate to="/gruppi" replace />
  const balance = balances(data).get(a.id) ?? 0
  const txs = data.transactions.filter((t) => t.accountId === a.id || t.toAccountId === a.id)
  const isPot = a.kind === 'salvadanaio'
  const g = isPot ? goalStatus(data, a) : null
  // di un conto si guarda il mese: il saldo calcolato dai movimenti è solo un'informazione in più, e si può correggere
  const month = monthOf(today())
  const inMonth = txs.filter((t) => monthOf(t.date) === month)
  const monthIn = inMonth.filter((t) => t.kind === 'entrata').reduce((s, t) => s + t.amount, 0)
  const monthOut = inMonth.filter((t) => t.kind === 'uscita').reduce((s, t) => s + t.amount, 0)

  async function fixBalance() {
    const cents = parseAmount(real)
    if (cents === null || !a) return
    // il saldo reale vince: si corregge il saldo iniziale, i movimenti restano
    await db.accounts.update(a.id, { initialBalance: a.initialBalance + (cents - balance) })
    setFixing(false)
  }

  return (
    <Screen
      title={a.name}
      back={isPot ? '/obiettivi' : '/impostazioni/conti'}
      right={
        <HeaderLink to={`/conti/${a.id}/modifica`} label="Modifica">
          <Pencil className="size-5" strokeWidth={1.8} />
        </HeaderLink>
      }
    >
      {isPot && g ? (
        <div className="flex flex-col items-center text-center">
          <ProgressRing progress={g.progress} size={132}>
            <span aria-hidden="true">{a.emoji}</span>
          </ProgressRing>
          <p className="mt-3 text-[2.25rem] leading-tight font-bold tracking-tight">{eur(balance)}</p>
          {g.target > 0 && (
            <p className="text-muted">
              di {eur(g.target)} · {pct(g.progress)}
            </p>
          )}
          {a.isEmergency && <p className="mt-1 text-sm font-semibold text-brand-ink">🛟 Fondo emergenza</p>}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <IconTile icon={a.emoji} />
            <p className="text-base text-muted">{accountKinds[a.kind].label}</p>
          </div>
          <Card className="mt-3 p-4">
            <p className="text-base font-semibold capitalize">{monthLabel(month)}</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <Stat label="Entrate" value={eur(monthIn, { round: true })} />
              <Stat label="Uscite" value={eur(monthOut, { round: true })} />
            </div>
          </Card>
        </>
      )}

      {isPot ? (
        <div className="mt-5 grid grid-cols-3 gap-2">
          <ButtonLink size="sm" to={`/nuovo?tipo=trasferimento&verso=${a.id}`}>Metti dentro</ButtonLink>
          {/* una spesa pagata con i soldi del salvadanaio: conta come spesa e il salvadanaio scende */}
          <ButtonLink size="sm" to={`/nuovo?conto=${a.id}`} variant="secondary">
            Spendi
          </ButtonLink>
          <ButtonLink size="sm" to={`/nuovo?tipo=trasferimento&conto=${a.id}`} variant="secondary">
            Togli
          </ButtonLink>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-2">
          <ButtonLink size="sm" to={`/nuovo?conto=${a.id}`}>
            Spesa
          </ButtonLink>
          <ButtonLink size="sm" variant="secondary" to={`/nuovo?tipo=entrata&conto=${a.id}`}>
            Entrata
          </ButtonLink>
          <ButtonLink size="sm" variant="secondary" to={`/nuovo?tipo=trasferimento&conto=${a.id}`}>
            Sposta
          </ButtonLink>
        </div>
      )}

      {g && g.target > 0 && (
        <Card className="mt-5 grid grid-cols-2 gap-4 p-4">
          <Stat label="Mancano" value={eur(g.remaining, { round: true })} />
          <Stat label="Scadenza" value={a.deadline ? fullDate(a.deadline) : '—'} />
          <Stat label="Servono" value={g.required ? `${eur(g.required, { round: true })}/mese` : '—'} detail={a.deadline ? 'per arrivare in tempo' : 'senza scadenza'} />
          <Stat
            label="Al tuo ritmo"
            value={g.remaining === 0 ? '🎉 fatto' : g.eta ? `~${Math.ceil(g.eta)} mesi` : '—'}
            detail={g.pace ? `${eur(g.pace, { round: true })}/mese` : 'nessun versamento'}
          />
        </Card>
      )}
      {g && g.remaining > 0 && (
        <ButtonLink
          to={`/impostazioni/ricorrenti/nuovo?tipo=trasferimento&verso=${a.id}${g.required ? `&importo=${g.required}` : ''}`}
          variant="secondary"
          className="mt-3 w-full"
        >
          Imposta un versamento automatico
        </ButtonLink>
      )}

      {fixing ? (
        <Card className="mt-5 space-y-3 p-4">
          <MoneyField label="Quanto c’è davvero adesso?" value={real} onChange={(e) => setReal(e.target.value)} autoFocus hint="Correggo la cifra senza toccare i movimenti." />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setFixing(false)} className="flex-1">
              Annulla
            </Button>
            <Button onClick={fixBalance} className="flex-1">
              Correggi
            </Button>
          </div>
        </Card>
      ) : (
        <button
          type="button"
          onClick={() => {
            setReal(centsToInput(balance))
            setFixing(true)
          }}
          className="mt-3 flex min-h-11 items-center text-base font-semibold text-brand-ink"
        >
          {isPot ? 'La cifra non torna? Correggila' : `Secondo i movimenti: ${eur(balance)} · Correggi`}
        </button>
      )}

      <SectionTitle>Movimenti</SectionTitle>
      {txs.length ? (
        <div className="rounded-2xl bg-card px-4 py-1">
          {txs.slice(0, 100).map((t) => (
            <TxRow key={t.id} data={data} tx={t} withDay />
          ))}
        </div>
      ) : (
        <p className="px-1 text-base text-muted">Ancora nessun movimento.</p>
      )}
    </Screen>
  )
}

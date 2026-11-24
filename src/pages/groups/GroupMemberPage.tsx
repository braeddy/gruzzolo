import { useState, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { Copy, ExternalLink } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Avatar } from '../../components/groupParts'
import { fullDate } from '../../lib/dates'
import { formatIban, paypalLink, useGroup } from '../../lib/groups'
import { eur } from '../../lib/money'

// La scheda di una persona del gruppo, che sale dal basso toccandone il nome: la sua foto, a che punto siete voi due,
// e come ricevere i soldi (PayPal.me e IBAN, scritti nel suo profilo). Se devi qualcosa a chi guardi il link PayPal ha
// già la cifra. La tua scheda porta al profilo, l'unico posto dove si cambiano foto e dati per ricevere i soldi.

export function GroupMemberPage() {
  const { id = '', mid = '' } = useParams()
  const view = useGroup(id)
  const [copied, setCopied] = useState('')
  if (view === undefined) return <Splash />
  if (view === null) return <Navigate to="/gruppi" replace />
  const { group, state } = view
  const me = group.memberId
  const person = state.allMembers.find((m) => m.id === mid)
  if (!person) return <Navigate to={`/gruppi/${id}`} replace />
  const mine = person.id === me
  const pay = person.pay
  // quello che c'è da sistemare tra voi due, con il numero minimo di passaggi (lo stesso della pagina del gruppo)
  const iOwe = state.transfers.find((t) => t.from === me && t.to === person.id)?.amount ?? 0
  const owesMe = state.transfers.find((t) => t.from === person.id && t.to === me)?.amount ?? 0
  const balance = state.balances.get(person.id) ?? 0

  async function copyIban(iban: string) {
    try {
      await navigator.clipboard.writeText(iban)
      setCopied('IBAN copiato')
    } catch {
      setCopied('Non riesco a copiarlo: tienilo premuto per selezionarlo')
    }
  }

  const row = (label: string, value: ReactNode, action: ReactNode) => (
    <div className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted">{label}</span>
        <span className="block text-base font-semibold break-all select-all">{value}</span>
      </span>
      {action}
    </div>
  )
  const action = 'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-base font-semibold text-brand-ink hover:bg-fill'

  return (
    <Screen title={mine ? 'Tu' : person.name} back={`/gruppi/${id}`}>
      <div className="flex flex-col items-center pb-6 text-center">
        <Avatar name={person.name} me={mine} tone={state.tone(person.id)} photo={state.photo(person.id)} size="xl" />
        <p className="mt-3 text-2xl font-extrabold tracking-tight">{person.name}</p>
        <p className="text-base text-muted">
          {person.left ? 'Non è più nel gruppo' : `Nel gruppo dal ${fullDate(person.joinedAt.slice(0, 10))}`}
        </p>
      </div>

      <section className="mb-6">
        <h2 className="mb-2 px-1 text-lg font-bold">{mine ? 'A che punto sei' : 'Tra voi due'}</h2>
        <div className="rounded-2xl bg-card px-4 py-3 text-base">
          {mine ? (
            <p className="font-semibold">{balance > 0 ? `Ricevi ${eur(balance)}` : balance < 0 ? `Dai ${eur(-balance)}` : 'Sei in pari'}</p>
          ) : iOwe > 0 ? (
            <p className="font-semibold text-out-ink">Devi {eur(iOwe)} a {person.name}</p>
          ) : owesMe > 0 ? (
            <p className="font-semibold text-saved-ink">{person.name} ti deve {eur(owesMe)}</p>
          ) : (
            <p className="font-semibold">Siete in pari</p>
          )}
          {!mine && balance !== 0 && (
            <p className="mt-0.5 text-muted">
              Nel gruppo {balance > 0 ? 'riceve' : 'dà'} {eur(Math.abs(balance))}
            </p>
          )}
        </div>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 px-1 text-lg font-bold">Come ricevere i soldi</h2>
        {pay?.paypal || pay?.iban ? (
          <div className="divide-y divide-line rounded-2xl bg-card">
            {pay.paypal &&
              row(
                'PayPal',
                `paypal.me/${pay.paypal}`,
                <a href={paypalLink(pay.paypal, iOwe || undefined)} target="_blank" rel="noreferrer" className={action}>
                  <ExternalLink className="size-5" aria-hidden="true" />
                  {iOwe > 0 ? `Paga ${eur(iOwe)}` : 'Apri'}
                </a>,
              )}
            {pay.iban &&
              row(
                'IBAN',
                formatIban(pay.iban),
                <button type="button" onClick={() => copyIban(pay.iban!)} className={action}>
                  <Copy className="size-5" aria-hidden="true" />
                  Copia
                </button>,
              )}
          </div>
        ) : (
          <p className="rounded-2xl bg-card px-4 py-3 text-base text-muted">{mine ? 'Non hai ancora scritto come ricevere i soldi.' : `${person.name} non ha ancora scritto come ricevere i soldi.`}</p>
        )}
        {copied && (
          <p className="mt-2 px-1 text-sm text-muted" role="status">
            {copied}
          </p>
        )}
      </section>

      {mine && (
        <div className="rounded-2xl bg-card">
          <Link to="/impostazioni/profilo" className="flex min-h-12 items-center px-4 text-base font-semibold text-brand-ink hover:bg-fill/60">
            Cambia foto e dati nel profilo
          </Link>
        </div>
      )}
    </Screen>
  )
}

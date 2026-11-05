import { Plus } from 'lucide-react'
import { HeaderLink, Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { RowLink, Section } from '../../components/ui'
import { balances } from '../../lib/finance'
import { accountKinds } from '../../lib/labels'
import { eur } from '../../lib/money'
import { useData } from '../../lib/useData'

export function AccountsPage() {
  const data = useData()
  if (!data) return <Splash />
  const bal = balances(data)
  // i conti dei gruppi li gestisce l'app (sezione Gruppi)
  const own = data.accounts.filter((a) => a.kind !== 'gruppo')
  const active = own.filter((a) => !a.archived)
  const archived = own.filter((a) => a.archived)
  const list = (accounts: typeof active) =>
    accounts.map((a) => (
      // la cifra si vede solo dove i soldi li sposti tu (salvadanai e risparmi): di un conto corrente l'app guarda i movimenti del mese
      <RowLink key={a.id} to={`/conti/${a.id}`} icon={a.emoji} detail={accountKinds[a.kind].label} value={a.kind === 'salvadanaio' || a.kind === 'risparmio' ? eur(bal.get(a.id) ?? 0, { round: true }) : undefined}>
        {a.name}
      </RowLink>
    ))
  return (
    <Screen
      title="Conti"
      back="/impostazioni"
      right={
        <HeaderLink to="/conti/nuovo" label="Nuovo conto">
          <Plus className="size-7" strokeWidth={1.8} />
        </HeaderLink>
      }
    >
      <p className="mb-4 px-1 text-base text-muted">Servono solo a distinguere da dove escono i soldi. Se usi un conto solo, non devi toccare niente.</p>
      <Section title="Conti">{list(active.filter((a) => a.kind !== 'salvadanaio'))}</Section>
      {active.some((a) => a.kind === 'salvadanaio') && <Section title="Salvadanai">{list(active.filter((a) => a.kind === 'salvadanaio'))}</Section>}
      {archived.length > 0 && <Section title="Archiviati">{list(archived)}</Section>}
    </Screen>
  )
}

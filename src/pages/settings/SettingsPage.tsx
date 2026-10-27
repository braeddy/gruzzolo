import { Bot, Brain, CalendarClock, Info, Landmark, LayoutDashboard, LayoutGrid, Lock, PiggyBank, RefreshCw, SaveAll, Tags, UserRound, Wallet } from 'lucide-react'
import { useSyncState } from '../../lib/sync'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { RowLink, Section } from '../../components/ui'
import { daysBetween, today } from '../../lib/dates'
import { providers } from '../../lib/ai'
import { savingMethods } from '../../lib/labels'
import { useData } from '../../lib/useData'

// Menu delle impostazioni: gruppi di righe con freccia
export function SettingsPage() {
  const data = useData()
  const sync = useSyncState()
  if (!data) return <Splash />
  const s = data.settings
  const backupAge = s.lastBackup ? daysBetween(s.lastBackup.slice(0, 10), today()) : null
  return (
    <Screen title="Impostazioni" back="/">
      <Section title="Tu">
        <RowLink to="/impostazioni/profilo" icon={UserRound} detail="Lavoro, entrate, obiettivi, rischio">
          Profilo finanziario
        </RowLink>
        <RowLink to="/impostazioni/metodo" icon={PiggyBank} value={savingMethods[s.method].label}>
          Metodo di risparmio
        </RowLink>
        <RowLink to="/impostazioni/home" icon={LayoutDashboard} detail="Scegli cosa vedere e in che ordine">
          Riquadri della Home
        </RowLink>
      </Section>
      <Section title="I tuoi soldi">
        <RowLink to="/impostazioni/conti" icon={Wallet} value={data.accounts.filter((a) => !a.archived).length}>
          Conti e salvadanai
        </RowLink>
        <RowLink to="/investimenti" icon={Landmark} value={data.holdings.filter((h) => !h.archived).length}>
          Investimenti
        </RowLink>
        <RowLink to="/impostazioni/ricorrenti" icon={CalendarClock} detail="Stipendio, affitto, abbonamenti, PAC, scadenze">
          Ricorrenti e scadenze
        </RowLink>
        <RowLink to="/impostazioni/budget" icon={LayoutGrid} value={data.budgets.length || undefined}>
          Budget mensili
        </RowLink>
        <RowLink to="/impostazioni/categorie" icon={Tags}>
          Categorie
        </RowLink>
      </Section>
      <Section title="Intelligenza artificiale">
        <RowLink to="/impostazioni/ai" icon={Bot} value={s.ai ? providers[s.ai.provider].label : 'Da collegare'}>
          Collegamento AI
        </RowLink>
        <RowLink to="/impostazioni/memorie" icon={Brain} value={data.memories.length}>
          Cosa ricorda di te
        </RowLink>
      </Section>
      <Section title="Sicurezza e dati">
        <RowLink to="/impostazioni/sincronizzazione" icon={RefreshCw} value={sync ? 'Attiva' : 'No'} detail="Stessi dati su telefono e PC">
          Sincronizzazione
        </RowLink>
        <RowLink to="/impostazioni/sicurezza" icon={Lock} value={s.lockCredential ? 'Attivo' : 'No'}>
          Blocco con Face ID
        </RowLink>
        <RowLink
          to="/impostazioni/backup"
          icon={SaveAll}
          detail={backupAge === null ? 'Mai fatto: fallo ogni tanto!' : backupAge === 0 ? 'Ultimo: oggi' : `Ultimo: ${backupAge} giorni fa`}
        >
          Backup ed esportazione
        </RowLink>
      </Section>
      <Section>
        <RowLink to="/impostazioni/info" icon={Info} value={`v${__APP_VERSION__}`}>
          Come funziona e avvisi
        </RowLink>
      </Section>
    </Screen>
  )
}

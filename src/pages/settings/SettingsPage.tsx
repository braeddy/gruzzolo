import { useState } from 'react'
import { Link } from 'react-router'
import { Bell, Bot, ChartNoAxesColumn, ChevronRight, Info, LayoutDashboard, Lock, Mic, Palette, RefreshCw, SaveAll, Share2, ShieldCheck, Tags, Wallet } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { icons } from '../../components/icons'
import { MeAvatar } from '../../components/ProfileButton'
import { RowButton, RowLink, Section } from '../../components/ui'
import { shareText } from '../../components/groupParts'
import { daysBetween, today } from '../../lib/dates'
import { providers } from '../../lib/ai'
import { reminderHour } from '../../lib/push'
import { savingMethods } from '../../lib/labels'
import { safePhoto } from '../../lib/photo'
import { useSyncState } from '../../lib/sync'
import { useData } from '../../lib/useData'
import { appearanceSummary } from './AppearancePage'
import { statsKeyName } from '../../lib/analytics'
import { readSetting } from '../../lib/storage'

// Il tuo profilo: in cima tu (nome, foto, entrate, come ricevere i soldi), poi le impostazioni divise per tipo.
// Quello che si regola una volta e poi non si tocca più. Budget, fisse e salvadanai stanno nel riquadro della pagina del mese.
// «Account e dispositivi» è dove arriverà il login, al posto dei codici di sincronizzazione.
export function SettingsPage() {
  const data = useData()
  const sync = useSyncState()
  if (!data) return <Splash />
  const s = data.settings
  const name = s.profile.name.trim()
  const backupAge = s.lastBackup ? daysBetween(s.lastBackup.slice(0, 10), today()) : null

  return (
    <Screen title="Profilo" back="/">
      <Link to="/impostazioni/profilo" className="mb-5 flex items-center gap-4 rounded-2xl bg-card p-4 hover:bg-fill/60 active:bg-fill">
        <MeAvatar name={name} photo={safePhoto(s.groupPhoto ?? undefined)} size="lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xl font-bold">{name || 'Il tuo profilo'}</span>
          <span className="block text-sm text-muted">Nome, foto, entrate e come ricevere i soldi</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
      </Link>

      <Section>
        <InviteRow />
      </Section>

      <Section title="Account e dispositivi">
        <RowLink to="/impostazioni/sincronizzazione" icon={RefreshCw} value={sync ? 'Attiva' : 'No'}>
          Sincronizzazione
        </RowLink>
        <RowLink to="/impostazioni/backup" icon={SaveAll} value={backupAge === null ? 'Mai fatto' : backupAge === 0 ? 'Oggi' : `${backupAge} giorni fa`}>
          Backup
        </RowLink>
      </Section>

      <Section title="I tuoi soldi">
        <RowLink to="/impostazioni/conti" icon={Wallet}>
          Conti
        </RowLink>
        <RowLink to="/impostazioni/categorie" icon={Tags}>
          Categorie
        </RowLink>
        <RowLink to="/impostazioni/metodo" icon={icons.salvadanai} value={savingMethods[s.method].label}>
          Metodo di risparmio
        </RowLink>
      </Section>

      <Section title="App">
        <RowLink to="/impostazioni/aspetto" icon={Palette} value={appearanceSummary()}>
          Aspetto
        </RowLink>
        <RowLink to="/impostazioni/home" icon={LayoutDashboard}>
          Cosa vedere nella pagina del mese
        </RowLink>
        <RowLink to="/impostazioni/promemoria" icon={Bell} value={reminderHour() === null ? 'No' : `alle ${reminderHour()}:00`}>
          Promemoria
        </RowLink>
        <RowLink to="/impostazioni/siri" icon={Mic}>
          Scorciatoia per Siri
        </RowLink>
        <RowLink to="/impostazioni/ai" icon={Bot} value={s.ai ? providers[s.ai.provider].label : 'Da collegare'}>
          Collegamento AI
        </RowLink>
      </Section>

      <Section title="Privacy e sicurezza">
        <RowLink to="/impostazioni/sicurezza" icon={Lock} value={s.lockCredential ? 'Attivo' : 'No'}>
          Blocco con Face ID
        </RowLink>
        <RowLink to="/impostazioni/privacy" icon={ShieldCheck}>
          Dove finiscono i tuoi dati
        </RowLink>
        <RowLink to="/impostazioni/info" icon={Info} value={`v${__APP_VERSION__}`}>
          Come funziona e avvisi
        </RowLink>
      </Section>

      {/* solo per chi gestisce l'app: compare dopo aver aperto una volta il link con la chiave delle statistiche */}
      {readSetting(statsKeyName) && (
        <Section title="Per chi gestisce l’app">
          <RowLink to="/impostazioni/statistiche" icon={ChartNoAxesColumn}>
            Quanti usano l’app
          </RowLink>
        </Section>
      )}
    </Screen>
  )
}

/** il messaggio per chi non ha ancora AuraGruzzolo: cos'è, il link e come metterla sulla schermata Home dell'iPhone */
export function appInviteText(link: string) {
  return [
    'Ti consiglio AuraGruzzolo: per vedere quanto spendi nel mese e dividere le spese con gli amici. È gratis, senza account, e i dati restano sul tuo telefono.',
    link,
    'Su iPhone aprilo con Safari, tocca Condividi e poi «Aggiungi alla schermata Home».',
  ].join('\n')
}

/** «Invita un amico»: si apre la condivisione del telefono (WhatsApp, Messaggi...); dove non c'è, il messaggio si copia */
function InviteRow() {
  const [done, setDone] = useState<'' | 'copiato' | 'errore'>('')
  async function invite() {
    const how = await shareText(appInviteText(location.origin))
    if (how === 'copiato' || how === 'errore') {
      setDone(how)
      setTimeout(() => setDone(''), 3000)
    }
  }
  return (
    <RowButton
      icon={Share2}
      onClick={invite}
      detail={done === 'copiato' ? 'Messaggio copiato: incollalo dove vuoi' : done === 'errore' ? 'Non riesco a preparare il messaggio' : 'Manda il link di AuraGruzzolo a chi vuoi'}
    >
      Invita un amico
    </RowButton>
  )
}

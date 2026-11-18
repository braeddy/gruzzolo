import { useState } from 'react'
import { Bell, Bot, Info, LayoutDashboard, Lock, Mic, RefreshCw, SaveAll, ShieldCheck, Tags, UserRound, Wallet } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { icons } from '../../components/icons'
import { RowLink, Section, Segmented, Toggle } from '../../components/ui'
import { daysBetween, today } from '../../lib/dates'
import { providers } from '../../lib/ai'
import { reminderHour } from '../../lib/push'
import { savingMethods } from '../../lib/labels'
import { useSyncState } from '../../lib/sync'
import { getTextSize, setTextSize, textSizes, type TextSize } from '../../lib/textSize'
import { getTheme, setTheme, type Theme } from '../../lib/theme'
import { getGlass, setGlass, systemNoGlass } from '../../lib/glass'
import { useData } from '../../lib/useData'

// Menu delle impostazioni: quello che si regola una volta e poi non si tocca più. Budget, fisse, salvadanai e debiti stanno nella pagina del mese.
export function SettingsPage() {
  const data = useData()
  const sync = useSyncState()
  const [size, setSize] = useState<TextSize>(getTextSize)
  const [tema, setTema] = useState<Theme>(getTheme)
  const [vetro, setVetro] = useState(getGlass)
  if (!data) return <Splash />
  const s = data.settings
  const backupAge = s.lastBackup ? daysBetween(s.lastBackup.slice(0, 10), today()) : null

  return (
    <Screen title="Impostazioni" back="/">
      <Section title="Aspetto">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <span className="min-w-0 flex-1 text-base">Testo</span>
          {/* quattro "A" sempre più grandi: si capisce senza leggere. Misure fisse in px, così il selettore resta uguale a ogni grandezza */}
          <div role="radiogroup" aria-label="Grandezza del testo" className="flex gap-1">
            {textSizes.map((t, i) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={size === t.value}
                aria-label={t.label}
                onClick={() => {
                  setSize(t.value)
                  setTextSize(t.value)
                }}
                className={`grid size-11 place-items-center rounded-full font-bold transition-transform duration-300 ease-spring active:scale-90 ${size === t.value ? 'bg-brand text-white' : 'bg-ink/[.07]'}`}
                style={{ fontSize: `${13 + i * 4}px` }}
              >
                A
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <Segmented<Theme>
            label="Colori dell’app"
            value={tema}
            onChange={(v) => {
              setTema(v)
              setTheme(v)
            }}
            options={[
              { value: 'automatico', label: 'Automatico' },
              { value: 'chiaro', label: 'Chiaro' },
              { value: 'scuro', label: 'Scuro' },
            ]}
          />
        </div>
        <div className="px-4 py-2">
          <Toggle
            label="Effetto vetro"
            hint={systemNoGlass() ? 'Spento da «Riduci trasparenza» o «Aumenta contrasto» del telefono' : 'Spento: barre e pulsanti pieni, più facili da leggere'}
            disabled={systemNoGlass()}
            checked={vetro && !systemNoGlass()}
            onChange={(v) => {
              setVetro(v)
              setGlass(v)
            }}
          />
        </div>
        <RowLink to="/impostazioni/home" icon={LayoutDashboard}>
          Cosa vedere nella pagina del mese
        </RowLink>
      </Section>
      <Section title="Tu">
        <RowLink to="/impostazioni/profilo" icon={UserRound}>
          Profilo
        </RowLink>
        <RowLink to="/impostazioni/metodo" icon={icons.salvadanai} value={savingMethods[s.method].label}>
          Metodo di risparmio
        </RowLink>
      </Section>
      <Section title="Movimenti">
        <RowLink to="/impostazioni/categorie" icon={Tags}>
          Categorie
        </RowLink>
        <RowLink to="/impostazioni/conti" icon={Wallet}>
          Conti
        </RowLink>
        <RowLink to="/impostazioni/siri" icon={Mic}>
          Scorciatoia per Siri
        </RowLink>
        <RowLink to="/impostazioni/promemoria" icon={Bell} value={reminderHour() === null ? 'No' : `alle ${reminderHour()}:00`}>
          Promemoria la sera
        </RowLink>
      </Section>
      <Section title="Intelligenza artificiale">
        <RowLink to="/impostazioni/ai" icon={Bot} value={s.ai ? providers[s.ai.provider].label : 'Da collegare'}>
          Collegamento AI
        </RowLink>
        <RowLink to="/impostazioni/memorie" icon={icons.memorie} value={data.memories.length || undefined}>
          Cosa ricorda di te
        </RowLink>
      </Section>
      <Section title="Sicurezza e dati">
        <RowLink to="/impostazioni/sicurezza" icon={Lock} value={s.lockCredential ? 'Attivo' : 'No'}>
          Blocco con Face ID
        </RowLink>
        <RowLink to="/impostazioni/sincronizzazione" icon={RefreshCw} value={sync ? 'Attiva' : 'No'}>
          Sincronizzazione
        </RowLink>
        <RowLink to="/impostazioni/backup" icon={SaveAll} value={backupAge === null ? 'Mai fatto' : backupAge === 0 ? 'Oggi' : `${backupAge} giorni fa`}>
          Backup
        </RowLink>
        <RowLink to="/impostazioni/privacy" icon={ShieldCheck}>
          Dove finiscono i tuoi dati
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

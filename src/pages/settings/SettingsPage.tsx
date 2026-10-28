import { useState } from 'react'
import { Bot, Brain, CalendarClock, Info, Landmark, LayoutDashboard, LayoutGrid, Lock, Mic, Moon, PiggyBank, RefreshCw, SaveAll, ShieldCheck, Sun, SunMoon, Tags, UserRound, Wallet } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { RowLink, Section } from '../../components/ui'
import { daysBetween, today } from '../../lib/dates'
import { providers } from '../../lib/ai'
import { savingMethods } from '../../lib/labels'
import { eur } from '../../lib/money'
import { useSyncState } from '../../lib/sync'
import { getTextSize, setTextSize, textSizes, type TextSize } from '../../lib/textSize'
import { getTheme, setTheme, themes, type Theme } from '../../lib/theme'
import { debtTotals } from '../../lib/finance'
import { useData } from '../../lib/useData'

// Menu delle impostazioni: gruppi di righe con freccia, dalla più usata alla meno usata
export function SettingsPage() {
  const data = useData()
  const sync = useSyncState()
  const [size, setSize] = useState<TextSize>(getTextSize)
  const [tema, setTema] = useState<Theme>(getTheme)
  if (!data) return <Splash />
  const s = data.settings
  const debts = debtTotals(data)
  const backupAge = s.lastBackup ? daysBetween(s.lastBackup.slice(0, 10), today()) : null

  return (
    <Screen title="Impostazioni" back="/">
      <section className="mb-5">
        <h2 className="px-1 pb-1.5 text-sm font-semibold tracking-wide text-muted uppercase">Aspetto</h2>
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          <div className="p-4">
            <p className="mb-2 text-base font-semibold">Grandezza del testo</p>
            {/* quattro pulsanti con una "A" sempre più grande: si capisce anche senza leggere. Misure fisse in px, così il selettore resta uguale a ogni grandezza */}
            <div role="radiogroup" aria-label="Grandezza del testo" className="grid grid-cols-4 gap-2">
              {textSizes.map((t, i) => (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={size === t.value}
                  onClick={() => {
                    setSize(t.value)
                    setTextSize(t.value)
                  }}
                  className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-center ${size === t.value ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-card hover:bg-fill'}`}
                >
                  <span className="leading-none font-bold" style={{ fontSize: `${14 + i * 5}px` }} aria-hidden="true">
                    A
                  </span>
                  <span className="text-[12px] leading-tight font-semibold">{t.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">Vale solo su questo dispositivo.</p>
          </div>
          <div className="p-4">
            <p className="mb-2 text-base font-semibold">Colori</p>
            <div role="radiogroup" aria-label="Colori dell’app" className="grid grid-cols-3 gap-2">
              {themes.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={tema === t.value}
                  onClick={() => {
                    setTema(t.value)
                    setTheme(t.value)
                  }}
                  className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-center ${tema === t.value ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-card hover:bg-fill'}`}
                >
                  {t.value === 'automatico' ? (
                    <SunMoon className="size-6" aria-hidden="true" />
                  ) : t.value === 'chiaro' ? (
                    <Sun className="size-6" aria-hidden="true" />
                  ) : (
                    <Moon className="size-6" aria-hidden="true" />
                  )}
                  <span className="text-[12px] leading-tight font-semibold">{t.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">{themes.find((t) => t.value === tema)?.hint}</p>
          </div>
          <RowLink to="/impostazioni/home" icon={LayoutDashboard} detail="Scegli i riquadri e il loro ordine">
            Cosa vedere in Home
          </RowLink>
        </div>
      </section>
      <Section title="Tu">
        <RowLink to="/impostazioni/profilo" icon={UserRound} detail="Lavoro, entrate, obiettivi, rischio">
          Profilo finanziario
        </RowLink>
        <RowLink to="/impostazioni/metodo" icon={PiggyBank} value={savingMethods[s.method].label}>
          Metodo di risparmio
        </RowLink>
      </Section>
      <Section title="I tuoi soldi">
        <RowLink to="/impostazioni/conti" icon={Wallet} value={data.accounts.filter((a) => !a.archived && a.kind !== 'gruppo').length}>
          Conti e salvadanai
        </RowLink>
        <RowLink to="/impostazioni/ricorrenti" icon={CalendarClock} detail="Stipendio, affitto, abbonamenti, PAC">
          Spese e entrate fisse
        </RowLink>
        <RowLink to="/impostazioni/budget" icon={LayoutGrid} value={s.monthlyBudget ? eur(s.monthlyBudget, { round: true }) : 'Da impostare'}>
          Budget del mese
        </RowLink>
        <RowLink to="/debiti" icon={Landmark} value={debts.count || 'Nessuno'}>
          Debiti e rate
        </RowLink>
        <RowLink to="/impostazioni/categorie" icon={Tags}>
          Categorie
        </RowLink>
        <RowLink to="/impostazioni/siri" icon={Mic} detail="Registra una spesa dicendolo a Siri">
          Scorciatoia per Siri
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
      <Section title="Sicurezza e privacy">
        <RowLink to="/impostazioni/sicurezza" icon={Lock} value={s.lockCredential ? 'Attivo' : 'No'}>
          Blocco con Face ID
        </RowLink>
        <RowLink to="/impostazioni/sincronizzazione" icon={RefreshCw} value={sync ? 'Attiva' : 'No'} detail="Stessi dati su telefono e PC">
          Sincronizzazione
        </RowLink>
        <RowLink
          to="/impostazioni/backup"
          icon={SaveAll}
          detail={backupAge === null ? 'Mai fatto: fallo ogni tanto!' : backupAge === 0 ? 'Ultimo: oggi' : `Ultimo: ${backupAge} giorni fa`}
        >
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

import { Link } from 'react-router'
import { Bot, Cloud, HardDrive, LineChart, Lock, SaveAll, ShieldCheck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Screen } from '../../components/Screen'

function Block({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4 shadow-card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Icon className="size-5 shrink-0 text-brand" aria-hidden="true" />
        {title}
      </h2>
      <div className="mt-2 space-y-2 text-base">{children}</div>
    </section>
  )
}

/** dove finiscono i tuoi dati, spiegato senza parole tecniche */
export function PrivacyPage() {
  return (
    <Screen title="Dove finiscono i tuoi dati" back="/impostazioni">
      <div className="space-y-4">
        <Block icon={HardDrive} title="Sul tuo telefono (o PC)">
          <p>Qui c’è tutto: conti, movimenti, obiettivi, memorie e la chiave dell’AI.</p>
          <p className="text-muted">
            Chi usa il telefono sbloccato può aprire l’app.{' '}
            <Link to="/impostazioni/sicurezza" className="font-semibold text-brand">
              Attiva Face ID
            </Link>{' '}
            per evitarlo.
          </p>
        </Block>

        <Block icon={Cloud} title="Sincronizzazione (solo se la attivi)">
          <p>Una copia va sul server di Gruzzolo, ma parte già cifrata con il tuo codice di 32 caratteri.</p>
          <p className="text-muted">Senza il codice nessuno può leggerla, nemmeno chi gestisce il server.</p>
        </Block>

        <Block icon={Users} title="Gruppi">
          <p>Le spese di un gruppo sono cifrate con il codice del gruppo: le vedono solo le persone che ne fanno parte.</p>
          <p className="text-muted">Gli altri membri vedono solo le spese del gruppo, mai i tuoi conti, saldi o investimenti.</p>
        </Block>

        <Block icon={Bot} title="Intelligenza artificiale (solo quando la usi)">
          <p>
            Per risponderti riceve un riassunto di quello che serve alla domanda: saldi, spese divise per categoria, obiettivi, debiti, scadenze, investimenti, le cose che le hai chiesto di ricordare e
            la tua età.
          </p>
          <p>
            <strong>Non riceve</strong> il tuo nome, il tuo lavoro, i codici di sincronizzazione e dei gruppi.
          </p>
          <p className="text-muted">
            Con <strong>Google Gemini gratuito</strong>, Google può usare le conversazioni per migliorare i suoi servizi e possono leggerle anche delle
            persone. <strong>Groq</strong> dichiara di non farlo, ma non legge le foto degli scontrini.
          </p>
        </Block>

        <Block icon={LineChart} title="Prezzi degli investimenti">
          <p>Al servizio dei prezzi (Yahoo Finance) arrivano solo i codici dei titoli, per esempio «VWCE.DE». Non sa chi sei.</p>
        </Block>

        <Block icon={SaveAll} title="Backup">
          <p>Il file di backup può essere protetto da una password: senza, chi lo trova non riesce ad aprirlo.</p>
          <Link to="/impostazioni/backup" className="inline-block font-semibold text-brand">
            Vai al backup →
          </Link>
        </Block>

        <Block icon={ShieldCheck} title="Cosa non facciamo">
          <p>Niente account, niente email, niente pubblicità, niente statistiche su come usi l’app, niente cookie di tracciamento.</p>
        </Block>

        <p className="flex items-start gap-2 px-1 text-sm text-muted">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          La cifratura usa AES a 256 bit, lo stesso livello delle banche. Le chiavi si creano sul tuo dispositivo e non lo lasciano mai.
        </p>
      </div>
    </Screen>
  )
}

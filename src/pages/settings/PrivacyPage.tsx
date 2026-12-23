import { Link } from 'react-router'
import { BarChart3, Bell, Bot, Cloud, HardDrive, Lock, SaveAll, ShieldCheck, TrendingUp, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Screen } from '../../components/Screen'

function Block({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-card p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Icon className="size-5 shrink-0 text-brand-ink" aria-hidden="true" />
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
          <p>Qui c’è tutto: conti, movimenti, budget, salvadanai, investimenti, i tuoi gruppi e la chiave dell’AI.</p>
          <p className="text-muted">
            Chi usa il telefono sbloccato può aprire l’app.{' '}
            <Link to="/impostazioni/sicurezza" className="font-semibold text-brand-ink">
              Attiva Face ID
            </Link>{' '}
            per evitarlo.
          </p>
        </Block>

        <Block icon={Cloud} title="Sincronizzazione (solo se la attivi)">
          <p>Una copia va sul server di AuraGruzzolo, ma parte già cifrata con il tuo codice di 32 caratteri.</p>
          <p className="text-muted">Senza il codice nessuno può leggerla, nemmeno chi gestisce il server.</p>
        </Block>

        <Block icon={Users} title="Gruppi">
          <p>Spese, rimborsi e allegati (foto degli scontrini, bollette) di un gruppo sono cifrati con il codice del gruppo: li vedono solo le persone che ne fanno parte.</p>
          <p>
            Vedono anche il tuo nome nel gruppo e, se li hai scritti nel{' '}
            <Link to="/impostazioni/profilo" className="font-semibold text-brand-ink">
              profilo
            </Link>
            , la tua foto e i dati per ricevere i soldi (PayPal, IBAN).
          </p>
          <p className="text-muted">Mai i tuoi movimenti, i tuoi conti o il tuo budget. Un file importato da Splid o Splitwise si legge sul telefono e non viene mandato da nessuna parte.</p>
        </Block>

        <Block icon={TrendingUp} title="Investimenti (solo se li usi)">
          <p>
            Per avere i prezzi, il server di AuraGruzzolo chiede a Yahoo Finance i codici dei titoli, i tuoi e quelli che apri, e le parole che scrivi nella ricerca (per esempio «VWCE»). Yahoo vede la
            richiesta del server, non il tuo telefono.
          </p>
          <p className="text-muted">Quante quote hai, quanto hai versato e quanto guadagni non vengono mai mandati, nemmeno all’AI.</p>
        </Block>

        <Block icon={Bot} title="Intelligenza artificiale (solo quando la usi)">
          <p>
            Per leggere uno scontrino riceve la foto o il PDF. Per commentare il mese, un movimento o proporre il budget riceve un riassunto: entrate e spese del mese, spese per categoria, obiettivi,
            quanto ti devono gli amici in tutto e la tua età.
          </p>
          <p>
            <strong>Non riceve</strong> il tuo nome, il tuo lavoro, i codici di sincronizzazione e dei gruppi.
          </p>
          <p className="text-muted">
            Con <strong>Google Gemini gratuito</strong>, Google può usare quello che riceve per migliorare i suoi servizi e possono leggerlo anche delle
            persone. <strong>Groq</strong> dichiara di non farlo.
          </p>
        </Block>

        <Block icon={Bell} title="Promemoria la sera (solo se lo attivi)">
          <p>
            Il server conserva soltanto l’indirizzo a cui mandare la notifica su quel telefono, l’ora scelta e il fuso orario. Il messaggio è sempre lo stesso e
            non contiene nessun dato dei tuoi conti.
          </p>
          <p>
            Anche l’avviso delle spese fisse resta sul telefono: quando arriva il promemoria, è il telefono a guardare se c’è un affitto o un abbonamento in arrivo e
            a scriverlo. Il server non sa quali spese fisse hai.
          </p>
        </Block>

        <Block icon={SaveAll} title="Backup">
          <p>Il file di backup può essere protetto da una password: senza, chi lo trova non riesce ad aprirlo.</p>
          <Link to="/impostazioni/backup" className="inline-block font-semibold text-brand-ink">
            Vai al backup →
          </Link>
        </Block>

        <Block icon={BarChart3} title="Quante persone usano l’app">
          <p>
            Una volta al giorno l’app dice al server di AuraGruzzolo solo «sono stata usata oggi», con il tipo di dispositivo (telefono, tablet o computer), il sistema
            (iPhone, Android…) e se è installata sulla schermata Home. Niente nomi, cifre, codici o altri dati: il server tiene solo i totali di ogni giorno, e sul telefono
            resta soltanto il giorno dell’ultimo conteggio. Serve solo a sapere quante persone usano l’app.
          </p>
        </Block>

        <Block icon={ShieldCheck} title="Cosa non facciamo">
          <p>Niente account, niente email, niente pubblicità, niente cookie di tracciamento. Nessuno vede cosa scrivi nell’app.</p>
        </Block>

        <p className="flex items-start gap-2 px-1 text-sm text-muted">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          La cifratura usa AES a 256 bit, lo stesso livello delle banche. Le chiavi si creano sul tuo dispositivo e non lo lasciano mai.
        </p>
      </div>
    </Screen>
  )
}

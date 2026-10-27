import { AppIcon, Wordmark } from '../../components/Logo'
import { Screen } from '../../components/Screen'
import { SectionTitle } from '../../components/ui'

export function AboutPage() {
  return (
    <Screen title="Come funziona" back="/impostazioni">
      <div className="flex flex-col items-center py-4 text-center">
        <AppIcon className="size-16" />
        <p className="mt-2 text-2xl">
          <Wordmark />
        </p>
        <p className="text-sm text-muted">versione {__APP_VERSION__}</p>
      </div>
      <div className="space-y-3 text-base">
        <SectionTitle>I tuoi dati</SectionTitle>
        <p>Tutto quello che inserisci resta sui tuoi dispositivi. Non ci sono account né collegamenti alla banca: ogni movimento lo inserisci tu (anche scrivendo una frase o fotografando lo scontrino).</p>
        <p>Se attivi la sincronizzazione, una copia dei dati viene salvata online già cifrata con il tuo codice di 32 caratteri: il server non può leggerla e senza codice nessuno può aprirla. Se perdi il codice lo ritrovi in Impostazioni → Sincronizzazione su un dispositivo collegato.</p>
        <p>Quando usi l’AI, i numeri che servono a risponderti (saldi, spese riassunte, obiettivi, memorie) vengono inviati al servizio che hai scelto (Google Gemini o Groq) con la tua chiave personale.</p>
        <SectionTitle>Gruppi di spese condivise</SectionTitle>
        <p>Ogni gruppo ha un codice di 24 caratteri: chi lo riceve può entrare, vedere e aggiungere le spese del gruppo. Le spese viaggiano cifrate con il codice e si aggiornano ogni pochi secondi su tutti i telefoni con il gruppo aperto. Gruzzolo calcola i saldi e il numero minimo di passaggi di soldi per pareggiare.</p>
        <p>Se lo lasci attivo, la tua parte di ogni spesa diventa un tuo movimento: le spese pagate da te escono dal tuo conto, quelle pagate da altri vanno nel conto del gruppo, il cui saldo è quanto ti devono o quanto devi. Quello che devi agli amici conta nel patrimonio e nel verdetto «Posso permettermelo?».</p>
        <SectionTitle>Prezzi degli investimenti</SectionTitle>
        <p>I prezzi di ETF, azioni, crypto e indici arrivano da Yahoo Finance attraverso il server di Gruzzolo. Sono gratuiti ma di solito hanno circa 15 minuti di ritardo sulle borse; le crypto sono quasi in tempo reale. I titoli in dollari o sterline vengono convertiti in euro al cambio del momento. Sono informazioni, non consigli di acquisto.</p>
        <SectionTitle>Segnali e check-up</SectionTitle>
        <p>I «Segnali sui tuoi soldi» sono controlli fissi sui tuoi numeri (ritmo di spesa, categorie fuori media, budget, fondo emergenza, soldi fermi, abbonamenti, obiettivi in ritardo, concentrazione degli investimenti). Il check-up li fa leggere all’AI, che ti dice cosa va bene, cosa sistemare e cosa fare questo mese.</p>
        <SectionTitle>Il riquadro verde della Home</SectionTitle>
        <p>In grande c’è il patrimonio: conti, contanti, risparmi, salvadanai e investimenti, più quello che ti devono gli amici (o meno quello che devi). Sotto c’è il budget del mese: la barra è verde finché resti nel limite e diventa piena e rossa quando lo superi. Il budget lo scrivi tu o te lo fai proporre in Impostazioni → Budget del mese.</p>
        <SectionTitle>Quanto puoi spendere senza problemi</SectionTitle>
        <p>Per «Posso permettermelo?» calcolo anche quanto puoi spendere da oggi fino al giorno prima della prossima entrata (lo stipendio, se lo hai tra le entrate fisse) o fino a fine mese. Parto dai soldi su conti, carte e contanti, tolgo uscite fisse e versamenti previsti fino ad allora, una stima delle spese di tutti i giorni, un cuscinetto del 10% delle spese mensili e quello che devi agli amici. Le entrate future non le conto: i soldi devono bastare finché non arrivano.</p>
        <SectionTitle>Il verdetto «Posso permettermelo?»</SectionTitle>
        <p>Il verdetto è calcolato dall’app con regole fisse (margine del mese, risparmio mensile, fondo emergenza, rate). L’AI lo spiega e lo arricchisce con i tuoi obiettivi e le decisioni passate, ma non può cambiare i numeri.</p>
        <SectionTitle>Avviso importante</SectionTitle>
        <p>
          Gruzzolo è uno strumento di educazione e organizzazione finanziaria personale. Non è un consulente finanziario abilitato e non offre consulenza in materia di
          investimenti ai sensi della normativa (MiFID II / albo OCF). Le risposte dell’AI possono contenere errori: verifica sempre le informazioni importanti e
          prendi le decisioni con la tua testa, eventualmente con un professionista.
        </p>
        <p>Rendimenti passati e simulazioni non garantiscono risultati futuri. Investire comporta il rischio di perdere parte del capitale.</p>
      </div>
    </Screen>
  )
}

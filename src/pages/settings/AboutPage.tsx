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
      <div className="space-y-3 text-[15px]">
        <SectionTitle>I tuoi dati</SectionTitle>
        <p>Tutto quello che inserisci resta su questo telefono. Non ci sono account, server o collegamenti alla banca: ogni movimento lo inserisci tu (anche scrivendo una frase o fotografando lo scontrino).</p>
        <p>Quando usi l’AI, i numeri che servono a risponderti (saldi, spese riassunte, obiettivi, memorie) vengono inviati al servizio che hai scelto (Google Gemini o Groq) con la tua chiave personale.</p>
        <SectionTitle>Come calcolo «Puoi ancora spendere»</SectionTitle>
        <p>È quanto puoi spendere da oggi fino al giorno prima della prossima entrata (lo stipendio, se lo hai tra i ricorrenti) o fino a fine mese. Parto dai soldi su conti, carte e contanti, tolgo uscite fisse e versamenti previsti fino ad allora, una stima delle spese di tutti i giorni per i giorni che mancano e un cuscinetto del 10% delle spese mensili. Le entrate future non le conto: i soldi devono bastare finché non arrivano.</p>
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

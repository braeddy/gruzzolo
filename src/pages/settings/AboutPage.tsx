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
        <p>Quando usi l’AI, i numeri che servono a risponderti (entrate e spese riassunte, obiettivi, memorie, conti dei gruppi) vengono inviati al servizio che hai scelto (Google Gemini o Groq) con la tua chiave personale.</p>
        <SectionTitle>Gruppi di spese condivise</SectionTitle>
        <p>Ogni gruppo ha un codice di 24 caratteri: chi lo riceve può entrare, vedere e aggiungere le spese del gruppo. Le spese viaggiano cifrate con il codice e si aggiornano ogni pochi secondi su tutti i telefoni con il gruppo aperto. Gruzzolo calcola i saldi e il numero minimo di passaggi di soldi per pareggiare.</p>
        <p>Se lo lasci attivo, la tua parte di ogni spesa diventa un tuo movimento e conta nel tuo mese. Quello che anticipi per gli altri non è una spesa: te lo devono, e lo vedi nel gruppo.</p>
        <SectionTitle>Segnali e check-up</SectionTitle>
        <p>«Da tenere d’occhio» sono controlli fissi sui tuoi numeri (ritmo di spesa, categorie fuori media, budget, fondo emergenza, abbonamenti, obiettivi in ritardo). Il check-up li fa leggere all’AI, che ti dice cosa va bene, cosa sistemare e cosa fare questo mese.</p>
        <SectionTitle>Il riquadro del mese</SectionTitle>
        <p>In grande c’è quanto hai speso, sotto il budget, cioè quanto puoi spendere al massimo in un mese. La barra lo divide in tre: quello che hai già speso, le spese fisse ancora da pagare e, vuoto, quello che resta. Le tre cifre sommate fanno il budget, al centesimo.</p>
        <p>Il riferimento è il budget e non le entrate, perché i soldi che entrano non sono tutti da spendere. Se non ne hai scelto uno, l’app ne consiglia uno: le entrate meno la quota da mettere da parte (almeno il 20%, di più se manca il fondo emergenza o se hai obiettivi con una scadenza). Lo cambi toccando la barra.</p>
        <p>«Spendendo circa… al giorno» guarda le spese di tutti i giorni, senza contare le spese fisse e gli acquisti grossi una tantum. Finché lo stipendio non è segnato, «Entrate previste» è quello che entra di solito. «Messi da parte» confronta quello che hai spostato nei salvadanai con quello che entra oltre il budget. Nessuna di queste cifre è il saldo del conto: l’app non prova a indovinare quanti soldi hai in banca, perché basterebbe un movimento dimenticato per sballare tutto.</p>
        <SectionTitle>Quanto puoi spendere senza problemi</SectionTitle>
        <p>Per «Posso permettermelo?» parto dal budget del mese, tolgo quello che è già uscito, le spese fisse ancora da pagare e una stima delle spese di tutti i giorni fino a fine mese. Controllo anche che ci stia con i soldi veri del mese: le entrate, meno anche quello che hai messo da parte o anticipato agli amici, con un cuscinetto del 10% delle spese mensili.</p>
        <SectionTitle>Il verdetto «Posso permettermelo?»</SectionTitle>
        <p>Il verdetto è calcolato dall’app con regole fisse (margine del mese, risparmio mensile, fondo emergenza, rate). L’AI lo spiega e lo arricchisce con i tuoi obiettivi e le decisioni passate, ma non può cambiare i numeri.</p>
        <SectionTitle>Avviso importante</SectionTitle>
        <p>
          Gruzzolo è uno strumento di educazione e organizzazione finanziaria personale. Non è un consulente finanziario abilitato. Le risposte dell’AI possono contenere errori: verifica sempre le informazioni importanti e
          prendi le decisioni con la tua testa, eventualmente con un professionista.
        </p>
      </div>
    </Screen>
  )
}

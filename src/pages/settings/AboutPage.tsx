import { useRef } from 'react'
import { Link, useNavigate } from 'react-router'
import { AppIcon, Wordmark } from '../../components/Logo'
import { Screen } from '../../components/Screen'
import { SectionTitle } from '../../components/ui'

// Come funziona AuraGruzzolo, in parole semplici, e l'avviso legale. Va tenuta allineata all'app: ogni volta che cambia una
// regola di cui si parla qui (budget, riquadro del mese, gruppi, AI) si aggiorna anche questa pagina.
export function AboutPage() {
  const link = 'font-semibold text-brand-ink'
  const navigate = useNavigate()
  // cinque tocchi sulla versione aprono la dashboard del proprietario: nell'app installata sull'iPhone non si può
  // aprire il link con la chiave (i link si aprono in Safari), quindi lì la chiave si incolla a mano
  const taps = useRef({ n: 0, at: 0 })
  function tapVersion() {
    const now = Date.now()
    taps.current = { n: now - taps.current.at < 1500 ? taps.current.n + 1 : 1, at: now }
    if (taps.current.n >= 5) navigate('/impostazioni/statistiche')
  }
  return (
    <Screen title="Come funziona e avvisi" back="/impostazioni">
      <div className="flex flex-col items-center py-4 text-center">
        <AppIcon className="size-16" />
        <p className="mt-2 text-2xl">
          <Wordmark />
        </p>
        <button type="button" onClick={tapVersion} className="min-h-11 px-3 text-sm text-muted">
          versione {__APP_VERSION__}
        </button>
      </div>
      <div className="space-y-3 text-base">
        <SectionTitle>Come segni le spese</SectionTitle>
        <p>
          Ogni movimento lo segni tu: non c’è nessun collegamento alla banca. Basta la cifra e una parola («pizza 12 €»): la categoria la propone l’app, e se manca la crei
          lì con «+ Nuova». Le spese che tornano ogni mese (affitto, abbonamenti, stipendio) le scrivi una volta in «Fisse» e si segnano da sole.
        </p>

        <SectionTitle>Il riquadro del mese</SectionTitle>
        <p>
          In grande c’è quanto hai speso questo mese. Cosa c’è sotto dipende dal budget, che scegli in{' '}
          <Link to="/impostazioni/budget" className={link}>
            Budget del mese
          </Link>
          :
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Nessuno</strong>: vedi solo quanto spendi, confrontato con il mese scorso fino allo stesso giorno, e il ritmo al giorno.
          </li>
          <li>
            <strong>Consigliato</strong>: le entrate meno quello da mettere da parte. Con il metodo 50/30/20 è esattamente l’80% delle entrate (con «paga prima te stesso»
            vale la percentuale che hai scelto); senza metodo l’app mette da parte di più finché il fondo emergenza non è pieno.
          </li>
          <li>
            <strong>Lo scrivo io</strong>: la cifra che vuoi tu. Scrivendo 0 il budget si toglie.
          </li>
        </ul>
        <p>
          Con un budget, la barra lo divide in tre: quello che hai già speso, le spese fisse ancora da pagare e, vuoto, quello che resta. Le tre cifre sommate fanno il budget,
          al centesimo. Il riferimento è il budget e non le entrate, perché i soldi che entrano non sono tutti da spendere.
        </p>
        <p>
          «Spendendo circa… al giorno» guarda le spese di tutti i giorni, senza le spese fisse e gli acquisti grossi una tantum. Finché lo stipendio non è segnato, «Entrate
          previste» è quello che entra di solito. Nessuna di queste cifre è il saldo del conto: l’app non prova a indovinare quanti soldi hai in banca, perché basterebbe un
          movimento dimenticato per sballare tutto.
        </p>

        <SectionTitle>Gruppi di spese condivise</SectionTitle>
        <p>
          Ogni gruppo ha un codice di 24 caratteri: chi lo riceve può entrare, vedere e aggiungere le spese. Le spese viaggiano cifrate e si aggiornano ogni pochi secondi su
          tutti i telefoni con il gruppo aperto. In cima al gruppo vedi quanto devi o ti devono e il saldo di ognuno; AuraGruzzolo calcola anche il numero minimo di passaggi di
          soldi per pareggiare. Toccando una persona si apre la sua scheda, con il PayPal e l’IBAN che ha scritto nel suo profilo.
        </p>
        <p>
          Se lo lasci attivo, la tua parte di ogni spesa diventa un tuo movimento e conta nel tuo mese. Quello che anticipi per gli altri non è una spesa: te lo devono, e lo
          vedi nel gruppo.
        </p>
        <p>
          Un gruppo che hai già su Splid o Splitwise lo porti qui creando un gruppo nuovo: «Importa da un file» legge il riepilogo PDF di Splid o il CSV di Splitwise, ti mostra
          i saldi da confrontare e poi crea persone, spese e rimborsi.
        </p>

        <SectionTitle>Investimenti</SectionTitle>
        <p>
          È una pagina a parte, da aggiungere in{' '}
          <Link to="/impostazioni/home" className={link}>
            Profilo → Cosa vedere nella pagina del mese
          </Link>
          . Quello che segni lì non tocca mai il mese: né spese, né budget, né soldi messi da parte. Vedi quanto valgono, quanto hai versato, il guadagno e quanto pesa ogni
          parte rispetto agli obiettivi che scrivi tu.
        </p>
        <p>
          In cima c’è la ricerca: apri la pagina di un titolo, anche se non ce l’hai, con il grafico (trascina il dito per leggere il prezzo di un giorno) e le statistiche.
          «Compra» e «Vendi» segnano l’operazione qui nell’app: l’ordine vero lo fai dalla tua banca. «Vendi» c’è solo se hai delle quote.
        </p>
        <p>
          Quando segni un acquisto scrivi quanto hai pagato: le quote si calcolano da sole con il prezzo di quel giorno, e se la banca te ne dà una cifra diversa la correggi.
          I prezzi arrivano da Yahoo Finance, convertiti in euro: possono essere in ritardo o mancare, per questo c’è sempre la data. I titoli di Stato italiani, come i BTP, di
          solito non ci sono: il valore lo scrivi a mano. Le tasse non sono calcolate, e l’app non dice cosa comprare o vendere.
        </p>

        <SectionTitle>Da tenere d’occhio</SectionTitle>
        <p>
          Sono controlli fissi sui tuoi numeri: ritmo di spesa, categorie fuori media, budget, fondo emergenza, abbonamenti, obiettivi in ritardo. Puoi metterli nella pagina
          del mese da{' '}
          <Link to="/impostazioni/home" className={link}>
            Profilo → Cosa vedere nella pagina del mese
          </Link>
          , insieme a «La tua prossima mossa».
        </p>

        <SectionTitle>L’intelligenza artificiale</SectionTitle>
        <p>
          È facoltativa e gratuita: la colleghi in{' '}
          <Link to="/impostazioni/ai" className={link}>
            Profilo → Collegamento AI
          </Link>{' '}
          con una chiave tua. Legge le foto e i PDF degli scontrini, capisce le frasi più complicate in «Aggiungi», commenta la chiusura del mese e una singola spesa, e
          propone un budget. I calcoli li fa sempre l’app: l’AI li spiega, e se scrive una cifra che non risulta dai tuoi dati te lo dice.
        </p>

        <SectionTitle>Avviso importante</SectionTitle>
        <p>
          AuraGruzzolo è uno strumento di educazione e organizzazione finanziaria personale. Non è un consulente finanziario abilitato. I commenti dell’AI possono contenere errori:
          verifica sempre le informazioni importanti e prendi le decisioni con la tua testa, eventualmente con un professionista.
        </p>
      </div>
    </Screen>
  )
}

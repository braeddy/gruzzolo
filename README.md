# Gruzzolo

Il tuo mese in chiaro: quanto entra, quanto esce, quanto resta. Con le spese divise tra amici e un consulente da chiamare quando serve. Da installare sull'iPhone come app (PWA) e da usare anche dal PC. Gratis, senza account.

## Cosa fa

- **Il mese**: quanto hai speso rispetto a quanto è entrato, quanto resta, cosa deve ancora uscire e come finisci il mese a questo ritmo. Si può tornare ai mesi passati
- **Movimenti**: inserimento con frase libera ("pizza 12 € ieri") o foto dello scontrino, si trascinano a sinistra per eliminarli (con Annulla), ricorrenti automatici, grafici per categoria rispetto alle entrate
- **Gruppi**: spese divise con amici e famiglia in parti uguali, a cifre, in percentuale o a quote, aggiornate in tempo reale su tutti i telefoni, con «chi deve a chi», invito con un link e promemoria
- **Consulente**: chat (registra anche le spese e quelle dei gruppi), «Posso permettermelo?» (Sì / Sì, ma / Aspetta / No), la prossima mossa, dove risparmiare, check-up, parere su ogni spesa
- **Gestisci il mese**: budget scritto a mano o proposto dall'app o dall'AI partendo dalle entrate, spese fisse con frequenze libere, salvadanai e fondo emergenza, debiti con gli interessi veri
- **Metodi di risparmio** (50/30/20, buste, paga prima te stesso) con i loro grafici mese per mese
- **Sincronizzazione** cifrata tra telefono e PC con un codice, senza account
- **Per tutti**: testo ingrandibile, tema chiaro e scuro, parole difficili spiegate toccandole, blocco con Face ID, backup con password

## Comandi

| Comando | A cosa serve |
|---|---|
| `npm run dev` | app in sviluppo, si aggiorna a ogni modifica |
| `npm run build` | controlla il codice e prepara in `dist/` la versione da pubblicare |
| `npm run icone` | rigenera le icone PNG da `public/logo.svg` e `public/logo-maskable.svg` |
| `npm run pubblica` | prepara l'app e la pubblica su Cloudflare (anche il server in `worker/`) |

## Dove sta cosa

- `src/pages/` – le schermate (`settings/` per le impostazioni)
- `src/components/` – pezzi riutilizzabili (barra, grafici, riquadri); in `icons.ts` la gerarchia delle icone
- `src/lib/finance.ts` – tutti i calcoli, a partire da `monthFlow`: il mese come entrate contro uscite
- `src/lib/advisor.ts` – il ragionamento del consulente, senza AI
- `src/lib/ai.ts`, `aiContext.ts`, `aiTools.ts`, `aiVerify.ts`, `assistant.ts` – collegamento, cosa sa e cosa può fare l'AI, controllo delle cifre
- `src/lib/db.ts` – struttura dei dati sul telefono
- `src/lib/sync.ts` – sincronizzazione cifrata tra dispositivi
- `src/lib/groups.ts` – gruppi di spese condivise
- `src/lib/crypto.ts` – cifratura (codici, AES, password)
- `src/lib/insights.ts` – segnali oggettivi sui conti
- `worker/index.ts` – il piccolo server (sincronizzazione e gruppi)

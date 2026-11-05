# Gruzzolo

Il tuo consulente per spese, risparmi e investimenti, da installare sull'iPhone come app (PWA) e da usare anche dal PC. Gratis, senza account.

## Cosa fa

- **Home a riquadri** (scegli tu quali e in che ordine): quanto puoi spendere, segnali, mese, salvadanai, scadenze, patrimonio, investimenti, mercati
- **Consulente**: chat, «Posso permettermelo?» (Sì / Sì, ma / Aspetta / No), check-up dei conti, segnali oggettivi, parere su ogni spesa
- **Gruppi**: spese divise con amici e famiglia, aggiornate in tempo reale su tutti i telefoni, con «chi deve a chi»
- **Sincronizzazione** cifrata tra telefono e PC con un codice, senza account
- **Prezzi automatici** di ETF, azioni, crypto e indici (Yahoo Finance, ~15 min di ritardo)
- **Movimenti**: inserimento con frase libera ("pizza 12 € ieri") o foto dello scontrino, ricorrenti automatici, analisi per categoria
- **Investimenti**: ETF, azioni, BTP, crypto, conti deposito, fondo pensione, PAC
- **Patrimonio**: conti, salvadanai e fondo emergenza, investimenti, proiezione a 12 mesi
- **Per tutti**: testo ingrandibile, parole difficili spiegate toccandole, backup con password
- **Budget del mese** scritto a mano o proposto dall'app/dall'AI, da rivedere prima di applicarlo
- **Metodi di risparmio** (50/30/20, buste, paga prima te stesso) con i loro grafici mese per mese
- **Movimenti programmati** con frequenze libere (ogni 10 giorni, ogni 3 mesi…) e fine dopo N volte (rate)
- Fondo emergenza, blocco con Face ID, backup

## Comandi

| Comando | A cosa serve |
|---|---|
| `npm run dev` | app in sviluppo, si aggiorna a ogni modifica |
| `npm run build` | controlla il codice e prepara in `dist/` la versione da pubblicare |
| `npm run icone` | rigenera le icone PNG da `public/logo.svg` e `public/logo-maskable.svg` |
| `npm run pubblica` | prepara l'app e la pubblica su Cloudflare (anche il server in `worker/`) |

## Dove sta cosa

- `src/pages/` – le schermate (`settings/` per le impostazioni)
- `src/components/` – pezzi riutilizzabili (barra, grafici, storie)
- `src/lib/finance.ts` – tutti i calcoli
- `src/lib/advisor.ts` – il ragionamento del consulente, senza AI
- `src/lib/ai.ts`, `aiContext.ts`, `aiTools.ts`, `aiVerify.ts`, `assistant.ts` – collegamento, cosa sa e cosa può fare l'AI, controllo delle cifre
- `src/lib/db.ts` – struttura dei dati sul telefono
- `src/lib/sync.ts` – sincronizzazione cifrata tra dispositivi
- `src/lib/groups.ts` – gruppi di spese condivise
- `src/lib/crypto.ts` – cifratura (codici, AES, password)
- `src/lib/markets.ts` – prezzi degli investimenti
- `src/lib/insights.ts` – segnali oggettivi sui conti
- `worker/index.ts` – il piccolo server (sincronizzazione, gruppi e prezzi)

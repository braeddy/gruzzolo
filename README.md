# AuraGruzzolo

Il tuo mese in chiaro: quanto puoi spendere, quanto hai speso, quanto resta. Con le spese divise tra amici. Si installa sull'iPhone come app (PWA) e si usa anche dal PC. Costo zero: gira sul piano gratuito di Cloudflare e l'AI (scontrini, commenti, proposta di budget) usa una chiave gratuita che ognuno incolla nelle impostazioni.

## Cosa fa

- **Il mese**: quanto hai speso rispetto al budget (quello che scegli tu o quello consigliato: le entrate meno la quota da mettere da parte), le spese fisse ancora da pagare, quanto resta e come finisci il mese a questo ritmo. Si può tornare ai mesi passati
- **Movimenti**: inserimento con frase libera ("pizza 12 € ieri") o foto dello scontrino, si trascinano a sinistra per eliminarli (con Annulla), ricorrenti automatici, grafici per categoria
- **Gruppi**: spese divise con amici e famiglia in parti uguali, a cifre, in percentuale o a quote, aggiornate in tempo reale su tutti i telefoni, con «chi deve a chi», invito con un link e promemoria
- **AI, se la colleghi**: legge gli scontrini, capisce le frasi più complicate, commenta la chiusura del mese e ogni spesa, propone il budget
- **Gestisci il mese**: budget scritto a mano o proposto dall'app o dall'AI partendo dalle entrate, spese fisse con frequenze libere, salvadanai e fondo emergenza, a portata di mano nel riquadro del mese
- **Metodi di risparmio** (50/30/20, buste, paga prima te stesso) con i loro grafici mese per mese
- **Sincronizzazione** cifrata tra telefono e PC con un codice, senza account
- **Per tutti**: testo ingrandibile, tema chiaro e scuro, parole difficili spiegate toccandole, blocco con Face ID, backup con password

## Per iniziare

Se hai appena ricevuto il progetto:

1. Installa [Node.js](https://nodejs.org) (la versione LTS) e [Git](https://git-scm.com).
2. Apri un terminale nella cartella del progetto e scrivi `npm install`: scarica le librerie, la prima volta ci vuole qualche minuto. Se npm avvisa che gli script di installazione di `esbuild` e `workerd` sono bloccati, va bene così: per provare e pubblicare l'app non servono.
3. `npm run dev` apre l'app sul PC per provarla: l'indirizzo compare nel terminale.
4. `npm run prove` fa le prove automatiche dei calcoli. Prima di pubblicare devono passare, insieme a `npm run build`.

Le decisioni prese finora (cosa fa l'app, cosa non deve fare e perché) sono in `CLAUDE.md`. Se lavori con Claude Code, aprendo questa cartella le legge da solo.

## Pubblicarla sul tuo account

Tutto con il piano gratuito di Cloudflare:

1. Crea un account su [cloudflare.com](https://dash.cloudflare.com/sign-up) e scegli il tuo sottodominio `workers.dev`.
2. `npx wrangler login` collega questo PC al tuo account.
3. `npx wrangler d1 create gruzzolo` crea il database: copia il `database_id` che ti mostra dentro `wrangler.jsonc`.
4. `npx wrangler d1 migrations apply gruzzolo --remote` crea le tabelle.
   Per gli allegati delle spese dei gruppi: `npx wrangler kv namespace create FILES` crea lo spazio (Workers KV, 1 GB gratis); copia l'`id` che ti mostra dentro `wrangler.jsonc` (`kv_namespaces`).
   Per i promemoria la sera: crea una coppia di chiavi VAPID, scrivi la pubblica in `wrangler.jsonc` (`VAPID_PUBLIC`) e in `src/lib/push.ts`, e salva la privata (in formato JWK) con `npx wrangler secret put VAPID_PRIVATE_JWK`.
5. `npm run pubblica` mette l'app online su `https://gruzzolo.<il-tuo-sottodominio>.workers.dev`.
6. Scrivi lo stesso indirizzo in cima a `vite.config.ts`: serve a sincronizzazione e gruppi quando provi l'app sul PC.

Sull'iPhone si apre l'indirizzo con Safari e si sceglie «Aggiungi alla schermata Home».

### Statistiche (facoltative)

L'app conta da sola, in modo anonimo, quanti dispositivi la usano (tabella `usage`). Per vedere i numeri nell'app scegli una chiave lunga e salvala con `npx wrangler secret put STATS_KEY`, poi apri una volta `https://<il-tuo-indirizzo>/impostazioni/statistiche#chiave=LA-TUA-CHIAVE` sul telefono: la pagina compare nel Profilo, sotto «Per chi gestisce l'app».

## Chi la usava già

I dati stanno sui telefoni e sono legati all'indirizzo dell'app: a un indirizzo nuovo l'app parte vuota. Per portarli basta il backup: Impostazioni → Backup nell'app vecchia, poi «Ripristina un backup» in quella nuova. Si può spostare anche il database del server (sincronizzazione e gruppi, cifrati: il server non li può leggere), ma va fatto insieme a chi ha l'account vecchio.

## Comandi

| Comando | A cosa serve |
|---|---|
| `npm run dev` | app in sviluppo, si aggiorna a ogni modifica |
| `npm run prove` | prove automatiche dei calcoli |
| `npm run build` | controlla il codice e prepara in `dist/` la versione da pubblicare |
| `npm run icone` | rigenera le icone PNG da `public/logo.svg` e `public/logo-maskable.svg` |
| `npm run widget` | rifà `widget/AuraGruzzolo.js`, il widget per l'app Scriptable |
| `npm run pubblica` | prepara l'app e la pubblica su Cloudflare (anche il server in `worker/`) |

## Dove sta cosa

- `src/pages/` – le schermate (`settings/` per le impostazioni)
- `src/components/` – pezzi riutilizzabili (barra, grafici, riquadri); in `icons.ts` la gerarchia delle icone
- `src/lib/finance.ts` – tutti i calcoli: `monthFlow` è il mese (entrate, uscite, cosa deve ancora uscire), `monthSpending` lo stesso mese misurato sul budget
- `src/lib/budgetPlan.ts` – la proposta di budget, partendo dalle entrate
- `src/lib/advisor.ts` – la prossima mossa, senza AI
- `src/lib/ai.ts`, `aiContext.ts`, `aiVerify.ts`, `assistant.ts` – collegamento, cosa sa l'AI, controllo delle cifre, le richieste
- `src/lib/db.ts` – struttura dei dati sul telefono
- `src/lib/sync.ts` – sincronizzazione cifrata tra dispositivi
- `src/lib/groups.ts` – gruppi di spese condivise
- `src/lib/crypto.ts` – cifratura (codici, AES, password)
- `src/lib/insights.ts` – segnali oggettivi sui conti
- `src/widget/` – il widget per la schermata Home dell'iPhone (app Scriptable); il file da incollare è `widget/AuraGruzzolo.js`
- `src/lib/prove/` – le prove automatiche
- `worker/index.ts` – il piccolo server (sincronizzazione e gruppi)

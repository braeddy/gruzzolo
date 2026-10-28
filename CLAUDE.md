# Gruzzolo – note per lo sviluppo

PWA di finanza personale con consulente AI (React + TypeScript + Vite, Tailwind 4, Dexie/IndexedDB) più un piccolo server Cloudflare Worker (`worker/index.ts`). La usano l'utente e i suoi amici, su iPhone e anche dal PC. Chi la commissiona è alle prime armi: Claude scrive tutto il codice e spiega in italiano semplice.

## Vincoli decisi con l'utente

- **Costo zero**: solo piani gratuiti (Cloudflare Workers + D1), niente AI a pagamento. Ogni persona usa la propria chiave gratuita (Google Gemini o Groq) incollata nelle impostazioni.
- **Tutto manuale**: nessun collegamento a banche o broker. L'inserimento deve essere velocissimo (frase libera, foto dello scontrino, ricorrenti automatici).
- **Dati sui dispositivi** (IndexedDB). Sincronizzazione facoltativa tra dispositivi senza account (`src/lib/sync.ts`): codice di 32 caratteri → id, password e chiave AES; il server (tabella D1 `vaults`) conserva solo una copia cifrata e compressa. Unione record per record con campo `_u` (ultima modifica) e lapidi (`tombstones`) per le eliminazioni; gli hook Dexie li scrivono da soli. `local` = tabella mai sincronizzata (stato della sincronizzazione). Backup JSON resta (`src/lib/backup.ts`).
- **Prezzi degli investimenti**: Yahoo Finance tramite il worker (`/api/quote`, `/api/history`, `/api/search`), ~15 min di ritardo, conversione in euro. Un investimento con `symbol` + `quantity` ha il valore = quote × prezzo, aggiornato da `refreshHoldingPrices` (`src/lib/markets.ts`).
- **Gruppi di spese condivise** (stile Splitwise, `src/lib/groups.ts`): codice di 24 caratteri per gruppo, ogni spesa/pagamento/persona è un record cifrato separato sul server (tabelle D1 `group_vaults`, `group_records` con `seq` crescente); con la pagina aperta le novità si scaricano ogni 3 s (15 s se inattivi), altrimenti ogni minuto. La tua parte diventa un tuo movimento (`mirrorGroup`, id `g-<gruppo>-...`, sola lettura) su un conto di tipo `gruppo` creato dall'app, il cui saldo = quanto ti devono/devi. I conti `gruppo` non compaiono nelle liste dei conti. Chi è invitato può usare i gruppi anche prima di configurare il resto (`Gate` in `App.tsx`).
- **Semplice e accessibile a tutte le età** (richiesta esplicita dell'utente): niente doppioni (ogni cosa in un posto solo), Home essenziale (`defaultWidgets`), testi di almeno 14px e normalmente 16px, pulsanti alti almeno 44px, grigio scuro ad alto contrasto, parole semplici; le parole tecniche si spiegano toccandole (`Term` + `glossary`). Misure in `rem` (mai `text-[Npx]`) così l'opzione «Grandezza del testo» (`src/lib/textSize.ts`: piccolo, normale, grande, molto grande) cambia tutto; fanno eccezione solo le scritte della barra in basso.
- **Stile cruscotto** (l'utente NON vuole lo stile Instagram): sfondo grigio chiaro `canvas`, riquadri bianchi (`Widget`, `Card`), verde `brand` per pulsanti principali e selezioni. Telefono: barra in basso con 5 sezioni con nome (Home, Movimenti, Gruppi, Consulente, Patrimonio) + pulsante «Aggiungi»; computer: barra laterale (`Shell.tsx`). Patrimonio = Risparmi + Investimenti (`WealthPage`).
- **Privacy**: all'AI non vanno nome e lavoro (`snapshot`); backup protetto da password (PBKDF2 + AES, `src/lib/backup.ts`); pagina «Dove finiscono i tuoi dati» (`PrivacyPage`). Cifratura comune in `src/lib/crypto.ts`.
- Solo italiano per ora (testi scritti direttamente nei componenti).

## Regole del codice

- Importi sempre in **centesimi interi**; date come stringhe `AAAA-MM-GG` locali (`src/lib/dates.ts`). Formattazione con `eur()` di `src/lib/money.ts`.
- Tutti i calcoli finanziari stanno in `src/lib/finance.ts` e sono deterministici. L'AI riceve i risultati (`snapshot()` in `src/lib/assistant.ts`) e li commenta: non deve mai calcolare o inventare cifre da sola.
- Segnali oggettivi (`src/lib/insights.ts`): controlli fissi sui numeri, mostrati in Home/Consulente e passati all'AI nel check-up. `txContext` = confronti su un singolo movimento.
- Riquadro verde della Home (`SummaryWidget`): in grande il **patrimonio**, sotto la barra del **budget del mese** (verde; oltre il limite piena e rossa, cifra usata in rosso chiaro e massimo in bianco). L'utente NON vuole un "quanto puoi spendere" in grande: sembrava tutto il conto.
- «Quanto puoi spendere» (`safeToSpend`, usato da «Posso permettermelo?», segnali e AI) arriva fino al giorno prima della prossima entrata ricorrente (o a fine mese) e **non** conta le entrate future.
- Il verdetto di «Posso permettermelo?» è in `affordability()`; l'AI lo spiega (`adviseOnPurchase`). Ogni verdetto viene salvato in `decisions`, le scelte dell'utente diventano `memories`.
- Movimenti programmati: frequenze predefinite (ogni giorno, settimana, 2 settimane, mese, 2/3/6 mesi, anno) o `personalizzata` (`every` + `unit`); la regola è sempre `frequencyStep()` in `labels.ts`, usata da `nextOccurrence` e `monthlyEquivalent`. `anchorDay` fa tornare al giorno scelto nei mesi lunghi (31 → 30 nov → 31 dic). «Dopo N volte» diventa una `endDate`.
- Budget: **un solo budget del mese generale** (`settings.monthlyBudget`, null = non impostato) è quello che conta (barra in Home, segnali, AI). I budget per categoria (`budgets`) sono facoltativi e valgono solo per le loro voci (non fanno il totale; con il metodo delle buste sono le buste, `envelopeTotals`). Le proposte impostano il budget generale e, solo se l'utente lo sceglie, anche i limiti per categoria. `migrateMonthlyBudget` (una volta) trasforma in budget generale la somma delle categorie di chi veniva dalla versione precedente. La proposta automatica è in `src/lib/budgetPlan.ts` (spese fisse intoccabili, necessità ≈ solito, desideri ridotti per lasciare il risparmio del metodo/obiettivi); quella dell'AI (`proposeBudgetsWithAi`) parte da quella e viene sempre ricontrollata (categorie vere, mai sotto la parte fissa). L'utente rivede e applica.
- Metodi di risparmio: ognuno ha i suoi grafici (`src/components/MethodCharts.tsx`, pagina Impostazioni → Metodo): 50/30/20 colonne impilate con linee 50%/80%, buste a barre con «dove dovresti essere oggi» (le spese fisse non contano come spesa veloce), paga prima te stesso (`settings.payFirstPct`, `monthSaved`), nessun metodo = tasso di risparmio.
- Scritture su più tabelle passano da `src/lib/ops.ts` (es. un investimento cambia anche il valore del titolo). I ricorrenti si registrano da soli all'avvio e al rientro nell'app (`runRecurring`) con id fisso `r-<ricorrente>-<data>`, così due dispositivi sincronizzati non creano doppioni (stessa idea per valutazioni e categorie iniziali).
- Strumenti dell'AI (tool calling formato OpenAI, uguale per Gemini e Groq) in `tools`/`runTool` di `assistant.ts`. Il messaggio dell'assistente con `tool_calls` va rimandato così com'è (Gemini ci mette dati necessari).
- Grafici fatti a mano in `src/components/charts.tsx`: colori categorici in ordine fisso (`series`), testi mai del colore della serie.
- `localStorage` solo per comodità e sempre tramite `src/lib/storage.ts`.
- iPhone: safe area (`pt-safe`, `pb-safe`), campi di testo da almeno 16px, funzionamento da app installata. «Tira giù per aggiornare» in tutte le sezioni (`PullToRefresh` in `Shell.tsx` → `refreshAll`: prezzi, sincronizzazione, gruppi, ricorrenti); in Investimenti anche il pulsante «Aggiorna» con l'ora dell'ultimo aggiornamento (`usePricesUpdatedAt`).

## Prove in locale

`npm run dev` (oppure la configurazione `gruzzolo` di `.claude/launch.json`, porta 5174). Le chiamate `/api` vanno al worker già pubblicato (proxy in `vite.config.ts`): dopo modifiche a `worker/index.ts` serve `npm run pubblica`. Nella console del browser si possono importare i moduli (`await import('/src/lib/ops.ts')`) per inserire dati di prova; ricordarsi di cancellarli (`indexedDB.deleteDatabase('gruzzolo')`).

## Pubblicazione

`npm run pubblica` → Cloudflare Workers (`wrangler.jsonc`): file statici + worker per `/api/*` + database D1 `gruzzolo` (tabelle in `migrations/`, si applicano con `npx wrangler d1 migrations apply gruzzolo --remote`). Stesso account di Tappa.

## Verifica

`npm run build` deve passare senza errori prima di considerare finita una modifica.

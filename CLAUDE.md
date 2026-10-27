# Gruzzolo – note per lo sviluppo

PWA di finanza personale con consulente AI (React + TypeScript + Vite, Tailwind 4, Dexie/IndexedDB). La usano l'utente e i suoi amici, su iPhone. Chi la commissiona è alle prime armi: Claude scrive tutto il codice e spiega in italiano semplice.

## Vincoli decisi con l'utente

- **Costo zero**: niente server, niente database online, niente AI a pagamento. Ogni persona usa la propria chiave gratuita (Google Gemini o Groq) incollata nelle impostazioni.
- **Tutto manuale**: nessun collegamento a banche o broker. L'inserimento deve essere velocissimo (frase libera, foto dello scontrino, ricorrenti automatici).
- **Dati solo sul telefono** (IndexedDB). Backup = file JSON esportato/importato (`src/lib/backup.ts`). Chiave AI e blocco Face ID non finiscono nel backup.
- **Stile come Instagram** (simile ma non identico): bianco, barra in basso flottante con sole icone, profilo con cerchio + numeri + "in evidenza" + griglia, salvadanai come "storie" con anello sfumato, chat come i DM, impostazioni a righe con freccia. Pulsanti neri, verde (`brand`) solo nei dettagli.
- Solo italiano per ora (testi scritti direttamente nei componenti).

## Regole del codice

- Importi sempre in **centesimi interi**; date come stringhe `AAAA-MM-GG` locali (`src/lib/dates.ts`). Formattazione con `eur()` di `src/lib/money.ts`.
- Tutti i calcoli finanziari stanno in `src/lib/finance.ts` e sono deterministici. L'AI riceve i risultati (`snapshot()` in `src/lib/assistant.ts`) e li commenta: non deve mai calcolare o inventare cifre da sola.
- «Puoi ancora spendere» (`safeToSpend`) arriva fino al giorno prima della prossima entrata ricorrente (o a fine mese) e **non** conta le entrate future.
- Il verdetto di «Posso permettermelo?» è in `affordability()`; l'AI lo spiega (`adviseOnPurchase`). Ogni verdetto viene salvato in `decisions`, le scelte dell'utente diventano `memories`.
- Scritture su più tabelle passano da `src/lib/ops.ts` (es. un investimento cambia anche il valore del titolo). I ricorrenti si registrano da soli all'avvio e al rientro nell'app (`runRecurring`).
- Strumenti dell'AI (tool calling formato OpenAI, uguale per Gemini e Groq) in `tools`/`runTool` di `assistant.ts`. Il messaggio dell'assistente con `tool_calls` va rimandato così com'è (Gemini ci mette dati necessari).
- Grafici fatti a mano in `src/components/charts.tsx`: colori categorici in ordine fisso (`series`), testi mai del colore della serie.
- `localStorage` solo per comodità e sempre tramite `src/lib/storage.ts`.
- iPhone: safe area (`pt-safe`, `pb-safe`), campi di testo da almeno 16px, funzionamento da app installata.

## Prove in locale

`npm run dev` (oppure la configurazione `gruzzolo` di `.claude/launch.json`, porta 5174). Nella console del browser si possono importare i moduli (`await import('/src/lib/ops.ts')`) per inserire dati di prova; ricordarsi di cancellarli (`indexedDB.deleteDatabase('gruzzolo')`).

## Pubblicazione

`npm run pubblica` → Cloudflare Workers con soli file statici (`wrangler.jsonc`), stesso account di Tappa.

## Verifica

`npm run build` deve passare senza errori prima di considerare finita una modifica.

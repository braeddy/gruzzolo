# Gruzzolo

Il tuo consulente per spese, risparmi e investimenti, da installare sull'iPhone come app (PWA). Gratis, senza account: i dati restano sul telefono.

## Cosa fa

- **Home**: quanto puoi ancora spendere fino al prossimo stipendio, salvadanai come "storie", metodo di risparmio, scadenze in arrivo
- **Posso permettermelo?**: verdetto franco (Sì / Sì, ma / Aspetta / No) calcolato sui tuoi numeri, spiegato dall'AI
- **Chat AI**: chiedi qualsiasi cosa; registra spese che racconti, ricorda le cose importanti, simula investimenti
- **Movimenti**: inserimento con frase libera ("pizza 12 € ieri") o foto dello scontrino, ricorrenti automatici, analisi per categoria
- **Investimenti**: ETF, azioni, BTP, crypto, conti deposito, fondo pensione, PAC
- **Profilo**: patrimonio, conti, obiettivi, proiezione a 12 mesi
- Budget, metodo 50/30/20, buste, "paga prima te stesso", fondo emergenza, blocco con Face ID, backup

## Comandi

| Comando | A cosa serve |
|---|---|
| `npm run dev` | app in sviluppo, si aggiorna a ogni modifica |
| `npm run build` | controlla il codice e prepara in `dist/` la versione da pubblicare |
| `npm run icone` | rigenera le icone PNG da `public/logo.svg` e `public/logo-maskable.svg` |
| `npm run pubblica` | prepara l'app e la pubblica su Cloudflare |

## Dove sta cosa

- `src/pages/` – le schermate (`settings/` per le impostazioni)
- `src/components/` – pezzi riutilizzabili (barra, grafici, storie)
- `src/lib/finance.ts` – tutti i calcoli
- `src/lib/assistant.ts` – cosa sa e cosa può fare l'AI
- `src/lib/db.ts` – struttura dei dati sul telefono

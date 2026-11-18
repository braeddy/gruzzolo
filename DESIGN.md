---
name: Gruzzolo
description: Il mese sotto controllo, in vetro come iOS 26 e con contenuti pieni e calmi.
colors:
  brand: "#00855a"
  brand-strong: "#006f4b"
  brand-ink: "#006a46"
  brand-light: "#34e0a3"
  brand-soft: "#dcf4e9"
  canvas: "#eef2ef"
  card: "#ffffff"
  field: "#ffffff"
  ink: "#12201a"
  muted: "#4a5751"
  line: "#e6e9e5"
  fill: "#eef1ed"
  fill-strong: "#dfe4df"
  thumb: "#ffffff"
  in: "#2a78d6"
  in-ink: "#1c5aa8"
  in-soft: "#e7f0fb"
  out: "#eb6834"
  out-ink: "#b3401e"
  out-soft: "#fcece6"
  saved: "#1baf7a"
  saved-ink: "#0a6b4c"
  saved-soft: "#dcf4e9"
  friends: "#6250d6"
  friends-ink: "#4f3db8"
  friends-soft: "#efebfb"
  hero: "#142a21"
  hero-out: "#ff7a45"
  hero-saved: "#3ee0a5"
  poster: "#231c50"
  good: "#0ca30c"
  good-ink: "#006300"
  warn: "#fab219"
  warn-ink: "#8a5a00"
  bad: "#d03b3b"
  bad-ink: "#a32020"
typography:
  hero-figure:
    fontFamily: "ui-rounded, SF Pro Rounded, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "min(3.75rem, 15vw)"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.035em"
    fontFeature: "tnum"
  display:
    fontFamily: "ui-rounded, SF Pro Rounded, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "ui-rounded, SF Pro Rounded, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "ui-rounded, SF Pro Rounded, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
  body:
    fontFamily: "ui-rounded, SF Pro Rounded, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  detail:
    fontFamily: "ui-rounded, SF Pro Rounded, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  tab-label:
    fontFamily: "ui-rounded, SF Pro Rounded, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "-0.01em"
rounded:
  field: "1rem"
  card: "1.5rem"
  object: "2rem"
  pill: "9999px"
spacing:
  gutter: "1rem"
  card: "1rem"
  hero: "1.25rem"
  section: "1.5rem"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "0.5rem 1.5rem"
    height: "3.25rem"
  button-primary-sm:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "0.375rem 1rem"
    height: "2.75rem"
  button-secondary:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0.5rem 1.5rem"
    height: "3.25rem"
  button-danger:
    backgroundColor: "{colors.bad-soft}"
    textColor: "{colors.bad-ink}"
    rounded: "{rounded.pill}"
    height: "3.25rem"
  icon-button-glass:
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    size: "2.75rem"
  chip:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 1rem"
    height: "2.75rem"
  chip-selected:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    height: "2.75rem"
  input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "0 1rem"
    height: "3rem"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "{spacing.card}"
  month-hero:
    backgroundColor: "{colors.hero}"
    textColor: "{colors.card}"
    rounded: "{rounded.object}"
    padding: "{spacing.hero}"
  tab-bar:
    rounded: "{rounded.pill}"
    height: "64px"
  add-button:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    size: "64px"
---

# Design System: Gruzzolo

## Overview

**Creative North Star: "Il vetro sopra il foglio"**

Gruzzolo segue Liquid Glass come lo usa Apple in iOS 26: i contenuti sono fogli pieni, bianchi e calmi, appoggiati su uno sfondo con una sfumatura tenue (verde menta in alto a sinistra, azzurro in alto a destra, neutro in basso, fermo mentre si scorre). Sopra i contenuti galleggiano solo i comandi: la capsula delle sezioni, il cerchio verde «Aggiungi», i pulsanti tondi in alto, «Annulla». Quelli sono di vetro e lasciano intravedere la sfumatura.

In cima alla pagina del mese c'è un solo oggetto scuro, il riquadro del mese, con una luce dentro: lì si legge in un'occhiata quanto hai speso sul budget. Tutto il resto è chiaro, piatto, senza bordi né ombre. Premium vuol dire curato e calmo, non decorato: niente «glassmorphism» su tutto e niente cruscotto grigio a riquadri.

Safari non sa fare la vera rifrazione della lente di Apple: qui il vetro è sfocatura + saturazione + un riflesso sul bordo superiore + un'ombra morbida. Basta questo; non si simula la lente con trucchi.

**Key Characteristics:**
- Vetro solo sullo strato che galleggia; contenuti pieni.
- Un oggetto scuro per schermata (il riquadro del mese, o quello viola del gruppo).
- Verde brand per azioni principali e selezioni; colori dei soldi fissi.
- Tutto in pillole e angoli morbidi concentrici.
- Movimento a molla leggera; fermo con «Riduci movimento».
- Il vetro diventa pieno con «Riduci trasparenza», «Aumenta contrasto» o l'interruttore «Effetto vetro».

## Colors

Una base neutra verde-grigia molto chiara, un verde brand deciso per agire, e quattro colori che hanno sempre lo stesso significato per i soldi.

### Primary
- **Verde Gruzzolo** (brand): pulsanti principali, «Aggiungi», «Salva», chip e interruttori accesi, pagina attiva. Con il testo bianco sta sempre almeno a 4,5:1. Come vetro colorato (`glass-tint`) va da un verde più chiaro in alto a uno più scuro in basso.
- **Verde inchiostro** (brand-ink): testi e link verdi su fondo chiaro, contorno del fuoco da tastiera. Nel tema scuro diventa un verde chiaro.
- **Verde tenue** (brand-soft): sfondo di avvisi e piastrine «brand», fondo della barra `Meter`.

### Secondary: il linguaggio dei soldi
Ogni colore ha tre toni: pieno per barre e pallini, `-ink` per il testo, `-soft` per gli sfondi.
- **Azzurro** (in): entrate.
- **Arancione** (out): uscite. Nel riquadro scuro diventa **Arancione brace** (hero-out), il liquido della barra del budget.
- **Verde acqua** (saved): soldi messi da parte; **hero-saved** nel riquadro scuro.
- **Viola** (friends): amici e gruppi; il riquadro dei gruppi è **Notte viola** (poster).

### Tertiary: stati
- **good / warn / bad** con i loro `-ink` e `-soft`: solo insieme a icona e parola, mai il colore da solo.

### Neutral
- **Sfondo** (canvas): il colore sotto la sfumatura e il fondo dei fogli che salgono.
- **Scheda** (card): ogni riquadro di contenuto. **Campo** (field): fondo dei campi.
- **Inchiostro** (ink): testo. **Grigio leggibile** (muted): testo secondario, 7:1 sul bianco.
- **Linea** (line): separatori tra le righe e bordo dei campi. **Riempimento** (fill, fill-strong): pulsanti secondari, interruttori spenti. **Pillola** (thumb): la pillola che scivola nei selettori.
- **Riquadro del mese** (hero): verde quasi nero, scuro anche di giorno; lì il bianco vero va bene.

### Named Rules
**La regola dei colori che non cambiano.** Azzurro entrate, arancione uscite, verde acqua da parte, viola amici, verde brand azioni: ovunque, nel tema chiaro e scuro. Verde e rosso non si usano per entrate e uscite (non passano il controllo per il daltonismo).

**La regola dei nomi, non dei valori.** Nei componenti solo i nomi (`bg-card`, `text-muted`, `bg-out-soft`): il tema scuro ridefinisce i valori sotto `data-tema="scuro"`. Niente `bg-white` né colori Tailwind fissi, tranne il bianco dentro il riquadro scuro.

## Typography

**Font:** San Francisco arrotondato (`ui-rounded`), altrove il sans del sistema. Un solo carattere.

**Character:** morbido e amichevole, pesi forti per i numeri, cifre tabellari negli importi così si incolonnano.

### Hierarchy
- **Cifra del mese** (800, fino a 3.75rem, interlinea 0.95, -0.035em): solo «Hai speso» nel riquadro scuro.
- **Titolo grande** (800, 2.125rem, -0.025em): il titolo delle quattro sezioni, sotto la barra; scorrendo si rimpicciolisce al centro della barra.
- **Titolo di sezione** (700, 1.125rem): fuori dal riquadro, sullo sfondo.
- **Titolo della barra** (600, 1.0625rem): sottopagine e fogli, al centro.
- **Testo** (400, 1rem): il normale. **Dettaglio** (0.875rem, muted): il minimo per righe secondarie.
- **Etichette della barra in basso** (600, 11px): l'unica misura in px, così la capsula resta uguale con il testo grande.

### Named Rules
**La regola del rem.** Tutte le misure di testo in rem, perché «Grandezza del testo» deve cambiare tutto; l'eccezione sono solo la barra in basso e il suo pallino delle novità.

## Layout

Telefono: una colonna con margini di 1rem, larga al massimo 42rem per i moduli e 72rem per i cruscotti; sezioni distanziate di 1.5rem. In alto una barra senza fondo con i pulsanti tondi; il velo che sfuma i contenuti sotto compare solo quando la pagina è scorsa (in cima si vede la sfumatura intera). In basso la capsula delle sezioni staccata dai bordi e, a destra, il cerchio «Aggiungi»: sopra la linea Home dell'iPhone (`--tabbar-bottom`), con un velo che sfuma i contenuti che ci passano sotto. Safe area sempre rispettata.

Computer (da 64rem): pannello laterale di vetro che galleggia a sinistra (15rem, staccato di 0.75rem dai bordi), con «Aggiungi» in cima, le sezioni e «Gestisci il mese»; niente capsula in basso.

Fogli: «Aggiungi» e i moduli di modifica salgono dal basso sopra la pagina di prima, che resta ferma dov'era. Sul telefono il foglio è pieno (colore canvas) e quasi alto quanto lo schermo, come in iOS 26: sotto c'è un modulo da leggere, quindi niente vetro. Sul computer è un riquadro al centro, largo al massimo 42rem.

## Elevation & Depth

Due piani. Il piano dei contenuti è piatto: schede piene, niente ombre, niente bordi. Il piano che galleggia è di vetro e ha la sua ombra morbida. Il riquadro scuro è un oggetto con una luce interna (due bagliori radiali, verde e azzurro; viola e rosa nei gruppi) e un filo di luce sul bordo alto.

### Shadow Vocabulary
- **Vetro** (`inset 0 1px 0` riflesso in alto, `inset 0 0 0 1px` bordo chiaro, `0 0 0 0.5px` filo scuro, `0 12px 32px -12px rgba(14,40,30,.28), 0 2px 8px -2px rgba(14,40,30,.08)`): barre, pulsanti tondi, pannello laterale.
- **Vetro verde** (riflesso bianco in alto, filo scuro in basso, `0 10px 22px -10px rgba(0,110,74,.7)`): solo azioni principali.
- **Foglio** (`0 -10px 40px -12px rgba(0,0,0,.3)` con riflesso in alto): il foglio che sale.
- **Pillola dei selettori** (`0 1px 2px rgba(0,0,0,.1), 0 4px 12px -4px rgba(0,0,0,.16)`).

### Named Rules
**La regola del vetro che galleggia.** Il vetro c'è solo su quello che sta sopra i contenuti (barre, pulsanti tondi, capsula, pannello laterale, «Annulla», «Tira giù per aggiornare», la casella della chat). Mai su schede, righe, elenchi o fogli con moduli.

**La regola dell'oggetto scuro.** Un solo blocco scuro per schermata, in cima: il riquadro del mese, o quello viola nei gruppi.

**La regola del vetro che si spegne.** Con «Riduci trasparenza», «Aumenta contrasto», l'interruttore «Effetto vetro» spento o un browser che non sfoca, ogni vetro diventa una superficie piena color scheda con un bordo sottile (netto con «Aumenta contrasto») e il velo diventa lo sfondo pieno. Ogni nuovo vetro deve usare le classi `.glass`, così si spegne da solo.

## Shapes

Angoli morbidi e concentrici come iOS 26: dentro un riquadro l'angolo è più piccolo del suo. Campi e avvisi a 1rem, schede a 1.5rem (24px), riquadro del mese, pannello laterale e fogli a 2rem. Tutto ciò che si tocca è una pillola o un cerchio: pulsanti, chip, selettori, capsula, pulsanti tondi. Piastrine delle icone a 0.625rem, 1rem e 1.5rem secondo la grandezza. Bordi solo sui campi e come separatori tra le righe.

## Components

### Buttons
Pillole morbide che si abbassano un po' alla pressione (scala 0.97, molla).
- **Principale:** vetro verde, testo bianco, alto 3.25rem (2.75rem il piccolo).
- **Secondario:** grigio trasparente sull'inchiostro, testo ink.
- **Pericolo:** fondo rosso tenue, testo rosso scuro.
- **Salva:** uno solo per modulo, pillola di vetro verde in alto a destra nella barra.
- **Pulsante tondo di vetro:** 2.75rem, nella barra in alto (indietro, chiudi «X» nei fogli, mese prima/dopo, impostazioni); scala 0.9 alla pressione.
- **Fuoco:** contorno verde inchiostro di 2.5px staccato di 2px, sempre visibile da tastiera.

### Chips
- **Normale:** grigio trasparente, alto 2.75rem.
- **Scelta:** verde brand pieno con testo bianco. Mai vetro.

### Segmented e interruttori
- **Selettore a segmenti:** pista grigia trasparente, la scelta è una pillola bianca (thumb) che scivola sotto l'opzione con la molla.
- **Interruttore:** come iOS, 51×31px, verde brand acceso, pallino bianco che scivola.

### Cards / Containers
- **Scheda:** bianca piena, 24px, margine interno 1rem, nessuna ombra e nessun bordo. Il titolo sta fuori, sullo sfondo.
- **Elenco:** righe alte almeno 3.5rem separate da una linea, dentro una scheda; icona o emoji senza piastrina.

### Inputs / Fields
- **Stile:** alti 3rem, angolo 1rem, bordo linea, fondo campo, testo 1rem (sull'iPhone così non ingrandisce).
- **Fuoco:** bordo verde e alone verde leggero.

### Navigation
- **Capsula delle sezioni (telefono):** vetro coprente, alta 64px, quattro sezioni con icona e nome; sotto la sezione attiva una goccia più chiara che scivola con la molla, la voce attiva in verde inchiostro e tratto più spesso.
- **Aggiungi:** cerchio di vetro verde da 64px, staccato a destra della capsula, sotto il pollice.
- **Pannello laterale (computer):** vetro, voci a pillola alte 3rem, attiva con un velo grigio e testo verde.

### Riquadro del mese (firma)
Oggetto scuro con luce interna, angolo 2rem. «Hai speso» con la cifra enorme, sotto «su X di budget» e la barra del budget: un tubo di vetro incassato (ombra interna) che all'apertura si riempie da sinistra di liquido arancione lucido con una molla (`fill-in`, 1s); le spese fisse da pagare sono lo stesso arancione più trasparente. Poi «Restano», le entrate e «Messi da parte». Ogni riga si tocca.

### «Annulla»
Pillola di vetro coprente sopra la capsula, entra con un piccolo salto; il pulsante «Annulla» in verde inchiostro.

## Do's and Don'ts

### Do:
- **Do** mettere i contenuti in schede piene (`bg-card`, 24px) sullo sfondo con la sfumatura.
- **Do** usare le classi `.glass`, `.glass-strong` e `.glass-tint` per tutto quello che galleggia, così il vetro si spegne da solo quando serve.
- **Do** usare il verde brand per azioni principali e selezioni, e `glass-tint` solo per le azioni.
- **Do** tenere testi normalmente a 1rem (minimo 0.875rem) e tutto ciò che si tocca alto almeno 2.75rem (44px).
- **Do** usare la molla (`--ease-spring`) per pressioni e cose che scivolano, l'uscita morbida (`--ease-soft`) per veli e fogli; con «Riduci movimento» tutto arriva subito alla fine.
- **Do** aprire modifica e inserimento in un foglio che sale, con la «X» a sinistra e «Salva» a destra.

### Don't:
- **Don't** mettere il vetro su schede, righe, elenchi, moduli o chip scelti.
- **Don't** aggiungere un secondo blocco scuro nella stessa schermata.
- **Don't** usare colori fissi o colori Tailwind nei componenti, né cambiare il significato dei colori dei soldi.
- **Don't** usare misure `text-[Npx]` fuori dalla barra in basso.
- **Don't** aggiungere bordi o ombre alle schede di contenuto.
- **Don't** imitare la rifrazione della lente di Apple: vetro = sfocatura, saturazione, riflesso in alto, ombra morbida.

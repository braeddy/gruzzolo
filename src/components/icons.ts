import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Compass,
  Wallet,
  Lightbulb,
  Scale,
  ChartColumn,
  ChartNoAxesColumn,
  PiggyBank,
  Plus,
  ReceiptText,
  Repeat,
  ScanText,
  Camera,
  Paperclip,
  Target,
  TrendingUp,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'

// Una cosa, un'icona: la stessa ovunque compaia. Se un'icona cambia, si cambia qui.
//
// Gerarchia, dalla più importante:
//  1. Aggiungi: il cerchio verde a destra della barra in basso, l'unico pulsante sempre a portata di pollice.
//  2. Le tre sezioni nella barra: Mese, Movimenti, Gruppi. Icona + nome, mai solo icona.
//  3. Le righe degli elenchi: emoji della categoria o icona semplice, senza piastrina.
//  4. Le azioni secondarie (impostazioni, correggi): icona semplice in grigio.
// I titoli delle sezioni non hanno icona: bastano le parole.

export const icons = {
  // sezioni
  mese: CalendarDays,
  movimenti: ReceiptText,
  gruppi: UsersRound,
  aggiungi: Plus,
  // tu: profilo e impostazioni (il tasto in alto a destra mostra la tua foto o l'iniziale; questa è la sagoma di riserva)
  profilo: UserRound,
  // il linguaggio dei soldi
  entrate: ArrowDownLeft,
  uscite: ArrowUpRight,
  sposta: ArrowLeftRight,
  // lo scontrino da far leggere all'AI: foto, immagine o PDF
  scontrino: ScanText,
  // foto profilo e foto del gruppo
  foto: Camera,
  // allegati delle spese dei gruppi (scontrino, bolletta)
  allegato: Paperclip,
  // la gestione del mese
  budget: Target,
  fisse: Repeat,
  salvadanai: PiggyBank,
  investimenti: TrendingUp,
  scadenze: CalendarClock,
  categorie: ChartNoAxesColumn,
  andamento: ChartColumn,
  chiusura: CalendarCheck,
  // i riquadri da aggiungere alla pagina del mese
  segnali: Lightbulb,
  mossa: Compass,
  metodo: Scale,
  conti: Wallet,
} satisfies Record<string, LucideIcon>

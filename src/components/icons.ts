import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Brain,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ChartNoAxesColumn,
  ClipboardCheck,
  Compass,
  HandCoins,
  MessageCircle,
  PiggyBank,
  Plus,
  ReceiptText,
  Repeat,
  Scale,
  Scissors,
  Settings,
  Sparkles,
  Target,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'

// Una cosa, un'icona: la stessa ovunque compaia. Se un'icona cambia, si cambia qui.
//
// Gerarchia, dalla più importante:
//  1. Aggiungi: il cerchio verde al centro della barra in basso, l'unico pulsante sempre a portata di pollice.
//  2. Le quattro sezioni nella barra: Mese, Movimenti, Gruppi, Consulente. Icona + nome, mai solo icona.
//  3. I titoli dei riquadri: icona in una piastrina colorata (IconTile, misura piccola). Il colore dice di cosa si parla.
//  4. Le righe degli elenchi: emoji della categoria o icona su piastrina neutra.
//  5. Le azioni secondarie (impostazioni, correggi, elimina): icona semplice senza piastrina, in grigio.

export const icons = {
  // sezioni
  mese: CalendarDays,
  movimenti: ReceiptText,
  gruppi: UsersRound,
  consulente: Sparkles,
  aggiungi: Plus,
  impostazioni: Settings,
  // il linguaggio dei soldi
  entrate: ArrowDownLeft,
  uscite: ArrowUpRight,
  sposta: ArrowLeftRight,
  // la gestione del mese
  budget: Target,
  fisse: Repeat,
  salvadanai: PiggyBank,
  debiti: HandCoins,
  scadenze: CalendarClock,
  categorie: ChartNoAxesColumn,
  andamento: ChartColumn,
  chiusura: CalendarCheck,
  // il consulente
  chiedi: MessageCircle,
  posso: Scale,
  mossa: Compass,
  risparmiare: Scissors,
  checkup: ClipboardCheck,
  segnali: Bell,
  memorie: Brain,
} satisfies Record<string, LucideIcon>

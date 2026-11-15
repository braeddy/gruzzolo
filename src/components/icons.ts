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
  ExternalLink,
  HandCoins,
  MessageCircle,
  PiggyBank,
  Plus,
  ReceiptText,
  Repeat,
  Scale,
  ScanText,
  Camera,
  Paperclip,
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
//  3. Le righe degli elenchi: emoji della categoria o icona semplice, senza piastrina.
//  4. Le azioni secondarie (impostazioni, correggi): icona semplice in grigio.
// I titoli delle sezioni non hanno icona: bastano le parole.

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
  debiti: HandCoins,
  scadenze: CalendarClock,
  categorie: ChartNoAxesColumn,
  andamento: ChartColumn,
  chiusura: CalendarCheck,
  // il consulente
  chiedi: MessageCircle,
  // la domanda passa all'app Gemini (si apre fuori da Gruzzolo)
  gemini: ExternalLink,
  posso: Scale,
  mossa: Compass,
  risparmiare: Scissors,
  checkup: ClipboardCheck,
  segnali: Bell,
  memorie: Brain,
} satisfies Record<string, LucideIcon>

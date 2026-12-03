type Props = { className?: string }

// Icona dell'app: una moneta con l'euro, verde acceso sul colore scuro del riquadro del mese (uguale a public/logo.svg)
export function AppIcon({ className }: Props) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="116" fill="#14231d" />
      <circle cx="256" cy="256" r="150" fill="#3ad6a0" />
      <path d="M318 196A86 86 0 1 0 318 316M170 234H274M170 278H274" fill="none" stroke="#14231d" strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// Il nome scritto: minuscolo, molto spesso e compatto, con il punto verde come firma
export function Wordmark({ className = '' }: Props) {
  return (
    <span className={`font-black leading-none tracking-[-0.06em] ${className}`}>
      auragruzzolo<span className="text-brand-ink">.</span>
    </span>
  )
}

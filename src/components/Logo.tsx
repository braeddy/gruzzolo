import { useId } from 'react'

type Props = { className?: string }

// Icona dell'app: moneta con l'euro su sfumatura verde (uguale a public/logo.svg)
export function AppIcon({ className }: Props) {
  const gradientId = `gruzzolo-sfumatura-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--color-brand)' }} />
          <stop offset="1" style={{ stopColor: 'var(--color-brand-light)' }} />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill={`url(#${gradientId})`} />
      <circle cx="256" cy="268" r="132" fill="none" stroke="#fff" strokeWidth={40} />
      <path d="M306 214A74 74 0 1 0 306 322M188 248H272M188 288H272" fill="none" stroke="#fff" strokeWidth={28} strokeLinecap="round" />
      <rect x="196" y="96" width="120" height="30" rx="15" fill="#fff" fillOpacity={0.55} />
    </svg>
  )
}

// Il nome scritto: minuscolo, molto spesso e compatto, con il punto verde come firma
export function Wordmark({ className = '' }: Props) {
  return (
    <span className={`font-black leading-none tracking-[-0.06em] ${className}`}>
      gruzzolo<span className="text-brand">.</span>
    </span>
  )
}

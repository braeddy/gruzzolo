import type { ReactNode } from 'react'

/** anello di avanzamento (salvadanai): si riempie man mano che ti avvicini all'obiettivo */
export function ProgressRing({ progress, size = 72, children }: { progress: number; size?: number; children: ReactNode }) {
  const stroke = Math.max(4, size / 14)
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = Math.min(1, Math.max(0, progress))
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-brand-soft)" strokeWidth={stroke} />
        {p > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--color-brand)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`}
          />
        )}
      </svg>
      <span className="grid place-items-center" style={{ fontSize: size * 0.36 }}>
        {children}
      </span>
    </span>
  )
}

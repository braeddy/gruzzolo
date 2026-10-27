import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Plus } from 'lucide-react'

/** cerchio "storia": l'anello sfumato si riempie man mano che il salvadanaio cresce */
export function ProgressRing({ progress, size = 72, children }: { progress: number; size?: number; children: ReactNode }) {
  const id = `anello-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const stroke = 3.5
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = Math.min(1, Math.max(0, progress))
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2bc48a" />
            <stop offset="0.6" stopColor="#0ea5e9" />
            <stop offset="1" stopColor="#0a7d4f" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e2e2e2" strokeWidth={stroke} />
        {p > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#${id})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`}
          />
        )}
      </svg>
      <span
        className="grid place-items-center rounded-full bg-fill"
        style={{ width: size - stroke * 2 - 6, height: size - stroke * 2 - 6, fontSize: size * 0.38 }}
      >
        {children}
      </span>
    </span>
  )
}

export function StoryLink({ to, label, progress, emoji }: { to: string; label: string; progress: number; emoji: string }) {
  return (
    <Link to={to} className="flex w-[76px] shrink-0 flex-col items-center gap-1 active:opacity-70">
      <ProgressRing progress={progress}>
        <span aria-hidden="true">{emoji}</span>
      </ProgressRing>
      <span className="w-full truncate text-center text-xs">{label}</span>
    </Link>
  )
}

export function NewStoryLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="flex w-[76px] shrink-0 flex-col items-center gap-1 active:opacity-70">
      <span className="grid size-[72px] place-items-center rounded-full border border-line">
        <Plus className="size-7" strokeWidth={1.6} aria-hidden="true" />
      </span>
      <span className="w-full truncate text-center text-xs">{label}</span>
    </Link>
  )
}

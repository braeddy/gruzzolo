import type { Verdict } from '../lib/db'
import { verdicts } from '../lib/labels'

const tones = {
  good: 'bg-good-soft text-good-ink ring-good/30',
  info: 'bg-info-soft text-info-ink ring-sky/30',
  warn: 'bg-warn-soft text-warn-ink ring-warn/40',
  bad: 'bg-bad-soft text-bad-ink ring-bad/30',
}

/** verdetto sempre con emoji + parole, mai solo colore */
export function VerdictBadge({ verdict, large }: { verdict: Verdict; large?: boolean }) {
  const v = verdicts[verdict]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-bold ring-1 ${tones[v.tone]} ${large ? 'px-4 py-2 text-lg' : 'px-2.5 py-1 text-sm'}`}
    >
      <span aria-hidden="true">{v.emoji}</span>
      {v.label}
    </span>
  )
}

import { useEffect, useRef, useState } from 'react'
import { ArrowDown, Check, CloudOff, LoaderCircle } from 'lucide-react'

// Sul telefono: in cima alla pagina, tirando giù con il dito si aggiorna (come nelle app).
// Il resto della pagina non si muove: compare solo un'etichetta in alto che dice cosa sta succedendo.

const threshold = 70

type State = { kind: 'idle' } | { kind: 'busy' } | { kind: 'done' } | { kind: 'error'; message: string }

export function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [pull, setPull] = useState(0)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const startY = useRef<number | null>(null)
  const pullRef = useRef(0)
  const busy = useRef(false)
  const refresh = useRef(onRefresh)
  refresh.current = onRefresh

  useEffect(() => {
    const reset = () => {
      startY.current = null
      pullRef.current = 0
      setPull(0)
    }
    const onStart = (e: TouchEvent) => {
      // dentro un foglio aperto il dito trascina il foglio, non aggiorna
      if ((e.target as Element | null)?.closest?.('[data-sheet]')) return (startY.current = null)
      startY.current = !busy.current && window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null
    }
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return
      if (window.scrollY > 0) return reset()
      const distance = e.touches[0].clientY - startY.current
      // il dito va più veloce dell'etichetta: la sensazione di "tirare"
      pullRef.current = distance > 0 ? Math.min(120, distance * 0.5) : 0
      setPull(pullRef.current)
    }
    const onEnd = async () => {
      if (startY.current === null) return
      const ready = pullRef.current >= threshold
      reset()
      if (!ready) return
      busy.current = true
      setState({ kind: 'busy' })
      try {
        await refresh.current()
        setState({ kind: 'done' })
      } catch (e) {
        setState({ kind: 'error', message: (e as Error).message })
      } finally {
        busy.current = false
        setTimeout(() => setState({ kind: 'idle' }), 1800)
      }
    }
    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: true })
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', reset)
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', reset)
    }
  }, [])

  const pulling = state.kind === 'idle'
  if (pulling && pull < 6) return null
  const ready = pull >= threshold
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
      style={{ top: `calc(env(safe-area-inset-top) + ${pulling ? 4 + pull * 0.6 : 60}px)` }}
    >
      <span
        className="glass-strong flex items-center gap-2 rounded-full px-4 py-2 text-base font-semibold text-ink"
        style={{ opacity: pulling ? Math.min(1, pull / threshold) : 1 }}
      >
        {state.kind === 'busy' ? (
          <LoaderCircle className="size-5 animate-spin text-brand-ink" aria-hidden="true" />
        ) : state.kind === 'done' ? (
          <Check className="size-5 text-good-ink" aria-hidden="true" />
        ) : state.kind === 'error' ? (
          <CloudOff className="size-5 text-warn-ink" aria-hidden="true" />
        ) : (
          <ArrowDown className={`size-5 text-brand-ink transition-transform ${ready ? 'rotate-180' : ''}`} aria-hidden="true" />
        )}
        {state.kind === 'busy'
          ? 'Aggiorno…'
          : state.kind === 'done'
            ? 'Aggiornato'
            : state.kind === 'error'
              ? state.message
              : ready
                ? 'Lascia per aggiornare'
                : 'Tira giù per aggiornare'}
      </span>
    </div>
  )
}

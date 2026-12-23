import { Suspense, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { SheetContext } from './Screen'
import { PageError } from './PageError'

// Il foglio che sale dal basso, come in iOS: «Aggiungi» e i moduli di modifica si aprono sopra la pagina di prima,
// che resta lì sotto ferma dov'era. Si chiude con la «X», toccando fuori, con Esc o trascinandolo giù.
// Sul computer è un riquadro al centro dello schermo.
//
// Chi lo apre (App.tsx) sceglie quali indirizzi sono fogli: il modulo non sa di esserlo, usa sempre <Screen>.

const dismissDistance = 110
/** il foglio sale al massimo dopo questo tempo, anche se il modulo sta ancora caricando */
const maxWait = 600

/** quanto ci mette la tastiera a fermarsi dopo che si tocca un campo */
const settleTime = 700

/** scorre il foglio solo quanto basta perché il campo in cui si scrive stia tra la barra in alto e la tastiera */
function showField(list: HTMLElement) {
  const field = document.activeElement
  if (!(field instanceof HTMLElement) || !list.contains(field) || !field.matches('input, textarea, select, [contenteditable]')) return
  const box = list.getBoundingClientRect()
  const r = field.getBoundingClientRect()
  const margin = 24
  // sopra al campo c'è la sua etichetta: deve restare leggibile anche quella
  const top = box.top + (list.querySelector('header')?.offsetHeight ?? 0) + margin + 16
  const bottom = box.bottom - margin
  if (r.top < top || r.height > bottom - top) list.scrollTop -= top - r.top
  else if (r.bottom > bottom) list.scrollTop += r.bottom - bottom
}

export function Sheet({ onDismiss, children }: { onDismiss: () => void; children: ReactNode }) {
  const overlay = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss

  // Il foglio sale solo quando il modulo è pronto: prima i moduli leggono i dati e mostrano il caricamento, e si vedeva
  // salire un foglio con dentro l'icona dell'app, poi il modulo. Chi carica (Splash, pagine scaricate a richiesta)
  // chiama hold(); intanto il fondo si scurisce subito, così il tocco ha una risposta immediata.
  const [ready, setReady] = useState(false)
  const holds = useRef(0)
  const context = useMemo(
    () => ({
      dismiss: () => dismiss.current(),
      titleId,
      hold: () => {
        holds.current++
        return () => {
          holds.current--
          // dopo un attimo: in prova React smonta e rimonta subito, e non va scambiato per «pronto»
          queueMicrotask(() => holds.current === 0 && setReady(true))
        }
      },
    }),
    [titleId],
  )
  useLayoutEffect(() => {
    if (holds.current === 0) setReady(true)
    const t = window.setTimeout(() => setReady(true), maxWait)
    return () => window.clearTimeout(t)
  }, [])

  // mentre il foglio è aperto la pagina sotto non scorre; chiudendolo il fuoco torna dov'era
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const root = document.documentElement
    root.style.overflow = 'hidden'
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true })
    return () => {
      root.style.overflow = ''
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [])

  // chiudendo, il foglio scende invece di sparire: React lo toglie subito, quindi scende una sua copia, ferma
  useLayoutEffect(() => {
    const el = overlay.current
    const list = scroller.current
    return () => {
      if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
      const top = list?.scrollTop ?? 0
      // solo se il foglio è stato tolto davvero dalla pagina: in prova React smonta e rimonta tutto all'apertura,
      // e la copia scendeva mentre il foglio vero saliva
      queueMicrotask(() => {
        if (el.isConnected || el.dataset.ready === undefined) return
        const ghost = el.cloneNode(true) as HTMLDivElement
        ghost.setAttribute('aria-hidden', 'true')
        ghost.inert = true
        ghost.dataset.closing = ''
        document.body.appendChild(ghost)
        const copy = ghost.querySelector<HTMLElement>('[data-sheet-scroll]')
        if (copy) copy.scrollTop = top
        window.setTimeout(() => ghost.remove(), 420)
      })
    }
  }, [])

  // con la tastiera aperta iPhone sposta la parte visibile dello schermo: il foglio la segue, così «Salva» resta in vista
  useEffect(() => {
    const vv = window.visualViewport
    const el = overlay.current
    if (!vv || !el) return
    // iPhone porta da solo il campo toccato sopra la tastiera, ma poi il foglio si sposta e si accorcia e il campo finiva
    // altrove, spesso sotto la tastiera. Quindi, solo mentre la tastiera si apre, il campo si rimette in vista qui:
    // dopo no, altrimenti chi scorre il foglio con la tastiera aperta verrebbe riportato indietro.
    let until = 0
    const fit = () => {
      el.style.setProperty('--vv-top', `${vv.offsetTop}px`)
      el.style.setProperty('--vv-h', `${vv.height}px`)
      if (Date.now() < until && scroller.current) showField(scroller.current)
    }
    const onResize = () => {
      until = Date.now() + settleTime
      fit()
    }
    const onFocus = () => {
      until = Date.now() + settleTime
    }
    fit()
    vv.addEventListener('resize', onResize)
    vv.addEventListener('scroll', fit)
    el.addEventListener('focusin', onFocus)
    return () => {
      vv.removeEventListener('resize', onResize)
      vv.removeEventListener('scroll', fit)
      el.removeEventListener('focusin', onFocus)
    }
  }, [])

  // Esc chiude
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // trascinare giù: solo quando il contenuto è già in cima, altrimenti è uno scorrimento normale
  useEffect(() => {
    const el = panel.current
    const list = scroller.current
    if (!el || !list) return
    let start: { x: number; y: number; t: number } | null = null
    let dragging = false
    let dy = 0
    const onStart = (e: TouchEvent) => {
      start = e.touches.length === 1 && list.scrollTop <= 0 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null
      dragging = false
      dy = 0
    }
    const onMove = (e: TouchEvent) => {
      if (!start) return
      const x = e.touches[0].clientX - start.x
      const y = e.touches[0].clientY - start.y
      if (!dragging) {
        // in orizzontale (o verso l'alto) non è un trascinamento del foglio
        if (Math.abs(x) > Math.abs(y) || y <= 0) {
          if (Math.abs(x) > 6 || y < -6) start = null
          return
        }
        if (y < 6) return
        dragging = true
      }
      e.preventDefault()
      dy = Math.max(0, y)
      el.style.transition = 'none'
      el.style.transform = `translateY(${dy}px)`
    }
    const onEnd = () => {
      if (!start || !dragging) return (start = null)
      const fast = dy / Math.max(1, Date.now() - start.t) > 0.6
      start = null
      dragging = false
      if (dy > dismissDistance || (fast && dy > 40)) return dismiss.current()
      el.style.transition = 'transform .45s var(--ease-spring)'
      el.style.transform = ''
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  return (
    <div ref={overlay} data-sheet="" data-ready={ready || undefined} className="sheet fixed inset-0 z-50">
      <div aria-hidden="true" onClick={() => dismiss.current()} className="sheet-backdrop absolute inset-0" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="sheet-panel absolute inset-x-0 flex flex-col overflow-hidden rounded-t-[2rem] bg-canvas outline-none lg:inset-x-auto lg:left-1/2 lg:w-[min(42rem,calc(100vw-3rem))] lg:-translate-x-1/2 lg:rounded-3xl"
      >
        <div ref={scroller} data-sheet-scroll="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <SheetContext.Provider value={context}>
            <PageError>
              <Suspense fallback={<SheetLoading />}>
                {children}
              </Suspense>
            </PageError>
          </SheetContext.Provider>
        </div>
      </div>
    </div>
  )
}

/** mentre un modulo dentro il foglio carica: il foglio aspetta a salire e, se ci mette tanto, mostra la rotellina */
export function SheetLoading() {
  const sheet = useContext(SheetContext)
  useLayoutEffect(() => sheet?.hold(), [sheet])
  return (
    <div className="grid h-40 place-items-center text-muted">
      <LoaderCircle className="size-6 animate-spin" aria-label="Carico…" />
    </div>
  )
}

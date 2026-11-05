import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { readSetting, writeSetting } from '../lib/storage'

// Una riga che si trascina verso sinistra per eliminarla, come in Mail su iPhone:
//  - un po' di trascinamento e resta aperta sul pulsante «Elimina»;
//  - oltre metà riga si elimina subito.
// Il pulsante resta sempre nella pagina: da tastiera e con VoiceOver si raggiunge senza trascinare.

/** quanto resta aperta la riga, in px */
const actionWidth = 92
/** sotto questi px di movimento è ancora un tocco */
const deadZone = 8
const seenKey = 'gruzzolo-scorri-visto'

/** una riga aperta alla volta */
let closeOpen: (() => void) | null = null

export function SwipeRow({
  onDelete,
  label,
  peek = false,
  children,
}: {
  onDelete: () => unknown
  /** cosa si elimina, per chi usa VoiceOver: «Elimina Pizza con Marco» */
  label: string
  /** la prima volta la riga si sposta da sola per un attimo, così si scopre che si può fare */
  peek?: boolean
  children: ReactNode
}) {
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; base: number; active: boolean } | null>(null)
  // un trascinamento non deve diventare anche un tocco sulla riga
  const swallowClick = useRef(false)
  const dxRef = useRef(0)
  dxRef.current = dx

  function close() {
    setDx(0)
    if (closeOpen === close) closeOpen = null
  }

  function open() {
    if (closeOpen && closeOpen !== close) closeOpen()
    closeOpen = close
    setDx(-actionWidth)
  }

  async function remove() {
    closeOpen = null
    setLeaving(true)
    setDx(-(box.current?.offsetWidth ?? 400))
    await new Promise((r) => setTimeout(r, 160))
    await onDelete()
    // se la riga è ancora qui (l'eliminazione non è andata) torna al suo posto
    setLeaving(false)
    setDx(0)
  }

  useEffect(() => {
    if (!peek || readSetting(seenKey)) return
    writeSetting(seenKey, '1')
    const a = setTimeout(() => setDx(-actionWidth), 900)
    const b = setTimeout(() => setDx(0), 1700)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [peek])

  // con la riga aperta, un tocco altrove la richiude
  useEffect(() => {
    if (dx === 0 || dragging || leaving) return
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [dx, dragging, leaving])

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, base: dxRef.current, active: false }
    swallowClick.current = false
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const s = start.current
    if (!s) return
    const mx = e.clientX - s.x
    const my = e.clientY - s.y
    if (!s.active) {
      if (Math.abs(mx) < deadZone && Math.abs(my) < deadZone) return
      // è la pagina che scorre: la riga non c'entra
      if (Math.abs(my) >= Math.abs(mx)) {
        start.current = null
        return
      }
      if (closeOpen && closeOpen !== close) closeOpen()
      s.active = true
      swallowClick.current = true
      setDragging(true)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // il dito si è già staccato: si continua senza
      }
    }
    const width = box.current?.offsetWidth ?? 400
    setDx(Math.min(0, Math.max(-width, s.base + mx)))
  }

  function onPointerEnd() {
    const s = start.current
    start.current = null
    if (!s?.active) return
    setDragging(false)
    const width = box.current?.offsetWidth ?? 400
    const at = dxRef.current
    if (at < -width * 0.55) remove()
    else if (at < -actionWidth / 2) open()
    else close()
  }

  function onClickCapture(e: MouseEvent<HTMLDivElement>) {
    if (swallowClick.current) {
      swallowClick.current = false
      e.preventDefault()
      e.stopPropagation()
    } else if (dxRef.current !== 0) {
      // un tocco sulla riga aperta la richiude e basta
      e.preventDefault()
      e.stopPropagation()
      close()
    }
  }

  return (
    <div ref={box} className="relative overflow-hidden select-none [-webkit-touch-callout:none]">
      <button
        type="button"
        onClick={remove}
        onFocus={open}
        aria-label={`Elimina ${label}`}
        // la zona rossa copre tutta la riga, la scritta resta in fondo a destra
        className={`absolute inset-0 flex items-center justify-end bg-bad text-white ${dx === 0 ? 'opacity-0' : ''}`}
      >
        <span className="flex w-[92px] flex-col items-center gap-0.5 text-sm font-semibold">
          <Trash2 className="size-5" aria-hidden="true" />
          Elimina
        </span>
      </button>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        className={`relative touch-pan-y bg-card ${dragging ? '' : 'motion-safe:transition-transform motion-safe:duration-200'}`}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
      >
        {children}
      </div>
    </div>
  )
}

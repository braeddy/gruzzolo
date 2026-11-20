import { useEffect, useRef, useState } from 'react'
import { Button, Segmented, TextField } from './ui'
import { createCategory } from '../lib/ops'
import type { CategoryGroup } from '../lib/db'
import { firstEmoji } from '../lib/labels'

// Una categoria che non c'è ancora, creata mentre scrivi la spesa: nome, icona e (per le uscite) se è una necessità
// o un desiderio, che serve al 50/30/20. Si rinomina o si archivia poi in Profilo → Categorie.
// Sta dentro il modulo del movimento: niente <form> annidato, e Invio crea la categoria invece di salvare la spesa.

const emojis = ['🔸', '🏋️', '🐶', '🎁', '👶', '💊', '🎮', '✈️', '📚', '💇', '🍷', '🚗', '🏠', '🎓', '🛠️', '💼']

type Kind = Exclude<CategoryGroup, 'entrata'>

export function NewCategory({ income, initialName, onCreated, onCancel }: { income: boolean; initialName: string; onCreated: (id: string) => void; onCancel: () => void }) {
  return (
    <CategoryEditor
      label="Nuova categoria"
      initialName={initialName}
      placeholder={income ? 'Es. Lavoretti' : 'Es. Palestra'}
      askKind={!income}
      onCancel={onCancel}
      onSubmit={async ({ name, emoji, kind }) => onCreated(await createCategory({ name, emoji, group: income ? 'entrata' : kind }))}
    />
  )
}

/**
 * Nome e icona di una categoria (e, se serve, necessità o desiderio). Si apre sotto il punto toccato: sul telefono
 * la pagina restava in cima e il riquadro finiva sotto la tastiera, quindi appena compare si porta al centro dello
 * schermo, e di nuovo quando sale la tastiera (che rimpicciolisce la parte visibile).
 */
export function CategoryEditor({
  label,
  initialName = '',
  initialEmoji = emojis[0],
  placeholder = 'Es. Palestra',
  askKind = false,
  initialKind = 'desideri',
  submitLabel = 'Crea',
  onSubmit,
  onCancel,
}: {
  label: string
  initialName?: string
  initialEmoji?: string
  placeholder?: string
  askKind?: boolean
  /** per una categoria che esiste già: com'era */
  initialKind?: Kind
  submitLabel?: string
  onSubmit: (v: { name: string; emoji: string; kind: Kind }) => Promise<void> | void
  onCancel: () => void
}) {
  const [name, setName] = useState(initialName)
  const [emoji, setEmoji] = useState(initialEmoji)
  // un'emoji qualsiasi, scritta con la tastiera del telefono: la si sceglie toccando «altra»
  const [custom, setCustom] = useState(emojis.includes(initialEmoji) ? '' : initialEmoji)
  const [typing, setTyping] = useState(false)
  const [kind, setKind] = useState<Kind>(initialKind)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const center = () => box.current?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
    const first = requestAnimationFrame(center)
    // la tastiera arriva dopo un attimo e cambia la parte visibile: si ricentra una volta, quando si è fermata
    const vv = window.visualViewport
    let settle = 0
    const onResize = () => {
      clearTimeout(settle)
      settle = window.setTimeout(center, 120)
    }
    vv?.addEventListener('resize', onResize)
    const stop = window.setTimeout(() => vv?.removeEventListener('resize', onResize), 1500)
    return () => {
      cancelAnimationFrame(first)
      clearTimeout(settle)
      clearTimeout(stop)
      vv?.removeEventListener('resize', onResize)
    }
  }, [])

  async function submit() {
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      await onSubmit({ name: name.trim(), emoji, kind })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={box} className="mt-3 scroll-my-6 space-y-4 rounded-2xl bg-card p-4">
      <TextField
        label={label}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            submit()
          }
        }}
        placeholder={placeholder}
        autoFocus
        autoComplete="off"
      />
      <div role="radiogroup" aria-label="Icona" className="flex flex-wrap gap-1.5">
        {emojis.map((x) => (
          <button
            key={x}
            type="button"
            role="radio"
            aria-checked={emoji === x}
            aria-label={x}
            onClick={() => setEmoji(x)}
            className={`grid size-11 place-items-center rounded-full text-[1.375rem] transition-transform duration-300 ease-spring active:scale-90 ${emoji === x ? 'bg-brand-soft ring-2 ring-brand' : 'bg-ink/[.05]'}`}
          >
            {x}
          </button>
        ))}
        {typing ? (
          <input
            aria-label="La tua emoji"
            value={custom}
            autoFocus
            onChange={(e) => {
              const found = firstEmoji(e.target.value)
              setCustom(found)
              if (found) {
                setEmoji(found)
                setTyping(false)
              }
            }}
            onBlur={() => setTyping(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault()
            }}
            placeholder="🙂"
            className="h-11 w-24 rounded-full bg-ink/[.05] px-3 text-center text-[1.375rem] outline-none focus:ring-2 focus:ring-brand"
          />
        ) : (
          <button
            type="button"
            role="radio"
            aria-checked={!!custom && emoji === custom}
            aria-label={custom ? `La tua emoji ${custom}, tocca per cambiarla` : 'Un’altra emoji'}
            onClick={() => setTyping(true)}
            className={`grid h-11 min-w-11 place-items-center rounded-full px-3 transition-transform duration-300 ease-spring active:scale-90 ${custom && emoji === custom ? 'bg-brand-soft text-[1.375rem] ring-2 ring-brand' : 'bg-ink/[.05] text-base font-semibold text-muted'}`}
          >
            {custom || 'altra…'}
          </button>
        )}
      </div>
      {askKind && (
        <Segmented<Kind>
          label="Che tipo di spesa"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'necessita', label: 'Necessità' },
            { value: 'desideri', label: 'Desiderio' },
          ]}
        />
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel}>
          Annulla
        </Button>
        <Button size="sm" onClick={submit} busy={busy} disabled={!name.trim()}>
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}

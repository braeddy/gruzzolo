import { useState } from 'react'
import { Button, Segmented, TextField } from './ui'
import { createCategory } from '../lib/ops'
import type { CategoryGroup } from '../lib/db'
import { firstEmoji } from '../lib/labels'

// Una categoria che non c'è ancora, creata mentre scrivi la spesa: nome, icona e (per le uscite) se è una necessità
// o un desiderio, che serve al 50/30/20. Si rinomina o si archivia poi in Profilo → Categorie.
// Sta dentro il modulo del movimento: niente <form> annidato, e Invio crea la categoria invece di salvare la spesa.

const emojis = ['🔸', '🏋️', '🐶', '🎁', '👶', '💊', '🎮', '✈️', '📚', '💇', '🍷', '🚗', '🏠', '🎓', '🛠️', '💼']

export function NewCategory({ income, initialName, onCreated, onCancel }: { income: boolean; initialName: string; onCreated: (id: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initialName)
  const [emoji, setEmoji] = useState(emojis[0])
  // un'emoji qualsiasi, scritta con la tastiera del telefono: la si sceglie toccando «altra»
  const [custom, setCustom] = useState('')
  const [typing, setTyping] = useState(false)
  const [group, setGroup] = useState<Exclude<CategoryGroup, 'entrata'>>('desideri')
  const [busy, setBusy] = useState(false)

  async function create() {
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      onCreated(await createCategory({ name, emoji, group: income ? 'entrata' : group }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 space-y-4 rounded-2xl bg-card p-4">
      <TextField
        label="Nuova categoria"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            create()
          }
        }}
        placeholder={income ? 'Es. Lavoretti' : 'Es. Palestra'}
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
      {!income && (
        <Segmented<Exclude<CategoryGroup, 'entrata'>>
          label="Che tipo di spesa"
          value={group}
          onChange={setGroup}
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
        <Button size="sm" onClick={create} busy={busy} disabled={!name.trim()}>
          Crea
        </Button>
      </div>
    </div>
  )
}

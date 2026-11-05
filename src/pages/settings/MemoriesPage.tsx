import { useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { SwipeRow } from '../../components/SwipeRow'
import { db, newId, nowIso } from '../../lib/db'
import { shortDate } from '../../lib/dates'
import { removeMemory } from '../../lib/ops'
import { useData } from '../../lib/useData'

/** le cose importanti che l'AI ricorda di te: si aggiungono qui sotto e si cancellano trascinando a sinistra */
export function MemoriesPage() {
  const data = useData()
  const [text, setText] = useState('')
  if (!data) return <Splash />

  async function add() {
    if (!text.trim()) return
    await db.memories.add({ id: newId(), text: text.trim(), source: 'utente', createdAt: nowIso() })
    setText('')
  }

  return (
    <Screen title="Cosa ricorda di te" back="/impostazioni">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
        className="flex items-center gap-2 rounded-2xl bg-card p-1.5 pl-4 focus-within:ring-2 focus-within:ring-brand/30"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Es. a giugno mi sposo"
          aria-label="Aggiungi un ricordo"
          className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        <button type="submit" disabled={!text.trim()} aria-label="Aggiungi" className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-white disabled:opacity-30">
          <ArrowUp className="size-5" aria-hidden="true" />
        </button>
      </form>
      {data.memories.length === 0 ? (
        <p className="mt-4 px-1 text-base text-muted">Ancora niente. Parla con l’AI in chat: si segna qui le cose importanti, e le usa in ogni consiglio.</p>
      ) : (
        <div className="mt-4 overflow-hidden rounded-2xl bg-card">
          {[...data.memories].reverse().map((m) => (
            <SwipeRow key={m.id} label="questo ricordo" onDelete={() => removeMemory(m)}>
              <div className="px-4 py-3">
                <p className="text-base">{m.text}</p>
                <p className="text-sm text-muted">
                  {shortDate(m.createdAt.slice(0, 10))} · {m.source === 'ai' ? 'salvato dall’AI' : 'aggiunto da te'}
                </p>
              </div>
            </SwipeRow>
          ))}
        </div>
      )}
    </Screen>
  )
}

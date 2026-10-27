import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, Empty, Notice, TextArea } from '../../components/ui'
import { db, newId, nowIso } from '../../lib/db'
import { shortDate } from '../../lib/dates'
import { useData } from '../../lib/useData'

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
      <Notice>
        L’AI salva qui le cose importanti che le racconti (progetti, decisioni, preferenze) e le usa in ogni consiglio. Puoi aggiungerne o cancellarne quando vuoi.
      </Notice>
      <div className="mt-4 space-y-2">
        <TextArea label="Aggiungi un ricordo" value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Es. A giugno mi sposo, voglio spendere al massimo 8.000 €" />
        <Button size="sm" onClick={add} disabled={!text.trim()}>
          Aggiungi
        </Button>
      </div>
      {data.memories.length === 0 ? (
        <Empty emoji="🧠" title="Ancora nessun ricordo">
          Parla con l’AI in chat: imparerà a conoscerti.
        </Empty>
      ) : (
        <ul className="-mx-4 mt-4 divide-y divide-line">
          {[...data.memories].reverse().map((m) => (
            <li key={m.id} className="flex items-start gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px]">{m.text}</span>
                <span className="block text-[12px] text-muted">
                  {shortDate(m.createdAt.slice(0, 10))} · {m.source === 'ai' ? 'salvato dall’AI' : 'aggiunto da te'}
                </span>
              </span>
              <button type="button" onClick={() => db.memories.delete(m.id)} aria-label="Cancella ricordo" className="grid size-9 shrink-0 place-items-center rounded-full text-muted active:bg-fill">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  )
}

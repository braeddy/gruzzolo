import { ArrowDown, ArrowUp } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, Toggle } from '../../components/ui'
import { allWidgets, defaultWidgets, setSetting, type WidgetId } from '../../lib/db'
import { useData } from '../../lib/useData'
import { homeWidgets, widgetLabels } from '../HomePage'

/** quali riquadri vedere nella Home e in che ordine */
export function HomeWidgetsPage() {
  const data = useData()
  if (!data) return <Splash />
  const shown = homeWidgets(data)
  // prima quelli visibili (nel loro ordine), poi quelli nascosti
  const list: WidgetId[] = [...shown, ...allWidgets.filter((w) => !shown.includes(w))]

  const save = (next: WidgetId[]) => setSetting('homeWidgets', next)

  function toggle(id: WidgetId, on: boolean) {
    save(on ? list.filter((w) => w === id || shown.includes(w)) : shown.filter((w) => w !== id))
  }

  function move(id: WidgetId, dir: -1 | 1) {
    const next = [...shown]
    const i = next.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    save(next)
  }

  return (
    <Screen title="Cosa vedere" back="/">
      <p className="mb-4 px-1 text-base text-muted">Il riquadro del mese c’è sempre. Sotto, accendi solo quello che ti serve e mettilo nell’ordine che preferisci con le frecce.</p>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card shadow-card">
        {list.map((id) => {
          const on = shown.includes(id)
          const i = shown.indexOf(id)
          return (
            <div key={id} className="flex items-center gap-1 py-2 pr-2 pl-4">
              <div className="min-w-0 flex-1">
                <Toggle checked={on} onChange={(v) => toggle(id, v)} label={widgetLabels[id]} />
              </div>
              <button
                type="button"
                onClick={() => move(id, -1)}
                disabled={!on || i === 0}
                aria-label={`Sposta su: ${widgetLabels[id]}`}
                className="grid size-11 place-items-center rounded-full hover:bg-fill disabled:opacity-25"
              >
                <ArrowUp className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => move(id, 1)}
                disabled={!on || i === shown.length - 1}
                aria-label={`Sposta giù: ${widgetLabels[id]}`}
                className="grid size-11 place-items-center rounded-full hover:bg-fill disabled:opacity-25"
              >
                <ArrowDown className="size-5" />
              </button>
            </div>
          )
        })}
      </div>
      <Button variant="secondary" onClick={() => save(defaultWidgets)} className="mt-4 w-full">
        Torna alla pagina essenziale
      </Button>
    </Screen>
  )
}

import { ArrowDown, ArrowUp } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, Toggle } from '../../components/ui'
import { allWidgets, setSetting, type WidgetId } from '../../lib/db'
import { useData } from '../../lib/useData'
import { widgetLabels } from '../HomePage'

/** quali riquadri vedere nella Home e in che ordine */
export function HomeWidgetsPage() {
  const data = useData()
  if (!data) return <Splash />
  const shown = data.settings.homeWidgets ?? allWidgets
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
    <Screen title="Riquadri della Home" back="/">
      <p className="mb-4 px-1 text-sm text-muted">Accendi quelli che ti servono e mettili nell’ordine che preferisci. Sul computer si dispongono su più colonne.</p>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        {list.map((id) => {
          const on = shown.includes(id)
          const i = shown.indexOf(id)
          return (
            <div key={id} className="flex items-center gap-2 px-4 py-2">
              <div className="min-w-0 flex-1">
                <Toggle checked={on} onChange={(v) => toggle(id, v)} label={widgetLabels[id]} />
              </div>
              <button
                type="button"
                onClick={() => move(id, -1)}
                disabled={!on || i === 0}
                aria-label={`Sposta su ${widgetLabels[id]}`}
                className="grid size-9 place-items-center rounded-full hover:bg-fill disabled:opacity-25"
              >
                <ArrowUp className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => move(id, 1)}
                disabled={!on || i === shown.length - 1}
                aria-label={`Sposta giù ${widgetLabels[id]}`}
                className="grid size-9 place-items-center rounded-full hover:bg-fill disabled:opacity-25"
              >
                <ArrowDown className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
      <Button variant="secondary" onClick={() => save(allWidgets)} className="mt-4 w-full">
        Ripristina come all’inizio
      </Button>
    </Screen>
  )
}

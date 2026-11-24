import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, EyeOff, Plus, type LucideIcon } from 'lucide-react'
import { icons } from '../../components/icons'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { allWidgets, defaultWidgets, setSetting, type WidgetId } from '../../lib/db'
import { useData } from '../../lib/useData'
import { homeWidgets, widgetLabels } from '../HomePage'

// Quali riquadri vedere nella pagina del mese e in che ordine, nello stile di Profilo → Categorie: una sezione con
// quelli che ci sono (frecce per spostarli, occhio per toglierli) e una con quelli che si possono aggiungere.

const widgetIcons: Record<WidgetId, LucideIcon> = {
  chiusura: icons.chiusura,
  movimenti: icons.movimenti,
  categorie: icons.categorie,
  gruppi: icons.gruppi,
  scadenze: icons.scadenze,
  segnali: icons.segnali,
  andamento: icons.andamento,
  mossa: icons.mossa,
  salvadanai: icons.salvadanai,
  metodo: icons.metodo,
}

export function HomeWidgetsPage() {
  const data = useData()
  if (!data) return <Splash />
  const shown = homeWidgets(data)
  const hidden = allWidgets.filter((w) => !shown.includes(w))
  const isDefault = shown.length === defaultWidgets.length && shown.every((w, i) => w === defaultWidgets[i])

  const save = (next: WidgetId[]) => setSetting('homeWidgets', next)

  function move(id: WidgetId, dir: -1 | 1) {
    const next = [...shown]
    const i = next.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    save(next)
  }

  const iconButton = (label: string, onClick: () => void, icon: ReactNode, disabled = false) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-fill disabled:opacity-25"
    >
      {icon}
    </button>
  )
  const name = (id: WidgetId) => {
    const Icon = widgetIcons[id]
    return (
      <>
        <Icon className="size-6 shrink-0 text-muted" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-base font-semibold">{widgetLabels[id]}</span>
      </>
    )
  }

  return (
    <Screen title="Cosa vedere" back="/impostazioni">
      <section className="mb-6">
        <h2 className="mb-2 px-1 text-lg font-bold">Nella pagina del mese</h2>
        <div className="divide-y divide-line rounded-2xl bg-card">
          <div className="flex min-h-14 items-center gap-3 py-2 pr-4 pl-4">
            <icons.mese className="size-6 shrink-0 text-muted" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold">Riquadro del mese</span>
              <span className="block text-sm text-muted">C’è sempre, in cima</span>
            </span>
          </div>
          {shown.map((id, i) => (
            <div key={id} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
              {name(id)}
              {iconButton(`Sposta su: ${widgetLabels[id]}`, () => move(id, -1), <ArrowUp className="size-5" />, i === 0)}
              {iconButton(`Sposta giù: ${widgetLabels[id]}`, () => move(id, 1), <ArrowDown className="size-5" />, i === shown.length - 1)}
              {iconButton(`Togli ${widgetLabels[id]}`, () => save(shown.filter((w) => w !== id)), <EyeOff className="size-5" />)}
            </div>
          ))}
        </div>
      </section>

      {hidden.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 px-1 text-lg font-bold">Da aggiungere</h2>
          <div className="divide-y divide-line rounded-2xl bg-card">
            {hidden.map((id) => (
              <div key={id} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
                {name(id)}
                <button
                  type="button"
                  onClick={() => save([...shown, id])}
                  aria-label={`Aggiungi ${widgetLabels[id]}`}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-base font-semibold text-brand-ink hover:bg-fill"
                >
                  <Plus className="size-5" aria-hidden="true" />
                  Aggiungi
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {!isDefault && (
        <div className="mb-4 rounded-2xl bg-card">
          <button type="button" onClick={() => save(defaultWidgets)} className="flex min-h-12 w-full items-center px-4 text-left text-base font-semibold text-brand-ink hover:bg-fill/60">
            Torna alla pagina essenziale
          </button>
        </div>
      )}
      <p className="px-1 text-sm text-muted">Quello che aggiungi compare sotto il riquadro del mese, nell’ordine di questo elenco.</p>
    </Screen>
  )
}

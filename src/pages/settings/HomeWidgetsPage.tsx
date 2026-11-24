import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, EyeOff, Plus, type LucideIcon } from 'lucide-react'
import { icons } from '../../components/icons'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { heroButtonInfo, pickHeroButtons } from '../../components/heroButtons'
import { allHeroButtons, allWidgets, defaultHeroButtons, defaultWidgets, setSetting, type HeroButtonId, type WidgetId } from '../../lib/db'
import { useData } from '../../lib/useData'
import { homeWidgets, widgetLabels } from '../HomePage'

// Cosa vedere nella pagina del mese, nello stile di Profilo → Categorie: per i pulsanti in fondo al riquadro del mese
// (solo sul telefono) e per i riquadri sotto, una sezione con quelli che ci sono (frecce per spostarli, occhio per
// toglierli) e sotto quelli che si possono aggiungere.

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
  conti: icons.conti,
}

const same = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((x, i) => x === b[i])

export function HomeWidgetsPage() {
  const data = useData()
  if (!data) return <Splash />
  const shown = homeWidgets(data)
  const buttons = pickHeroButtons(data.settings.heroButtons)
  const isDefault = same(shown, defaultWidgets) && same(buttons, defaultHeroButtons)

  return (
    <Screen title="Cosa vedere" back="/impostazioni">
      <Picker<HeroButtonId>
        title="Pulsanti nel riquadro del mese"
        hint="Sul telefono in fondo al riquadro, sul computer nella barra a sinistra."
        shown={buttons}
        all={allHeroButtons}
        label={(id) => heroButtonInfo[id].label}
        icon={(id) => heroButtonInfo[id].icon}
        onChange={(next) => setSetting('heroButtons', next)}
      />
      <Picker<WidgetId>
        title="Nella pagina del mese"
        first={
          <div className="flex min-h-14 items-center gap-3 py-2 pr-4 pl-4">
            <icons.mese className="size-6 shrink-0 text-muted" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold">Riquadro del mese</span>
              <span className="block text-sm text-muted">C’è sempre, in cima</span>
            </span>
          </div>
        }
        shown={shown}
        all={allWidgets}
        label={(id) => widgetLabels[id]}
        icon={(id) => widgetIcons[id]}
        onChange={(next) => setSetting('homeWidgets', next)}
      />

      {!isDefault && (
        <div className="mb-4 rounded-2xl bg-card">
          <button
            type="button"
            onClick={async () => {
              await setSetting('homeWidgets', defaultWidgets)
              await setSetting('heroButtons', defaultHeroButtons)
            }}
            className="flex min-h-12 w-full items-center px-4 text-left text-base font-semibold text-brand-ink hover:bg-fill/60"
          >
            Torna alla pagina essenziale
          </button>
        </div>
      )}
      <p className="px-1 text-sm text-muted">Quello che aggiungi compare nell’ordine di questo elenco.</p>
    </Screen>
  )
}

/** una sezione: quelli che si vedono (in ordine, con frecce e occhio) e, sotto, quelli da aggiungere */
function Picker<T extends string>({
  title,
  hint,
  first,
  shown,
  all,
  label,
  icon,
  onChange,
}: {
  title: string
  hint?: string
  first?: ReactNode
  shown: T[]
  all: T[]
  label: (id: T) => string
  icon: (id: T) => LucideIcon
  onChange: (next: T[]) => void
}) {
  const hidden = all.filter((w) => !shown.includes(w))

  function move(id: T, dir: -1 | 1) {
    const next = [...shown]
    const i = next.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  const iconButton = (text: string, onClick: () => void, child: ReactNode, disabled = false) => (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={text} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-fill disabled:opacity-25">
      {child}
    </button>
  )
  const name = (id: T) => {
    const Icon = icon(id)
    return (
      <>
        <Icon className="size-6 shrink-0 text-muted" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-base font-semibold">{label(id)}</span>
      </>
    )
  }

  return (
    <section className="mb-6">
      <h2 className="mb-2 px-1 text-lg font-bold">{title}</h2>
      {hint && <p className="-mt-1 mb-2 px-1 text-sm text-muted">{hint}</p>}
      {(first || shown.length > 0) && (
        <div className="divide-y divide-line rounded-2xl bg-card">
          {first}
          {shown.map((id, i) => (
            <div key={id} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
              {name(id)}
              {iconButton(`Sposta su: ${label(id)}`, () => move(id, -1), <ArrowUp className="size-5" />, i === 0)}
              {iconButton(`Sposta giù: ${label(id)}`, () => move(id, 1), <ArrowDown className="size-5" />, i === shown.length - 1)}
              {iconButton(`Togli ${label(id)}`, () => onChange(shown.filter((w) => w !== id)), <EyeOff className="size-5" />)}
            </div>
          ))}
        </div>
      )}
      {hidden.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 px-1 text-base font-semibold text-muted">Da aggiungere</h3>
          <div className="divide-y divide-line rounded-2xl bg-card">
            {hidden.map((id) => (
              <div key={id} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
                {name(id)}
                <button
                  type="button"
                  onClick={() => onChange([...shown, id])}
                  aria-label={`Aggiungi ${label(id)}`}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-base font-semibold text-brand-ink hover:bg-fill"
                >
                  <Plus className="size-5" aria-hidden="true" />
                  Aggiungi
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

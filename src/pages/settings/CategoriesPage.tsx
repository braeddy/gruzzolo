import { useState, type ReactNode } from 'react'
import { EyeOff, Pencil, Plus } from 'lucide-react'
import { CategoryEditor } from '../../components/NewCategory'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { ErrorMessage } from '../../components/ui'
import type { Category, CategoryGroup } from '../../lib/db'
import { groups } from '../../lib/labels'
import { createCategory, hideCategory, showCategory, updateCategory } from '../../lib/ops'
import { useData } from '../../lib/useData'

// Le tue categorie, come quelle dei gruppi (GroupSettingsPage → «Categorie delle spese»): ogni riga con l'icona, il
// nome e quanti movimenti la usano, la matita per cambiarla e l'occhio per nasconderla, subito e con «Annulla».
// Restano divise in necessità, desideri ed entrate, che servono al 50/30/20.

const howMany = (n: number) => (n === 0 ? 'Nessun movimento' : n === 1 ? 'Un movimento' : `${n} movimenti`)

export function CategoriesPage() {
  const data = useData()
  // quella che si sta cambiando (id), quella nuova di una sezione (`nuova:` + sezione), o null
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState('')
  if (!data) return <Splash />

  async function run(action: () => Promise<unknown>) {
    try {
      setError('')
      await action()
      setEditing(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const used = new Map<string, number>()
  for (const t of data.transactions) if (t.categoryId) used.set(t.categoryId, (used.get(t.categoryId) ?? 0) + 1)
  const hidden = data.categories.filter((c) => c.archived)

  const iconButton = (label: string, onClick: () => void, icon: ReactNode) => (
    <button type="button" onClick={onClick} aria-label={label} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-fill">
      {icon}
    </button>
  )
  const row = (c: Category) => (
    <div key={c.id} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
      <span className="shrink-0 text-[1.375rem] leading-none" aria-hidden="true">
        {c.emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">{c.name}</span>
        <span className="block text-sm text-muted">{howMany(used.get(c.id) ?? 0)}</span>
      </span>
      {iconButton(`Cambia ${c.name}`, () => setEditing(c.id), <Pencil className="size-5" />)}
      {iconButton(`Nascondi ${c.name}`, () => run(() => hideCategory(c.id)), <EyeOff className="size-5" />)}
    </div>
  )
  const income = (g: CategoryGroup) => g === 'entrata'

  return (
    <Screen title="Categorie" back="/impostazioni">
      {(Object.keys(groups) as CategoryGroup[]).map((g) => {
        const list = data.categories.filter((c) => c.group === g && !c.archived)
        // nelle uscite si può spostare una categoria tra necessità e desideri; le entrate restano entrate
        const kind = income(g) ? undefined : g
        return (
          <section key={g} className="mb-6">
            <h2 className="mb-2 px-1 text-lg font-bold">{groups[g]}</h2>
            <div className="divide-y divide-line rounded-2xl bg-card">
              {list.map((c) =>
                editing === c.id ? (
                  <div key={c.id} className="p-3">
                    <CategoryEditor
                      label="Nome della categoria"
                      initialName={c.name}
                      initialEmoji={c.emoji}
                      askKind={!income(g)}
                      initialKind={kind}
                      submitLabel="Salva"
                      onSubmit={(v) => run(() => updateCategory(c.id, { name: v.name, emoji: v.emoji, group: income(g) ? 'entrata' : v.kind }))}
                      onCancel={() => setEditing(null)}
                    />
                  </div>
                ) : (
                  row(c)
                ),
              )}
              {editing === `nuova:${g}` ? (
                <div className="p-3">
                  <CategoryEditor
                    label={income(g) ? 'Nuova entrata' : 'Nuova categoria'}
                    placeholder={income(g) ? 'Es. Lavoretti' : g === 'necessita' ? 'Es. Farmacia' : 'Es. Palestra'}
                    askKind={!income(g)}
                    initialKind={kind}
                    onSubmit={(v) => run(() => createCategory({ name: v.name, emoji: v.emoji, group: income(g) ? 'entrata' : v.kind }))}
                    onCancel={() => setEditing(null)}
                  />
                </div>
              ) : (
                <button type="button" onClick={() => setEditing(`nuova:${g}`)} className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-base font-semibold text-brand-ink hover:bg-fill/60">
                  <Plus className="size-5" aria-hidden="true" />
                  {income(g) ? 'Nuova entrata' : 'Nuova categoria'}
                </button>
              )}
            </div>
          </section>
        )
      })}

      {hidden.length > 0 && (
        <div className="mb-4 rounded-2xl bg-card p-4 text-base">
          <p className="font-semibold">Nascoste dalle scelte</p>
          {hidden.map((c) => (
            <div key={c.id} className="mt-1 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-muted">
                {c.emoji} {c.name}
              </span>
              <button type="button" onClick={() => run(() => showCategory(c.id))} className="min-h-11 shrink-0 px-1 font-semibold text-brand-ink">
                Rimetti
              </button>
            </div>
          ))}
        </div>
      )}
      {error && (
        <div className="mb-4">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
      <p className="px-1 text-sm text-muted">Necessità e desideri servono al metodo 50/30/20. Una categoria nascosta resta sui movimenti che la usano già.</p>
    </Screen>
  )
}

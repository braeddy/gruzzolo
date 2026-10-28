import { useState } from 'react'
import { Plus } from 'lucide-react'
import { HeaderButton, Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, Section, SelectField, TextField } from '../../components/ui'
import { db, newId, type Category, type CategoryGroup } from '../../lib/db'
import { groups } from '../../lib/labels'
import { useData } from '../../lib/useData'

export function CategoriesPage() {
  const data = useData()
  const [editing, setEditing] = useState<string | null>(null)
  if (!data) return <Splash />

  async function add() {
    const order = Math.max(0, ...data!.categories.map((c) => c.order)) + 1
    const id = newId()
    await db.categories.add({ id, name: 'Nuova categoria', emoji: '🔸', group: 'desideri', order })
    setEditing(id)
  }

  return (
    <Screen
      title="Categorie"
      back="/impostazioni"
      right={
        <HeaderButton onClick={add} label="Nuova categoria">
          <Plus className="size-7" strokeWidth={1.8} />
        </HeaderButton>
      }
    >
      <p className="text-sm text-muted">Il gruppo serve al metodo 50/30/20 e all’AI per distinguere ciò che è necessario dai desideri.</p>
      {(Object.keys(groups) as CategoryGroup[]).map((g) => (
        <Section key={g} title={groups[g]}>
          {data.categories
            .filter((c) => c.group === g && !c.archived)
            .map((c) =>
              editing === c.id ? (
                <Editor key={c.id} category={c} onDone={() => setEditing(null)} />
              ) : (
                <button key={c.id} type="button" onClick={() => setEditing(c.id)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-base active:bg-ink/[.04]">
                  <span className="text-xl" aria-hidden="true">
                    {c.emoji}
                  </span>
                  <span className="flex-1">{c.name}</span>
                  <span className="text-sm text-muted">Modifica</span>
                </button>
              ),
            )}
        </Section>
      ))}
    </Screen>
  )
}

function Editor({ category, onDone }: { category: Category; onDone: () => void }) {
  const [name, setName] = useState(category.name)
  const [emoji, setEmoji] = useState(category.emoji)
  const [group, setGroup] = useState<CategoryGroup>(category.group)
  async function save() {
    await db.categories.update(category.id, { name: name.trim() || category.name, emoji: emoji.trim() || category.emoji, group })
    onDone()
  }
  async function archive() {
    if (!confirm(`Nascondere «${category.name}»? I movimenti passati restano.`)) return
    await db.categories.update(category.id, { archived: true })
    await db.budgets.delete(category.id)
    onDone()
  }
  return (
    <div className="mx-4 my-2 space-y-3 rounded-2xl border border-line p-3">
      <div className="grid grid-cols-[72px_1fr] gap-2">
        <TextField label="Icona" value={emoji} onChange={(e) => setEmoji(e.target.value)} />
        <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </div>
      <SelectField label="Gruppo" value={group} onChange={(e) => setGroup(e.target.value as CategoryGroup)}>
        {(Object.keys(groups) as CategoryGroup[]).map((g) => (
          <option key={g} value={g}>
            {groups[g]}
          </option>
        ))}
      </SelectField>
      <div className="flex gap-2">
        <Button size="sm" variant="danger" onClick={archive}>
          Nascondi
        </Button>
        <Button size="sm" variant="secondary" onClick={onDone} className="ml-auto">
          Annulla
        </Button>
        <Button size="sm" onClick={save}>
          Salva
        </Button>
      </div>
    </div>
  )
}

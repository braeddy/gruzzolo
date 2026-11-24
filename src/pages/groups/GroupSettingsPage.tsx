import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { EyeOff, Pencil, Plus, Trash2, UserRoundX } from 'lucide-react'
import { CategoryEditor } from '../../components/NewCategory'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Avatar, InviteCard, PhotoPicker } from '../../components/groupParts'
import { Button, ErrorMessage, RowLink, SelectField, TextField, Toggle } from '../../components/ui'
import { newId, nowIso } from '../../lib/db'
import { isLiquid, ownAccounts } from '../../lib/finance'
import {
  deleteGroupForEveryone,
  groupEmojis,
  groupFixedCategories,
  groupLabels,
  leaveGroup,
  removeGroupLabel,
  saveFixedCategory,
  saveGroupLabel,
  saveRecords,
  updateGroupPrefs,
  useGroup,
  type GroupView,
} from '../../lib/groups'
import type { GroupCategory } from '../../lib/db'
import { useData } from '../../lib/useData'

/** persone, nome del gruppo, come entra nei tuoi conti, invito, uscita */
export function GroupSettingsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const view = useGroup(id)
  const data = useData()
  const [name, setName] = useState<string | null>(null)
  const [emoji, setEmoji] = useState<string | null>(null)
  const [newPerson, setNewPerson] = useState('')
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')

  useEffect(() => {
    if (location.hash === '#invita') document.getElementById('invita')?.scrollIntoView()
  }, [view])

  if (view === undefined || !data) return <Splash />
  if (view === null) return <Navigate to="/gruppi" replace />
  const { group, state } = view
  const me = group.memberId
  const accounts = ownAccounts(data).filter(isLiquid)
  const currentName = name ?? state.info.name
  const currentEmoji = emoji ?? state.info.emoji

  function done(msg: string) {
    setSaved(msg)
    setTimeout(() => setSaved(''), 2000)
  }

  async function saveInfo() {
    if (!currentName.trim()) return setError('Il gruppo deve avere un nome.')
    setError('')
    await saveRecords(id, [{ ...state.info, name: currentName.trim(), emoji: currentEmoji }])
    done('Nome salvato')
  }

  async function addPerson() {
    if (!newPerson.trim()) return
    await saveRecords(id, [{ type: 'member', id: newId(), name: newPerson.trim(), joinedAt: nowIso() }])
    setNewPerson('')
    done('Persona aggiunta')
  }

  async function rename() {
    if (!renaming?.name.trim()) return
    const m = state.members.find((x) => x.id === renaming.id)
    if (m) await saveRecords(id, [{ ...m, name: renaming.name.trim() }])
    setRenaming(null)
  }

  /** si può togliere solo chi è in pari: altrimenti i conti degli altri non tornerebbero più */
  async function removePerson(memberId: string) {
    const m = state.members.find((x) => x.id === memberId)
    if (!m) return
    const balance = state.balances.get(memberId) ?? 0
    if (balance !== 0) {
      setError(`${m.name} non è in pari: prima bisogna sistemare i suoi conti. Le spese vecchie restano.`)
      return
    }
    if (!confirm(`Togliere ${m.name} dal gruppo? Il nome resta sulle spese vecchie.`)) return
    setError('')
    await saveRecords(id, [{ ...m, left: true }])
    done('Persona tolta')
  }

  return (
    <Screen title="Persone e impostazioni" back={`/gruppi/${id}`}>
      <div className="space-y-6">
        <section>
          <div className="divide-y divide-line rounded-2xl bg-card">
            {state.members.map((m) =>
              renaming?.id === m.id ? (
                <div key={m.id} className="flex gap-2 p-3">
                  <input
                    value={renaming.name}
                    onChange={(e) => setRenaming({ id: m.id, name: e.target.value })}
                    aria-label="Nuovo nome"
                    autoFocus
                    className="h-12 min-w-0 flex-1 rounded-xl border border-line px-3 text-base outline-none focus:border-brand"
                  />
                  <Button onClick={rename}>Salva</Button>
                </div>
              ) : (
                <div key={m.id} className="flex items-center gap-3 py-2 pr-2 pl-4">
                  <Link to={`/gruppi/${id}/persona/${m.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                    <Avatar name={m.name} me={m.id === me} tone={state.tone(m.id)} photo={state.photo(m.id)} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-base font-semibold">
                      {m.name}
                      {m.id === me && <span className="font-normal text-muted"> (tu)</span>}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setRenaming({ id: m.id, name: m.name })}
                    aria-label={`Cambia il nome di ${m.name}`}
                    className="grid size-11 place-items-center rounded-full hover:bg-fill"
                  >
                    <Pencil className="size-5" />
                  </button>
                  {m.id !== me && (
                    <button type="button" onClick={() => removePerson(m.id)} aria-label={`Togli ${m.name} dal gruppo`} className="grid size-11 place-items-center rounded-full text-muted hover:bg-fill">
                      <UserRoundX className="size-5" />
                    </button>
                  )}
                </div>
              ),
            )}
          </div>
          {state.allMembers.some((m) => m.left) && (
            <div className="mt-2 rounded-2xl bg-card p-4 text-base">
              <p className="font-semibold">Tolte dal gruppo</p>
              {state.allMembers
                .filter((m) => m.left)
                .map((m) => (
                  <div key={m.id} className="mt-1 flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-muted">{m.name}</span>
                    <button type="button" onClick={() => saveRecords(id, [{ ...m, left: false }])} className="min-h-11 shrink-0 px-1 font-semibold text-brand-ink">
                      Rimetti
                    </button>
                  </div>
                ))}
            </div>
          )}
          <div className="mt-2 flex gap-2">
            <input
              value={newPerson}
              onChange={(e) => setNewPerson(e.target.value)}
              placeholder="Aggiungi una persona"
              aria-label="Nome della persona da aggiungere"
              className="h-12 min-w-0 flex-1 rounded-xl bg-card px-4 text-base outline-none focus:ring-2 focus:ring-brand/30"
            />
            <Button onClick={addPerson} disabled={!newPerson.trim()} aria-label="Aggiungi" className="px-4">
              <Plus className="size-5" aria-hidden="true" />
            </Button>
          </div>
        </section>

        {saved && <p className="rounded-xl bg-brand-soft p-3 text-base text-good-ink">✓ {saved}</p>}
        {error && <ErrorMessage>{error}</ErrorMessage>}

        <section id="invita">
          <InviteCard group={group} />
        </section>

        {accounts.length > 0 && (
          <section>
            <div className="space-y-4 rounded-2xl bg-card p-4">
              <Toggle
                checked={group.mirror}
                onChange={(v) => updateGroupPrefs(id, { mirror: v, accountId: group.accountId ?? accounts[0]?.id })}
                label="La mia parte conta nel mio mese"
              />
              {group.mirror && (
                <SelectField label="Quando pago io, i soldi escono da" value={group.accountId ?? accounts[0]?.id} onChange={(e) => updateGroupPrefs(id, { accountId: e.target.value })}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.emoji} {a.name}
                    </option>
                  ))}
                </SelectField>
              )}
            </div>
          </section>
        )}

        <GroupLabels view={view} />

        {/* foto e dati per ricevere i soldi sono tuoi, non del gruppo: si cambiano nel profilo e valgono per tutti i gruppi */}
        <section className="overflow-hidden rounded-2xl bg-card">
          <RowLink to="/impostazioni/profilo" detail="Si cambiano nel tuo profilo e valgono per tutti i gruppi">
            La tua foto e come ricevere i soldi
          </RowLink>
        </section>

        <section>
          <div className="space-y-3 rounded-2xl bg-card p-4">
            <PhotoPicker
              what="la foto del gruppo"
              square
              photo={state.info.photo}
              fallback={<span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-friends-soft text-[2.5rem] leading-none" aria-hidden="true">{currentEmoji}</span>}
              onChange={async (p) => {
                const { photo: _old, ...info } = state.info
                await saveRecords(id, [p ? { ...info, photo: p } : info])
              }}
            />
            <TextField label="Nome del gruppo" value={currentName} onChange={(e) => setName(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {groupEmojis.map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => setEmoji(x)}
                  aria-pressed={currentEmoji === x}
                  className={`grid size-12 place-items-center rounded-xl text-2xl ${currentEmoji === x ? 'bg-brand-soft ring-2 ring-brand' : 'bg-fill'}`}
                >
                  {x}
                </button>
              ))}
            </div>
            <Button variant="secondary" onClick={saveInfo} className="w-full">
              Salva nome e simbolo
            </Button>
          </div>
        </section>

        <section className="space-y-2">
          <Button
            variant="secondary"
            className="w-full"
            onClick={async () => {
              if (!confirm('Uscire dal gruppo? Gli altri continuano a vederlo. Potrai rientrare con il codice.')) return
              await leaveGroup(id)
              navigate('/gruppi', { replace: true })
            }}
          >
            Esci dal gruppo
          </Button>
          <Button
            variant="danger"
            className="w-full"
            onClick={async () => {
              if (!confirm('Eliminare il gruppo PER TUTTI? Spese e saldi spariranno anche dalle app degli altri.')) return
              if (!confirm('Sicuro? Non si può annullare.')) return
              try {
                await deleteGroupForEveryone(id)
                navigate('/gruppi', { replace: true })
              } catch (e) {
                setError((e as Error).message)
              }
            }}
          >
            Elimina il gruppo per tutti
          </Button>
        </section>
      </div>
    </Screen>
  )
}

const howMany = (n: number) => (n === 0 ? 'Nessuna spesa' : n === 1 ? 'Una spesa' : `${n} spese`)

/**
 * Le categorie delle spese del gruppo, come in Profilo → Categorie: le otto fisse si rinominano, cambiano icona e si
 * nascondono dalle scelte; quelle scritte da voi si aggiungono, si cambiano (anche nelle spese che le usano) e si
 * tolgono. Vale per tutti nel gruppo, e ogni cambio ha «Annulla».
 */
function GroupLabels({ view }: { view: GroupView }) {
  const { group, state } = view
  const fixed = groupFixedCategories(state.info, state.expenses)
  const labels = groupLabels(state.info, state.expenses)
  // quella che si sta cambiando: `f:` + chiave per una fissa, `c:` + nome per una vostra, 'nuova', o null
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function run(action: () => Promise<void>) {
    try {
      setError('')
      await action()
      setEditing(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const row = (key: string, emoji: string, name: string, count: number, actions: ReactNode) => (
    <div key={key} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
      <span className="shrink-0 text-[1.375rem] leading-none" aria-hidden="true">
        {emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">{name}</span>
        <span className="block text-sm text-muted">{howMany(count)}</span>
      </span>
      {actions}
    </div>
  )
  const iconButton = (label: string, onClick: () => void, icon: ReactNode) => (
    <button type="button" onClick={onClick} aria-label={label} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-fill">
      {icon}
    </button>
  )
  const editor = (key: string, name: string, emoji: string, onSubmit: (v: { name: string; emoji: string }) => Promise<void>) => (
    <div key={key} className="p-3">
      <CategoryEditor label="Nome della categoria" initialName={name} initialEmoji={emoji} submitLabel="Salva" onSubmit={(v) => run(() => onSubmit(v))} onCancel={() => setEditing(null)} />
    </div>
  )
  const hidden = fixed.filter((c) => c.hidden)

  return (
    <section>
      <h2 className="mb-2 px-1 text-lg font-extrabold tracking-tight">Categorie delle spese</h2>
      <div className="divide-y divide-line rounded-2xl bg-card">
        {fixed
          .filter((c) => !c.hidden)
          .map((c) =>
            editing === `f:${c.key}`
              ? editor(c.key, c.label, c.emoji, (v) => saveFixedCategory(group.id, state, c.key, v))
              : row(
                  c.key,
                  c.emoji,
                  c.label,
                  c.count,
                  <>
                    {iconButton(`Cambia ${c.label}`, () => setEditing(`f:${c.key}`), <Pencil className="size-5" />)}
                    {c.key !== 'altro'
                      ? iconButton(`Nascondi ${c.label}`, () => run(() => saveFixedCategory(group.id, state, c.key as GroupCategory, { hidden: true })), <EyeOff className="size-5" />)
                      : <span className="size-11 shrink-0" aria-hidden="true" />}
                  </>,
                ),
          )}
        {labels.map((c) =>
          editing === `c:${c.name}`
            ? editor(c.name, c.name, c.emoji, (v) => saveGroupLabel(group.id, state, c.name, v))
            : row(
                `c:${c.name}`,
                c.emoji,
                c.name,
                c.count,
                <>
                  {iconButton(`Cambia ${c.name}`, () => setEditing(`c:${c.name}`), <Pencil className="size-5" />)}
                  {iconButton(`Togli ${c.name}`, () => run(() => removeGroupLabel(group.id, state, c.name)), <Trash2 className="size-5" />)}
                </>,
              ),
        )}
      </div>
      {hidden.length > 0 && (
        <div className="mt-2 rounded-2xl bg-card p-4 text-base">
          <p className="font-semibold">Nascoste dalle scelte</p>
          {hidden.map((c) => (
            <div key={c.key} className="mt-1 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-muted">
                {c.emoji} {c.label}
              </span>
              <button type="button" onClick={() => run(() => saveFixedCategory(group.id, state, c.key, { hidden: false }))} className="min-h-11 shrink-0 px-1 font-semibold text-brand-ink">
                Rimetti
              </button>
            </div>
          ))}
        </div>
      )}
      {editing === 'nuova' ? (
        <CategoryEditor label="Nuova categoria" onSubmit={(v) => run(() => saveGroupLabel(group.id, state, null, v))} onCancel={() => setEditing(null)} />
      ) : (
        <Button variant="secondary" onClick={() => setEditing('nuova')} className="mt-2 w-full">
          <Plus className="size-5" aria-hidden="true" />
          Nuova categoria
        </Button>
      )}
      <p className="mt-2 px-1 text-sm text-muted">Valgono per tutti nel gruppo. Una categoria nascosta resta sulle spese che la usano già.</p>
      {error && (
        <div className="mt-2">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </section>
  )
}

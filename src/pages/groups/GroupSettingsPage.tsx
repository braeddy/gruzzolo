import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { Pencil, Plus, UserRoundX } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Avatar, InviteCard, PhotoPicker } from '../../components/groupParts'
import { Button, ErrorMessage, SelectField, TextField, Toggle } from '../../components/ui'
import { newId, nowIso, setSetting, type PayInfo } from '../../lib/db'
import { isLiquid, ownAccounts } from '../../lib/finance'
import {
  cleanIban,
  deleteGroupForEveryone,
  formatIban,
  groupEmojis,
  leaveGroup,
  paypalName,
  saveRecords,
  shareMyPayment,
  shareMyPhoto,
  updateGroupPrefs,
  useGroup,
  validIban,
} from '../../lib/groups'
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
                  <Avatar name={m.name} me={m.id === me} tone={state.tone(m.id)} photo={state.photo(m.id)} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-base font-semibold">
                    {m.name}
                    {m.id === me && <span className="font-normal text-muted"> (tu)</span>}
                  </span>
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

        <section>
          <h2 className="mb-2 px-1 text-lg font-bold">La tua foto</h2>
          <div className="rounded-2xl bg-card p-4">
            <PhotoPicker
              what="la tua foto"
              photo={data.settings.groupPhoto ?? undefined}
              fallback={<Avatar name={state.fullName(me)} tone={state.tone(me)} size="xl" />}
              onChange={async (p) => {
                await setSetting('groupPhoto', p)
                await shareMyPhoto(p)
              }}
            />
            <p className="mt-3 text-sm text-muted">La vedono le persone di tutti i tuoi gruppi, al posto dell’iniziale.</p>
          </div>
        </section>

        <PaymentCard current={data.settings.payment} />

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

/** i tuoi dati per ricevere i soldi: valgono per tutti i tuoi gruppi e finiscono nei promemoria */
function PaymentCard({ current }: { current: PayInfo | null }) {
  const [paypal, setPaypal] = useState(current?.paypal ?? '')
  const [iban, setIban] = useState(current?.iban ? formatIban(current.iban) : '')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  async function save() {
    setError('')
    const name = paypal.trim() ? paypalName(paypal) : null
    if (paypal.trim() && !name) return setError('Scrivi il tuo nome PayPal.me, per esempio paypal.me/MarioRossi.')
    if (iban.trim() && !validIban(iban)) return setError('L’IBAN non sembra giusto: controlla di averlo copiato tutto.')
    const pay: PayInfo | null = name || iban.trim() ? { ...(name ? { paypal: name } : {}), ...(iban.trim() ? { iban: cleanIban(iban) } : {}) } : null
    setBusy(true)
    try {
      await setSetting('payment', pay)
      await shareMyPayment(pay)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2 className="mb-2 px-1 text-lg font-bold">Come ricevere i soldi</h2>
      <div className="space-y-3 rounded-2xl bg-card p-4">
        <TextField
          label="PayPal.me"
          value={paypal}
          onChange={(e) => setPaypal(e.target.value)}
          placeholder="paypal.me/MarioRossi"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <TextField label="IBAN" value={iban} onChange={(e) => setIban(e.target.value)} placeholder="IT60 X054 2811 1010 0000 0123 456" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        <p className="text-sm text-muted">Li vedono solo le persone dei tuoi gruppi: compaiono nei promemoria e quando ti devono dei soldi.</p>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button variant="secondary" onClick={save} busy={busy} className="w-full">
          {saved ? 'Salvato' : 'Salva'}
        </Button>
      </div>
    </section>
  )
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Copy, Plus, UserPlus, X } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { icons } from '../../components/icons'
import { BalanceText } from '../../components/groupParts'
import { Button, ButtonLink, ErrorMessage, IconTile, Notice, TextField } from '../../components/ui'
import { formatCode } from '../../lib/crypto'
import { isLiquid, ownAccounts } from '../../lib/finance'
import { createGroup, groupEmojis, joinGroup, previewGroup, useGroupList, type GroupPreview, type GroupView } from '../../lib/groups'
import { eur } from '../../lib/money'
import { useData } from '../../lib/useData'

/** elenco dei gruppi di spese condivise */
export function GroupsPage() {
  const list = useGroupList()
  if (!list) return <Splash />
  const credit = list.reduce((s, v) => s + Math.max(0, v.state.myBalance), 0)
  const debt = list.reduce((s, v) => s + Math.max(0, -v.state.myBalance), 0)
  return (
    <Screen wide title="Gruppi" subtitle="Spese divise con amici e famiglia">
      {list.length === 0 ? (
        <div className="mx-auto max-w-md rounded-2xl border border-line bg-card p-5 shadow-card">
          <IconTile icon={icons.gruppi} tone="friends" size="lg" />
          <h2 className="mt-3 text-xl font-bold">Dividete le spese senza fatica</h2>
          <ol className="mt-3 space-y-3 text-base">
            {[
              ['Crea il gruppo', 'Casa, vacanza, cene: un gruppo per ogni giro di spese.'],
              ['Manda l’invito', 'Un link su WhatsApp: chi lo tocca entra e sceglie il suo nome.'],
              ['Segnate chi paga', 'Lo vedono tutti subito, e Gruzzolo calcola chi deve quanto a chi.'],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-friends-soft text-sm font-bold text-friends-ink" aria-hidden="true">
                  {i + 1}
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-5 space-y-2">
            <ButtonLink to="/gruppi/nuovo" className="w-full">
              <Plus className="size-5" aria-hidden="true" />
              Crea un gruppo
            </ButtonLink>
            <ButtonLink to="/gruppi/entra" variant="secondary" className="w-full">
              <UserPlus className="size-5" aria-hidden="true" />
              Ho un codice di invito
            </ButtonLink>
          </div>
        </div>
      ) : (
        <>
          {(credit > 0 || debt > 0) && (
            <dl className="mb-3 grid grid-cols-2 gap-2 md:max-w-md">
              <div className="rounded-2xl bg-saved-soft p-3.5">
                <dt className="text-base font-semibold text-saved-ink">Ti devono</dt>
                <dd className="text-2xl font-extrabold">{eur(credit, { round: true })}</dd>
              </div>
              <div className="rounded-2xl bg-out-soft p-3.5">
                <dt className="text-base font-semibold text-out-ink">Devi</dt>
                <dd className="text-2xl font-extrabold">{eur(debt, { round: true })}</dd>
              </div>
            </dl>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((v) => (
              <GroupCard key={v.group.id} view={v} />
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2 md:max-w-md">
            <ButtonLink to="/gruppi/nuovo" size="sm" className="min-h-12 px-2">
              <Plus className="size-5" aria-hidden="true" />
              Nuovo gruppo
            </ButtonLink>
            <ButtonLink to="/gruppi/entra" size="sm" variant="secondary" className="min-h-12 px-2">
              Ho un codice
            </ButtonLink>
          </div>
        </>
      )}
    </Screen>
  )
}

function GroupCard({ view }: { view: GroupView }) {
  const { group, state, unread, loaded } = view
  return (
    <Link to={`/gruppi/${group.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-4 shadow-card hover:bg-fill/40 active:bg-fill">
      <IconTile icon={loaded ? state.info.emoji : group.emoji} tone="friends" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-lg font-bold">{loaded ? state.info.name : group.name}</span>
          {unread > 0 && <span className="shrink-0 rounded-full bg-friends px-2 py-0.5 text-xs font-bold text-white">{unread} nuove</span>}
        </span>
        <span className="block truncate text-sm text-muted">
          {loaded ? `${state.members.length} ${state.members.length === 1 ? 'persona' : 'persone'} · ${eur(state.total, { round: true })} di spese` : 'Carico le spese…'}
        </span>
      </span>
      {loaded && <BalanceText balance={state.myBalance} />}
    </Link>
  )
}

/** crea un gruppo: nome, simbolo, tu e (se vuoi) gli altri */
export function GroupNewPage() {
  const data = useData()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState(groupEmojis[0])
  const [myName, setMyName] = useState<string | null>(null)
  const [others, setOthers] = useState<string[]>([''])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!data) return <Splash />
  const me = myName ?? data.settings.profile.name

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Dai un nome al gruppo, per esempio «Casa» o «Vacanza Grecia».')
    if (!me.trim()) return setError('Scrivi il tuo nome: così gli altri sanno chi ha pagato.')
    setBusy(true)
    setError('')
    try {
      const g = await createGroup({
        name: name.trim(),
        emoji,
        myName: me.trim(),
        others: others.map((o) => o.trim()).filter(Boolean),
        accountId: ownAccounts(data!).find(isLiquid)?.id,
      })
      navigate(`/gruppi/${g.id}?invita=1`, { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Screen title="Nuovo gruppo" back="/gruppi">
      <form onSubmit={submit} className="space-y-6">
        <TextField label="Nome del gruppo" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Casa, Vacanza Grecia, Cene" />
        <fieldset>
          <legend className="mb-2 text-base font-semibold">Simbolo</legend>
          <div className="flex flex-wrap gap-2">
            {groupEmojis.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => setEmoji(x)}
                aria-pressed={emoji === x}
                className={`grid size-12 place-items-center rounded-xl border text-2xl ${emoji === x ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-card'}`}
              >
                {x}
              </button>
            ))}
          </div>
        </fieldset>
        <TextField label="Il tuo nome nel gruppo" value={me} onChange={(e) => setMyName(e.target.value)} placeholder="Es. Marco" />
        <fieldset>
          <legend className="text-base font-semibold">Chi altro c’è?</legend>
          <p className="mb-2 text-sm text-muted">Facoltativo: potete aggiungervi anche dopo. Va bene anche chi non usa l’app (le sue spese le segnate voi).</p>
          <div className="space-y-2">
            {others.map((o, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={o}
                  onChange={(e) => setOthers(others.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={`Persona ${i + 1}`}
                  aria-label={`Nome della persona ${i + 1}`}
                  className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-card px-4 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                />
                {others.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOthers(others.filter((_, j) => j !== i))}
                    aria-label={`Togli la persona ${i + 1}`}
                    className="grid size-12 shrink-0 place-items-center rounded-xl border border-line bg-card"
                  >
                    <X className="size-5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <Button variant="secondary" onClick={() => setOthers([...others, ''])} className="mt-2 w-full">
            <Plus className="size-5" aria-hidden="true" />
            Aggiungi una persona
          </Button>
        </fieldset>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" busy={busy} className="w-full">
          Crea il gruppo
        </Button>
      </form>
    </Screen>
  )
}

/** entra in un gruppo con il codice ricevuto, poi scegli chi sei */
export function GroupJoinPage() {
  const data = useData()
  const navigate = useNavigate()
  const [code, setCode] = useState(() => decodeURIComponent(location.hash.slice(1)))
  const fromLink = useRef(code.replace(/[^0-9a-z]/gi, '').length === 24)
  const [preview, setPreview] = useState<GroupPreview | null>(null)
  const [choice, setChoice] = useState('')
  const [newName, setNewName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function look() {
    setBusy(true)
    setError('')
    try {
      setPreview(await previewGroup(code))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // arrivando dal link dell'invito il codice c'è già: si passa subito a "chi sei?"
  useEffect(() => {
    if (fromLink.current) {
      fromLink.current = false
      look()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!data) return <Splash />
  const name = newName ?? data.settings.profile.name
  // su iPhone il link si apre in Safari, che ha dati separati dall'app installata sulla schermata Home
  const inSafari = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches && !(navigator as { standalone?: boolean }).standalone

  async function find(e: FormEvent) {
    e.preventDefault()
    await look()
  }

  async function join() {
    if (!preview) return
    if (!choice) return setError('Scegli chi sei.')
    if (choice === 'nuovo' && !name.trim()) return setError('Scrivi il tuo nome.')
    setBusy(true)
    setError('')
    try {
      const g = await joinGroup(preview, choice === 'nuovo' ? { newName: name.trim() } : { memberId: choice }, ownAccounts(data!).find(isLiquid)?.id)
      navigate(`/gruppi/${g.id}`, { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Screen title="Entra in un gruppo" back="/gruppi">
      {!preview ? (
        <form onSubmit={find} className="space-y-4">
          <p className="text-base">Scrivi o incolla il codice che ti hanno mandato (24 caratteri).</p>
          <TextField
            label="Codice di invito"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <Button type="submit" busy={busy} disabled={code.replace(/[^0-9a-z]/gi, '').length < 24} className="w-full">
            Continua
          </Button>
        </form>
      ) : (
        <div className="space-y-5">
          {inSafari && (
            <Notice>
              <strong>Hai già Gruzzolo sulla schermata Home?</strong> Copia il codice e aprilo da lì (Gruppi → «Ho un codice»): Safari e l’app tengono dati separati.
              <button
                type="button"
                className="mt-2 flex min-h-11 items-center gap-1.5 font-semibold underline"
                onClick={async () => {
                  await navigator.clipboard?.writeText(formatCode(preview.code)).catch(() => {})
                  setCopied(true)
                }}
              >
                <Copy className="size-4" aria-hidden="true" />
                {copied ? 'Codice copiato' : 'Copia il codice'}
              </button>
            </Notice>
          )}
          <div className="rounded-2xl border border-line bg-card p-4 text-center shadow-card">
            <p className="text-sm text-muted">Stai entrando in</p>
            <p className="mt-1 text-2xl font-bold">
              {preview.state.info.emoji} {preview.state.info.name}
            </p>
            <p className="mt-1 text-sm text-muted">
              {preview.state.members.length} persone · codice {formatCode(preview.code).slice(0, 9)}…
            </p>
          </div>
          <fieldset>
            <legend className="mb-2 text-lg font-bold">Chi sei?</legend>
            <div className="space-y-2" role="radiogroup">
              {[...preview.state.members.map((m) => ({ id: m.id, label: m.name })), { id: 'nuovo', label: 'Non sono nella lista' }].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={choice === o.id}
                  onClick={() => setChoice(o.id)}
                  className={`flex h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-lg font-semibold ${choice === o.id ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line bg-card'}`}
                >
                  <span className={`grid size-6 place-items-center rounded-full border-2 ${choice === o.id ? 'border-brand' : 'border-line'}`} aria-hidden="true">
                    {choice === o.id && <span className="size-3 rounded-full bg-brand" />}
                  </span>
                  {o.label}
                </button>
              ))}
            </div>
          </fieldset>
          {choice === 'nuovo' && <TextField label="Il tuo nome" value={name} onChange={(e) => setNewName(e.target.value)} placeholder="Es. Giulia" />}
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <Button onClick={join} busy={busy} className="w-full">
            Entra nel gruppo
          </Button>
        </div>
      )}
    </Screen>
  )
}

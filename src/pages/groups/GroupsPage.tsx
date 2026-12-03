import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Copy, FileUp, Plus, X } from 'lucide-react'
import { HeaderLink, Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { AvatarStack, BalancePill } from '../../components/groupParts'
import { shortDate } from '../../lib/dates'
import { eur } from '../../lib/money'
import { safePhoto } from '../../lib/photo'
import { Button, ButtonLink, Chip, ErrorMessage, Notice, TextField } from '../../components/ui'
import { formatCode } from '../../lib/crypto'
import { isLiquid, ownAccounts } from '../../lib/finance'
import { addImported, createGroup, groupEmojis, joinGroup, previewGroup, useGroupList, type GroupPreview, type GroupView } from '../../lib/groups'
import { importedBalances, readImportFile, type ImportedGroup } from '../../lib/groupImport'
import { useData } from '../../lib/useData'

/** elenco dei gruppi di spese condivise */
export function GroupsPage() {
  const list = useGroupList()
  if (!list) return <Splash />
  return (
    <Screen
      title="Gruppi"
      right={
        list.length > 0 ? (
          <HeaderLink to="/gruppi/nuovo" label="Nuovo gruppo">
            <Plus className="size-7" strokeWidth={2} />
          </HeaderLink>
        ) : undefined
      }
    >
      {list.length === 0 ? (
        <div className="pt-6">
          <p className="px-1 text-center text-lg text-muted">Casa, vacanze, cene: ognuno segna quello che paga e AuraGruzzolo calcola chi deve quanto a chi.</p>
          <div className="mt-6 space-y-2">
            <ButtonLink to="/gruppi/nuovo" className="w-full">
              <Plus className="size-5" aria-hidden="true" />
              Crea un gruppo
            </ButtonLink>
            <ButtonLink to="/gruppi/entra" variant="secondary" className="w-full">
              Ho un codice di invito
            </ButtonLink>
          </div>
        </div>
      ) : (
        <>
          <Totals list={list} />
          <div className="mt-3 space-y-3">
            {list.map((v) => (
              <GroupCard key={v.group.id} view={v} />
            ))}
          </div>
          <Link to="/gruppi/entra" className="mt-3 flex min-h-11 w-fit items-center px-1 text-base font-medium text-brand-ink">
            Ho un codice di invito
          </Link>
        </>
      )}
    </Screen>
  )
}

/** il riquadro scuro in cima: in tutti i gruppi insieme, quanto ti devono e quanto devi */
function Totals({ list }: { list: GroupView[] }) {
  const loaded = list.filter((v) => v.loaded)
  if (!loaded.length) return null
  const owed = loaded.reduce((s, v) => s + Math.max(0, v.state.myBalance), 0)
  const owe = loaded.reduce((s, v) => s + Math.max(0, -v.state.myBalance), 0)
  return (
    <section className="hero-surface hero-friends rounded-3xl p-5">
      <p className="text-base text-white/75">{list.length === 1 ? 'Nel tuo gruppo' : `In tutti i tuoi ${list.length} gruppi`}</p>
      {owed === 0 && owe === 0 ? (
        <p className="mt-1 text-[2.25rem] leading-tight font-extrabold tracking-tight">Sei in pari con tutti</p>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div>
            <p className="text-base text-white/75">Ti devono</p>
            <p className={`text-[2.5rem] leading-none font-extrabold tracking-[-0.03em] tabular-nums ${owed ? 'text-hero-saved' : 'text-white/45'}`}>{eur(owed, { round: owed >= 10000 || !owed })}</p>
          </div>
          <div>
            <p className="text-base text-white/75">Devi</p>
            <p className={`text-[2.5rem] leading-none font-extrabold tracking-[-0.03em] tabular-nums ${owe ? 'text-hero-out' : 'text-white/45'}`}>{eur(owe, { round: owe >= 10000 || !owe })}</p>
          </div>
        </div>
      )}
    </section>
  )
}

/** un gruppo come scheda: simbolo grande, le facce di chi c'è, quanto avete speso e il tuo saldo */
function GroupCard({ view }: { view: GroupView }) {
  const { group, state, unread, loaded } = view
  const lastDate = state.expenses.reduce((d, x) => (x.date > d ? x.date : d), '')
  return (
    <Link to={`/gruppi/${group.id}`} className="block rounded-3xl bg-card p-4 hover:bg-fill/60 active:bg-fill">
      <span className="flex items-center gap-3">
        {loaded && safePhoto(state.info.photo) ? (
          <img src={safePhoto(state.info.photo)} alt="" aria-hidden="true" className="size-14 shrink-0 rounded-2xl object-cover" />
        ) : (
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-friends-soft text-[2rem] leading-none" aria-hidden="true">
            {loaded ? state.info.emoji : group.emoji}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[1.375rem] leading-tight font-extrabold tracking-tight">{loaded ? state.info.name : group.name}</span>
            {unread > 0 && (
              <span className="shrink-0 rounded-full bg-friends px-2 text-sm font-semibold text-white" aria-label={`${unread} novità`}>
                {unread}
              </span>
            )}
          </span>
          {loaded ? (
            <span className="mt-1 flex items-center gap-2">
              <AvatarStack members={state.members} me={group.memberId} tone={state.tone} />
              <span className="truncate text-sm text-muted">
                {state.members.length} {state.members.length === 1 ? 'persona' : 'persone'}
              </span>
            </span>
          ) : (
            <span className="block text-sm text-muted">Carico le spese…</span>
          )}
        </span>
      </span>
      {loaded && (
        <span className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
          <span className="min-w-0 text-sm text-muted">
            {state.total > 0 ? (
              <>
                Spesi <strong className="font-bold text-ink tabular-nums">{eur(state.total, { round: true })}</strong>
                {lastDate && <> · ultima spesa {shortDate(lastDate)}</>}
              </>
            ) : (
              'Ancora nessuna spesa'
            )}
          </span>
          <BalancePill balance={state.myBalance} />
        </span>
      )}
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
  // un gruppo portato da Splid o Splitwise: persone, spese e rimborsi già pronti, manca solo chi sei tu
  const [imported, setImported] = useState<ImportedGroup | null>(null)
  const [mine, setMine] = useState<string | null>(null)
  if (!data) return <Splash />
  const me = imported ? (mine ?? '') : (myName ?? data.settings.profile.name)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Dai un nome al gruppo, per esempio «Casa» o «Vacanza Grecia».')
    if (imported && !mine) return setError('Tocca il tuo nome: così le tue spese diventano tue.')
    if (!me.trim()) return setError('Scrivi il tuo nome: così gli altri sanno chi ha pagato.')
    setBusy(true)
    setError('')
    try {
      const g = await createGroup({
        name: name.trim(),
        emoji,
        myName: me.trim(),
        others: imported ? imported.people.filter((p) => p !== mine) : others.map((o) => o.trim()).filter(Boolean),
        accountId: ownAccounts(data!).find(isLiquid)?.id,
      })
      if (imported) await addImported(g.id, imported)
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
                className={`grid size-12 place-items-center rounded-xl text-2xl ${emoji === x ? 'bg-brand-soft ring-2 ring-brand' : 'bg-card'}`}
              >
                {x}
              </button>
            ))}
          </div>
        </fieldset>
        {imported ? (
          <ImportPreview imported={imported} mine={mine} onMine={setMine} onCancel={() => (setImported(null), setMine(null))} />
        ) : (
          <>
            <TextField label="Il tuo nome nel gruppo" value={me} onChange={(e) => setMyName(e.target.value)} placeholder="Es. Marco" />
            <fieldset>
              <legend className="text-base font-semibold">Chi altro c’è?</legend>
              <p className="mb-2 text-sm text-muted">Anche dopo, e anche chi non usa l’app: le sue spese le segnate voi.</p>
              <div className="space-y-2">
                {others.map((o, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      value={o}
                      onChange={(e) => setOthers(others.map((x, j) => (j === i ? e.target.value : x)))}
                      placeholder={`Persona ${i + 1}`}
                      aria-label={`Nome della persona ${i + 1}`}
                      className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-field px-4 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                    />
                    {others.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setOthers(others.filter((_, j) => j !== i))}
                        aria-label={`Togli la persona ${i + 1}`}
                        className="grid size-12 shrink-0 place-items-center rounded-xl text-muted"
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
            <ImportButton
              onRead={(g) => {
                setImported(g)
                setMine(g.people.find((p) => p.trim().toLowerCase() === data.settings.profile.name.trim().toLowerCase()) ?? null)
                if (!name.trim() && g.name) setName(g.name)
                setError('')
              }}
              onError={setError}
            />
          </>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" busy={busy} className="w-full">
          Crea il gruppo
        </Button>
      </form>
    </Screen>
  )
}

/** «Ce l'hai già su Splid o Splitwise?»: si sceglie il file esportato e si legge sul telefono, senza mandarlo da nessuna parte */
function ImportButton({ onRead, onError }: { onRead: (g: ImportedGroup) => void; onError: (message: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function pick(file?: File) {
    if (!file) return
    setBusy(true)
    try {
      const g = await readImportFile(file)
      if (!g.expenses.length && !g.payments.length) throw new Error('Nel file non trovo spese da importare.')
      onRead(g)
    } catch (e) {
      onError((e as Error).message || 'Non riesco a leggere questo file.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="rounded-2xl bg-card p-4">
      <h2 className="text-lg font-bold">Ce l’hai già su Splid o Splitwise?</h2>
      <p className="mt-1 text-base text-muted">Splid: dal gruppo esporta il riepilogo in PDF. Splitwise: esporta il gruppo in CSV. Persone, spese e rimborsi arrivano qui.</p>
      <input ref={input} type="file" accept=".pdf,.csv,application/pdf,text/csv" className="hidden" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />
      <Button variant="secondary" busy={busy} onClick={() => input.current?.click()} className="mt-3 w-full">
        {!busy && <FileUp className="size-5" aria-hidden="true" />}
        {busy ? 'Leggo il file…' : 'Importa da un file'}
      </Button>
    </section>
  )
}

/** quello che è stato letto: da confrontare con l'altra app prima di creare il gruppo. Manca solo: chi sei tu? */
function ImportPreview({ imported: g, mine, onMine, onCancel }: { imported: ImportedGroup; mine: string | null; onMine: (name: string) => void; onCancel: () => void }) {
  const balances = importedBalances(g)
  const dates = [...g.expenses.map((e) => e.date), ...g.payments.map((p) => p.date)].sort()
  const rimborsi = g.payments.filter((p) => !p.rounding).length
  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-card p-4">
        <h2 className="text-lg font-bold">Da {g.source}</h2>
        <p className="mt-1 text-base">
          {g.expenses.length} {g.expenses.length === 1 ? 'spesa' : 'spese'}
          {rimborsi ? ` e ${rimborsi} ${rimborsi === 1 ? 'rimborso' : 'rimborsi'}` : ''}
          {dates.length ? `, dal ${shortDate(dates[0])} al ${shortDate(dates.at(-1)!)}` : ''}.
        </p>
        <p className="mt-3 text-sm font-semibold text-muted">Saldi alla fine: devono essere uguali a quelli di {g.source}</p>
        <ul className="mt-1 divide-y divide-line">
          {g.people.map((p) => (
            <li key={p} className="flex min-h-11 items-center justify-between gap-3 text-base">
              <span>{p}</span>
              <span className={`font-semibold tabular-nums ${balances[p] > 0 ? 'text-saved-ink' : balances[p] < 0 ? 'text-out-ink' : 'text-muted'}`}>
                {balances[p] > 0 ? `riceve ${eur(balances[p])}` : balances[p] < 0 ? `deve ${eur(-balances[p])}` : 'in pari'}
              </span>
            </li>
          ))}
        </ul>
        {g.notes.map((n) => (
          <p key={n} className="mt-2 text-sm text-muted">
            {n}
          </p>
        ))}
        {g.skipped.length > 0 && (
          <Notice tone="warn" className="mt-3">
            {g.skipped.length === 1 ? 'Una riga non l’ho importata' : `${g.skipped.length} righe non le ho importate`}: {g.skipped.slice(0, 5).join('; ')}
            {g.skipped.length > 5 ? '…' : '.'}
          </Notice>
        )}
      </div>
      <fieldset>
        <legend className="mb-2 px-1 text-base font-semibold">Chi sei tu?</legend>
        <div className="flex flex-wrap gap-2">
          {g.people.map((p) => (
            <Chip key={p} active={mine === p} onClick={() => onMine(p)}>
              {p}
            </Chip>
          ))}
        </div>
      </fieldset>
      <Button variant="secondary" size="sm" onClick={onCancel} className="w-full">
        Non importare, scrivo io le persone
      </Button>
    </section>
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
              <strong>Hai già AuraGruzzolo sulla schermata Home?</strong> Copia il codice e aprilo da lì (Gruppi → «Ho un codice»): Safari e l’app tengono dati separati.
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
          <p className="py-2 text-center text-2xl font-bold">
            {preview.state.info.emoji} {preview.state.info.name}
          </p>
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
                  className={`flex h-14 w-full items-center rounded-2xl px-4 text-left text-lg font-medium ${choice === o.id ? 'bg-brand text-white' : 'bg-card'}`}
                >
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

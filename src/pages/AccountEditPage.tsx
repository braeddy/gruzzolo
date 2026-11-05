import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { Button, ErrorMessage, MoneyField, SelectField, TextField, Toggle } from '../components/ui'
import { db, type AccountKind } from '../lib/db'
import { accountKinds, creatableAccountKinds } from '../lib/labels'
import { centsToInput, parseAmount } from '../lib/money'
import { createAccount, removeAccount } from '../lib/ops'
import { useData } from '../lib/useData'

const potEmojis = ['🐷', '🛟', '✈️', '🚗', '🏠', '💍', '🎓', '📱', '🎁', '🏖️', '👶', '🐶', '💻', '🎸', '🏍️', '🩺']

export function AccountEditPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const data = useData()
  const [loaded, setLoaded] = useState(!id)
  const [kind, setKind] = useState<AccountKind>((params.get('tipo') as AccountKind) || 'conto')
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState(accountKinds[kind].emoji)
  const [initial, setInitial] = useState('')
  const [target, setTarget] = useState('')
  const [deadline, setDeadline] = useState('')
  const [isEmergency, setIsEmergency] = useState(params.get('emergenza') === '1')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!data || loaded) return
    const a = data.accounts.find((x) => x.id === id)
    if (a) {
      setKind(a.kind)
      setName(a.name)
      setEmoji(a.emoji)
      setInitial(centsToInput(a.initialBalance))
      setTarget(a.target ? centsToInput(a.target) : '')
      setDeadline(a.deadline ?? '')
      setIsEmergency(!!a.isEmergency)
    }
    setLoaded(true)
  }, [data, id, loaded])

  if (!data || !loaded) return <Splash />
  const isPot = kind === 'salvadanaio'

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Dai un nome.')
    const fields = {
      name: name.trim(),
      kind,
      emoji,
      // un conto normale tiene la cifra che aveva: qui non si chiede più
      initialBalance: isPot || kind === 'risparmio' ? (parseAmount(initial) ?? 0) : (data?.accounts.find((a) => a.id === id)?.initialBalance ?? 0),
      target: isPot ? (parseAmount(target) ?? undefined) : undefined,
      deadline: isPot && deadline ? deadline : undefined,
      isEmergency: isPot ? isEmergency : undefined,
    }
    if (isEmergency) {
      // un solo fondo emergenza
      await db.accounts.filter((a) => !!a.isEmergency && a.id !== id).modify({ isEmergency: false })
    }
    if (id) {
      await db.accounts.update(id, fields)
      navigate(-1)
    } else {
      const a = await createAccount(fields)
      navigate(`/conti/${a.id}`, { replace: true })
    }
  }

  async function remove() {
    if (!id || !confirm('Eliminare? Se ci sono movimenti verrà solo nascosto, senza perdere lo storico.')) return
    await removeAccount(id)
    navigate(isPot ? '/obiettivi' : '/impostazioni/conti', { replace: true })
  }

  return (
    <Screen title={id ? 'Modifica' : isPot ? 'Nuovo salvadanaio' : 'Nuovo conto'} back={isPot ? '/obiettivi' : '/impostazioni/conti'}>
      <form onSubmit={submit} className="space-y-4">
        <SelectField
          label="Tipo"
          value={kind}
          onChange={(e) => {
            const k = e.target.value as AccountKind
            setKind(k)
            if (!id) setEmoji(accountKinds[k].emoji)
          }}
        >
          {creatableAccountKinds.map((k) => (
            <option key={k} value={k}>
              {accountKinds[k].emoji} {accountKinds[k].label}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Nome"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isPot ? 'Es. Vacanza in Giappone' : 'Es. Fineco, Revolut, Portafoglio'}
          autoFocus={!id}
        />
        {isPot && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Icona</legend>
            <div className="grid grid-cols-8 gap-1.5">
              {potEmojis.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  aria-pressed={emoji === e}
                  className={`grid aspect-square place-items-center rounded-xl text-2xl ${emoji === e ? 'bg-brand-soft ring-2 ring-brand' : 'bg-fill'}`}
                >
                  {e}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {isPot && <MoneyField label="Obiettivo da raggiungere" value={target} onChange={(e) => setTarget(e.target.value)} />}
        {isPot && (
          <TextField label="Entro quando (facoltativo)" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        )}
        {/* di un conto normale l'app non ha bisogno di sapere quanto c'è: guarda i movimenti del mese */}
        {(isPot || kind === 'risparmio') && (
          <MoneyField
            label="Quanto hai già messo da parte"
            value={initial}
            onChange={(e) => setInitial(e.target.value)}
            hint={id ? 'La cifra di partenza: i versamenti si aggiungono da soli.' : undefined}
          />
        )}
        {isPot && (
          <Toggle
            checked={isEmergency}
            onChange={setIsEmergency}
            label="È il mio fondo emergenza"
            hint="Soldi per imprevisti (auto rotta, perdita del lavoro). L’AI ne tiene conto in ogni consiglio."
          />
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" className="w-full">
          Salva
        </Button>
        {id && (
          <Button variant="danger" onClick={remove} className="w-full">
            Elimina
          </Button>
        )}
      </form>
    </Screen>
  )
}

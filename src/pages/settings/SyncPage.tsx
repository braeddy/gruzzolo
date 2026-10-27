import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Check, Copy, Laptop, RefreshCw, Smartphone } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, Card, ErrorMessage, Notice, TextField } from '../../components/ui'
import { formatCode, joinSync, startSync, stopSync, syncNow, useSyncState, useSyncStatus } from '../../lib/sync'

/** stessi dati su telefono, PC e tablet: un codice segreto collega i dispositivi */
export function SyncPage() {
  const state = useSyncState()
  const { status, message } = useSyncStatus()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  if (state === undefined) return <Splash />

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!state) return
    try {
      await navigator.clipboard.writeText(formatCode(state.code))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Non riesco a copiare: seleziona il codice e copialo a mano.')
    }
  }

  return (
    <Screen title="Sincronizzazione" back="/impostazioni">
      <div className="mb-4 flex items-center justify-center gap-3 py-2 text-brand" aria-hidden="true">
        <Smartphone className="size-9" />
        <RefreshCw className="size-5 text-muted" />
        <Laptop className="size-10" />
      </div>

      {state ? (
        <>
          <Card className="p-4">
            <p className="text-sm font-semibold text-muted">Il tuo codice di sincronizzazione</p>
            <p className="mt-2 flex flex-wrap gap-x-1 font-mono text-[19px] font-bold tracking-wide select-all">
              {formatCode(state.code)
                .split('-')
                .map((g, i, all) => (
                  <span key={i}>
                    {g}
                    {i < all.length - 1 ? '-' : ''}
                  </span>
                ))}
            </p>
            <Button variant="secondary" size="sm" onClick={copy} className="mt-3 w-full">
              {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              {copied ? 'Copiato' : 'Copia il codice'}
            </Button>
          </Card>
          <Notice className="mt-3">
            Sull’altro dispositivo apri Gruzzolo → Impostazioni → Sincronizzazione → «Ho già un codice» e incollalo. Mandatelo per esempio su WhatsApp a te
            stesso. <strong>Non darlo a nessun altro</strong>: chi lo ha vede i tuoi conti.
          </Notice>

          <Card className="mt-4 p-4 text-sm">
            <p>
              Stato:{' '}
              <strong>
                {status === 'in-corso'
                  ? 'sincronizzo…'
                  : status === 'ok'
                    ? 'tutto sincronizzato'
                    : status === 'offline'
                      ? 'offline'
                      : status === 'errore'
                        ? 'in pausa'
                        : 'attiva'}
              </strong>
            </p>
            {state.lastSync && <p className="text-muted">Ultima volta: {new Date(state.lastSync).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })}</p>}
            {message && status !== 'ok' && <p className="mt-1 text-warn-ink">{message}</p>}
            <Button size="sm" variant="secondary" busy={busy} onClick={() => run(() => syncNow())} className="mt-3 w-full">
              Sincronizza adesso
            </Button>
          </Card>

          <div className="mt-6 space-y-2">
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => confirm('Scollegare questo dispositivo? I dati restano qui e sugli altri dispositivi.') && run(() => stopSync(false))}
            >
              Scollega questo dispositivo
            </Button>
            <Button
              variant="danger"
              className="w-full"
              onClick={() =>
                confirm('Cancellare la copia online? Ogni dispositivo tiene i suoi dati ma non si sincronizzeranno più.') && run(() => stopSync(true))
              }
            >
              Cancella la copia online
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[15px]">
            Usa Gruzzolo su telefono, PC e tablet con gli stessi dati: quello che inserisci da una parte compare dall’altra in pochi secondi.
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-muted">
            <li>🔒 I dati partono già cifrati: il server vede solo caratteri illeggibili.</li>
            <li>🔑 La chiave è un codice di 32 caratteri che resta sui tuoi dispositivi. Niente account, niente email.</li>
            <li>💸 Gratis, come il resto dell’app.</li>
          </ul>
          <Button busy={busy} onClick={() => run(startSync)} className="mt-5 w-full">
            Attiva su questo dispositivo
          </Button>
          <p className="mt-2 text-center text-sm text-muted">Fallo sul dispositivo dove hai già inserito i dati.</p>
          <JoinForm onError={setError} />
        </>
      )}
      {error && (
        <div className="mt-4">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </Screen>
  )
}

/** "Ho già un codice": scarica i dati dell'altro dispositivo */
export function JoinForm({ onError, onDone }: { onError: (m: string) => void; onDone?: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!confirm('I dati di questo dispositivo verranno sostituiti con quelli collegati al codice. Continuare?')) return
    setBusy(true)
    onError('')
    try {
      await joinSync(code)
      onDone?.()
    } catch (err) {
      onError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 border-t border-line pt-6">
      <h2 className="text-[17px] font-bold">Ho già un codice</h2>
      <p className="mb-3 text-sm text-muted">L’hai attivata su un altro dispositivo? Incolla qui il codice.</p>
      <TextField
        label="Codice di sincronizzazione"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
      />
      <Button type="submit" busy={busy} disabled={code.replace(/[^0-9a-z]/gi, '').length < 32} className="mt-3 w-full">
        Collega e scarica i dati
      </Button>
    </form>
  )
}

/** dal benvenuto: collega subito un nuovo dispositivo senza rifare la configurazione */
export function JoinPage() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  return (
    <Screen title="Collega un dispositivo" back="/benvenuto">
      <p className="text-[15px]">Sull’altro dispositivo apri Impostazioni → Sincronizzazione, attivala e copia il codice. Poi incollalo qui sotto.</p>
      <JoinForm onError={setError} onDone={() => navigate('/', { replace: true })} />
      {error && (
        <div className="mt-4">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </Screen>
  )
}

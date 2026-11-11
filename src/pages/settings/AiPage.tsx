import { useState } from 'react'
import { Link } from 'react-router'
import { CheckCircle2, ChevronDown, ExternalLink } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, Card, ErrorMessage, Notice, SelectField, TextField, Widget } from '../../components/ui'
import { forgetResting, listModels, providers } from '../../lib/ai'
import { setSetting, type AiProviderId } from '../../lib/db'
import { geminiHome, geminiRules } from '../../lib/aiContext'
import { useData } from '../../lib/useData'
import { ConnectionCheck, ExamCard } from './AiChecks'

const steps: Record<AiProviderId, string[]> = {
  gemini: [
    'Tocca «Apri Google AI Studio» qui sotto e accedi con il tuo account Google.',
    'Accetta le condizioni, poi tocca «Create API key» (Crea chiave API).',
    'Copia la chiave (una lunga sequenza che inizia con AIza…), torna qui e incollala.',
  ],
  groq: [
    'Tocca «Apri Groq» qui sotto e registrati (va bene anche con Google).',
    'Vai su «API Keys» e tocca «Create API Key», dai un nome qualsiasi.',
    'Copia la chiave (inizia con gsk_…), torna qui e incollala. Viene mostrata una sola volta!',
  ],
}

/** Google mostra "403 Accesso limitato" o una pagina sull'età: cosa fare (dalla guida ufficiale di AI Studio) */
function GoogleHelp({ onGroq }: { onGroq: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-2xl bg-card">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between gap-2 px-4 py-2 text-left text-base font-semibold">
        Google dice «403» o ti chiede l’età?
        <ChevronDown className={`size-5 shrink-0 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="space-y-3 border-t border-line px-4 py-3 text-base">
          <p>Google AI Studio si può usare solo con un account Google di una persona maggiorenne. Prova così:</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Usa un account <strong>Gmail personale</strong>, non quello di scuola o di lavoro. Se sul telefono hai più account, in AI Studio tocca la tua foto
              in alto e scegli quello giusto.
            </li>
            <li>
              Nel tuo account Google controlla che la <strong>data di nascita</strong> dica che hai almeno 18 anni. Se Google non ne è sicuro ti chiede di{' '}
              <a href="https://myaccount.google.com/age-verification" target="_blank" rel="noreferrer" className="font-semibold text-brand-ink underline">
                verificare l’età
              </a>{' '}
              (lo fai tu, sul sito di Google).
            </li>
            <li>Se hai una VPN accesa, spegnila: l’Italia è tra i paesi in cui Gemini funziona.</li>
          </ol>
          <p>
            Non vuoi aspettare? <strong>Groq</strong> è gratis anche lui e si collega allo stesso modo.
          </p>
          <Button variant="secondary" onClick={onGroq} className="w-full">
            Usa Groq
          </Button>
        </div>
      )}
    </div>
  )
}

export function AiPage() {
  const data = useData()
  const [provider, setProvider] = useState<AiProviderId | null>(null)
  const [key, setKey] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [justConnected, setJustConnected] = useState(false)
  if (!data) return <Splash />
  const current = data.settings.ai
  const chosen = provider ?? current?.provider ?? 'gemini'
  const p = providers[chosen]

  async function connect() {
    setError('')
    const k = key.trim()
    if (!k) return setError('Incolla la chiave.')
    setBusy(true)
    try {
      const list = await listModels(chosen, k)
      setModels(list)
      const model = [p.defaultModel, ...p.fallbackModels].find((m) => list.includes(m)) ?? list[0] ?? p.defaultModel
      await setSetting('ai', { provider: chosen, apiKey: k, model })
      // chiave nuova, limiti nuovi: i modelli messi a riposo con la vecchia si possono riprovare
      forgetResting()
      setKey('')
      setJustConnected(true)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function loadModels() {
    if (!current) return
    try {
      setModels(await listModels(current.provider, current.apiKey))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Screen title="Collegamento AI" back="/impostazioni">
      {current && (!provider || provider === current.provider) ? (
        <div className="space-y-4">
          <Card className="flex items-center gap-3 p-4">
            <CheckCircle2 className="size-8 shrink-0 text-good" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-bold">Collegata a {providers[current.provider].label}</p>
              <p className="truncate text-sm text-muted">Modello: {current.model}</p>
            </div>
          </Card>
          <ConnectionCheck ai={current} autoStart={justConnected} />
          <ExamCard ai={current} />
          <Notice>{providers[current.provider].privacy}</Notice>
          {models.length > 0 ? (
            <SelectField
              label="Modello"
              value={current.model}
              onChange={(e) => setSetting('ai', { ...current, model: e.target.value })}
              hint="Se questo modello non risponde o finisce i messaggi gratuiti, l’app ne prova da sola un altro."
            >
              {!models.includes(current.model) && <option value={current.model}>{current.model}</option>}
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </SelectField>
          ) : (
            <Button variant="secondary" onClick={loadModels} className="w-full">
              Cambia modello
            </Button>
          )}
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <Button variant="secondary" onClick={() => setProvider(current.provider === 'gemini' ? 'groq' : 'gemini')} className="w-full">
            Passa a {providers[current.provider === 'gemini' ? 'groq' : 'gemini'].label}
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (confirm('Scollegare l’AI? La chiave verrà tolta da questo telefono.')) await setSetting('ai', null)
            }}
            className="w-full"
          >
            Scollega
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-muted">
            L’AI ti serve per la chat, i consigli e la lettura degli scontrini. È <strong className="text-ink">gratis</strong>: crei una chiave personale (2 minuti) e
            la incolli qui. Ogni amico usa la sua.
          </p>
          <div role="radiogroup" aria-label="Servizio AI" className="space-y-2">
            {(Object.keys(providers) as AiProviderId[]).map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={chosen === id}
                onClick={() => setProvider(id)}
                className={`w-full rounded-2xl border p-4 text-left ${chosen === id ? 'border-brand bg-brand-soft/40 ring-1 ring-brand' : 'border-line bg-card'}`}
              >
                <span className="block font-bold">
                  {providers[id].label}
                  {id === 'gemini' && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand-strong">consigliato</span>}
                </span>
                <span className="mt-0.5 block text-sm text-muted">{providers[id].privacy}</span>
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-card p-4 text-base">
            <p className="font-bold">Cosa riceve l’AI quando la usi</p>
            <p className="mt-1">
              Solo quello che serve alla domanda: entrate e spese del mese, categorie, obiettivi, debiti, scadenze, la tua età e le cose che le chiedi di ricordare. Se chiedi dei gruppi, anche i nomi degli amici e le spese del gruppo.
            </p>
            <p className="mt-1">
              <strong>Non riceve</strong> il tuo nome, il tuo lavoro e i codici segreti.{' '}
              <Link to="/impostazioni/privacy" className="font-semibold text-brand-ink">
                Dove finiscono i dati
              </Link>
            </p>
          </div>

          <ol className="list-decimal space-y-2 pl-5 text-base">
            {steps[chosen].map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <a href={p.keyUrl} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-fill font-semibold active:bg-fill-strong">
            Apri {chosen === 'gemini' ? 'Google AI Studio' : 'Groq'}
            <ExternalLink className="size-4" aria-hidden="true" />
          </a>
          {chosen === 'gemini' && <GoogleHelp onGroq={() => setProvider('groq')} />}
          <TextField
            label="La tua chiave"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={chosen === 'gemini' ? 'AIza…' : 'gsk_…'}
            hint="Resta sui tuoi dispositivi (con la sincronizzazione viaggia cifrata) e serve solo per parlare con l’AI."
          />
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <Button onClick={connect} busy={busy} className="w-full">
            Prova e collega
          </Button>
          {current && (
            <Button variant="secondary" onClick={() => setProvider(null)} className="w-full">
              Annulla
            </Button>
          )}
        </div>
      )}
      <GeminiAppCard link={data.settings.geminiLink} />
    </Screen>
  )
}

/**
 * «Chiedi a Gemini» nel Consulente: la domanda, con i numeri già calcolati, si copia e si apre l'app Gemini, dove risponde
 * il modello del proprio abbonamento (anche Pro). Funziona anche senza chiave AI. Il Gem «Gruzzolo» tiene le istruzioni.
 */
function GeminiAppCard({ link }: { link: string | null }) {
  const [draft, setDraft] = useState(link && link !== geminiHome ? link : '')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const on = link !== null

  async function copyRules() {
    try {
      await navigator.clipboard.writeText(geminiRules)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setError('Non riesco a copiare: tieni premuto sul testo delle istruzioni qui sotto e scegli «Copia».')
    }
  }

  async function saveLink() {
    setError('')
    const v = draft.trim()
    if (!v) return setSetting('geminiLink', geminiHome)
    if (!/^https:\/\/gemini\.google\.com\//.test(v)) return setError('Il link del Gem inizia con https://gemini.google.com/')
    await setSetting('geminiLink', v)
  }

  return (
    <Widget title="Usa anche l’app Gemini" className="mt-8">
      <p className="text-base">
        Hai Gemini, anche Pro? Nel Consulente compare <strong>«Chiedi a Gemini»</strong>: copia la domanda con i tuoi numeri e apre Gemini. Lì incolli e
        invii. Serve per le domande da ragionare: registrare spese resta qui.
      </p>
      <Button variant={on ? 'secondary' : 'primary'} onClick={() => setSetting('geminiLink', on ? null : draft.trim() || geminiHome)} className="mt-3 w-full">
        {on ? 'Spegni' : 'Attiva'}
      </Button>
      {on && (
        <div className="mt-4 space-y-3 border-t border-line pt-4 text-base">
          <p className="font-semibold">Consigliato: crea il Gem «Gruzzolo»</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Apri{' '}
              <a href={geminiHome} target="_blank" rel="noreferrer" className="font-semibold text-brand-ink underline">
                Gemini
              </a>
              , nel menu scegli <strong>Gem</strong> e poi <strong>Nuovo Gem</strong>.
            </li>
            <li>
              Chiamalo «Gruzzolo» e nelle istruzioni incolla queste:
              <Button variant="secondary" onClick={copyRules} className="mt-2 w-full">
                {copied ? 'Copiate' : 'Copia le istruzioni'}
              </Button>
            </li>
            <li>Salva, apri il Gem e copia il suo indirizzo (inizia con gemini.google.com/gem/). Incollalo qui sotto.</li>
          </ol>
          <TextField
            label="Link del Gem"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={saveLink}
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="https://gemini.google.com/gem/…"
            hint="Senza link si apre Gemini e basta, e le istruzioni arrivano insieme alla domanda."
          />
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <Notice>Quello che incolli in Gemini segue le regole del tuo account Google, come le altre conversazioni nell’app Gemini.</Notice>
        </div>
      )}
    </Widget>
  )
}

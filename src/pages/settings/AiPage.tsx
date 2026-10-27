import { useState } from 'react'
import { Link } from 'react-router'
import { CheckCircle2, ExternalLink } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, Card, ErrorMessage, Notice, SelectField, TextField } from '../../components/ui'
import { listModels, providers } from '../../lib/ai'
import { setSetting, type AiProviderId } from '../../lib/db'
import { useData } from '../../lib/useData'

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

export function AiPage() {
  const data = useData()
  const [provider, setProvider] = useState<AiProviderId | null>(null)
  const [key, setKey] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
      const model = list.includes(p.defaultModel) ? p.defaultModel : (list.find((m) => /flash-latest|gpt-oss-120b/.test(m)) ?? list[0] ?? p.defaultModel)
      await setSetting('ai', { provider: chosen, apiKey: k, model })
      setKey('')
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
          <Notice>{providers[current.provider].privacy}</Notice>
          {models.length > 0 ? (
            <SelectField
              label="Modello"
              value={current.model}
              onChange={(e) => setSetting('ai', { ...current, model: e.target.value })}
              hint="Se l’AI risponde che hai finito i messaggi gratuiti, prova un modello «lite» o più piccolo."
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
                className={`w-full rounded-2xl border p-4 text-left ${chosen === id ? 'border-brand bg-brand-soft/40 ring-1 ring-brand' : 'border-line bg-white'}`}
              >
                <span className="block font-bold">
                  {providers[id].label}
                  {id === 'gemini' && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand-strong">consigliato</span>}
                </span>
                <span className="mt-0.5 block text-sm text-muted">{providers[id].privacy}</span>
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-line bg-white p-4 text-base">
            <p className="font-bold">Cosa riceve l’AI quando la usi</p>
            <p className="mt-1">
              Un riassunto dei tuoi numeri: saldi, spese per categoria, obiettivi, scadenze, investimenti, la tua età e le cose che le chiedi di ricordare.
            </p>
            <p className="mt-1">
              <strong>Non riceve</strong> il tuo nome, il tuo lavoro e i codici segreti.{' '}
              <Link to="/impostazioni/privacy" className="font-semibold text-brand">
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
    </Screen>
  )
}

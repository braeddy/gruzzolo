import { useEffect, useRef, useState } from 'react'
import { Activity, Check, X } from 'lucide-react'
import { Button, Card } from '../../components/ui'
import { testConnection, type ConnectionTest } from '../../lib/ai'
import type { AiSettings } from '../../lib/db'

// Una prova che chiunque può fare dal telefono: il collegamento risponde davvero?

function Line({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-2 text-base">
      {ok ? <Check className="mt-0.5 size-5 shrink-0 text-good-ink" aria-label="Sì" /> : <X className="mt-0.5 size-5 shrink-0 text-bad-ink" aria-label="No" />}
      <span>{children}</span>
    </li>
  )
}

export function ConnectionCheck({ ai, autoStart = false }: { ai: AiSettings; autoStart?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [result, setResult] = useState<ConnectionTest | null>(null)
  const started = useRef(false)

  async function run() {
    setBusy(true)
    setResult(null)
    setStatus('')
    try {
      setResult(await testConnection(ai, setStatus))
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true
      run()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart])

  return (
    <Card className="p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Activity className="size-5 text-brand-ink" aria-hidden="true" />
        Prova il collegamento
      </h2>
      <p className="mt-1 text-base text-muted">Mando una domanda di prova all’AI, senza nessun tuo dato.</p>
      <Button variant="secondary" onClick={run} busy={busy} className="mt-3 w-full">
        {busy ? status || 'Sto provando…' : 'Prova adesso'}
      </Button>
      {result && (
        <ul className="mt-3 space-y-1.5">
          <Line ok={result.answers}>{result.answers ? `Risponde (${result.model}, ${result.seconds.toLocaleString('it-IT')} secondi)` : 'Non risponde'}</Line>
          {result.problem && <li className="text-base text-bad-ink">{result.problem}</li>}
        </ul>
      )}
    </Card>
  )
}

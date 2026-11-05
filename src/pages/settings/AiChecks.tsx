import { useEffect, useRef, useState } from 'react'
import { Activity, Check, ClipboardCheck, Copy, GraduationCap, X } from 'lucide-react'
import { RichText } from '../../components/RichText'
import { Button, Card, ErrorMessage } from '../../components/ui'
import { providers, testConnection, type ConnectionTest } from '../../lib/ai'
import { examQuestions, examReport, runExam, type ExamResult } from '../../lib/aiExam'
import type { AiSettings } from '../../lib/db'

// Due prove che chiunque può fare dal telefono: una veloce (il collegamento risponde davvero?)
// e una più lunga (l'AI ragiona bene?), su una persona inventata.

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
      <p className="mt-1 text-base text-muted">Mando due domande di prova all’AI, senza nessun tuo dato.</p>
      <Button variant="secondary" onClick={run} busy={busy} className="mt-3 w-full">
        {busy ? status || 'Sto provando…' : 'Prova adesso'}
      </Button>
      {result && (
        <ul className="mt-3 space-y-1.5">
          <Line ok={result.answers}>{result.answers ? `Risponde (${result.model}, ${result.seconds.toLocaleString('it-IT')} secondi)` : 'Non risponde'}</Line>
          {result.answers && <Line ok={result.tools}>{result.tools ? 'Sa usare i calcoli dell’app' : 'Non usa i calcoli dell’app da sola'}</Line>}
          {result.problem && <li className="text-base text-bad-ink">{result.problem}</li>}
        </ul>
      )}
    </Card>
  )
}

export function ExamCard({ ai }: { ai: AiSettings }) {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState({ done: 0, status: '' })
  const [results, setResults] = useState<ExamResult[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const stop = useRef<AbortController | null>(null)

  async function run() {
    setBusy(true)
    setResults(null)
    setError('')
    setCopied(false)
    stop.current = new AbortController()
    try {
      setResults(await runExam(ai, (done, _total, status) => setProgress({ done, status }), stop.current.signal))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const passed = results?.filter((r) => r.passed).length ?? 0
  const total = examQuestions.length

  return (
    <Card className="p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <GraduationCap className="size-5 text-brand-ink" aria-hidden="true" />
        Esame del consulente
      </h2>
      <p className="mt-1 text-base text-muted">
        {total} domande su una persona inventata: l’app controlla da sola se le risposte sono giuste. I tuoi dati non partono. Con il piano gratuito può volerci
        qualche minuto.
      </p>
      {busy ? (
        <div className="mt-3">
          <p className="text-base font-semibold">
            Domanda {Math.min(progress.done + 1, total)} di {total}
          </p>
          <p className="text-sm text-muted">{progress.status}</p>
          <Button variant="secondary" onClick={() => stop.current?.abort()} className="mt-2 w-full">
            Ferma
          </Button>
        </div>
      ) : (
        <Button variant="secondary" onClick={run} className="mt-3 w-full">
          <ClipboardCheck className="size-5" aria-hidden="true" />
          {results ? 'Rifai l’esame' : 'Fai l’esame'}
        </Button>
      )}
      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
      {results && (
        <div className="mt-4">
          <p className={`text-lg font-bold ${passed === total ? 'text-good-ink' : passed >= total - 2 ? 'text-warn-ink' : 'text-bad-ink'}`}>
            {passed} su {total} giuste
          </p>
          <ul className="mt-2 divide-y divide-line">
            {results.map((r) => (
              <li key={r.id} className="py-2">
                <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id} className="flex min-h-11 w-full gap-2 text-left text-base">
                  {r.passed ? <Check className="mt-0.5 size-5 shrink-0 text-good-ink" aria-label="Giusta" /> : <X className="mt-0.5 size-5 shrink-0 text-bad-ink" aria-label="Sbagliata" />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.question}</span>
                    <span className={`block text-sm ${r.problem ? 'text-bad-ink' : 'text-muted'}`}>{r.problem ?? r.goal}</span>
                  </span>
                </button>
                {open === r.id && r.reply && (
                  <div className="mt-1 rounded-xl bg-fill p-3 text-base">
                    <RichText text={r.reply} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Button
            variant="secondary"
            className="mt-2 w-full"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(examReport(results, providers[ai.provider].label, ai.model))
                setCopied(true)
              } catch {
                setError('Non riesco a copiare: tocca le risposte per leggerle.')
              }
            }}
          >
            {copied ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
            {copied ? 'Copiato: incollalo a chi ti aiuta' : 'Copia i risultati'}
          </Button>
        </div>
      )}
    </Card>
  )
}

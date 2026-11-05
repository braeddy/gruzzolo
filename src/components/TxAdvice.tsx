import { useState } from 'react'
import { Scale, Sparkles } from 'lucide-react'
import { RichText } from './RichText'
import { Button, ErrorMessage } from './ui'
import { adviseOnTransaction } from '../lib/assistant'
import type { Data } from '../lib/finance'
import { txContext, type Tone } from '../lib/insights'

const dot: Record<Tone, string> = { bad: 'bg-bad', warn: 'bg-warn', info: 'bg-sky', good: 'bg-good' }

/** sopra una spesa già registrata: quanto pesa davvero, confronti oggettivi e, a richiesta, il parere dell'AI */
export function TxAdvice({ data, txId }: { data: Data; txId: string }) {
  const [advice, setAdvice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const tx = data.transactions.find((t) => t.id === txId)
  if (!tx) return null
  const lines = txContext(data, tx)
  const ai = data.settings.ai

  async function ask() {
    if (!ai) return
    setBusy(true)
    setError('')
    try {
      setAdvice(await adviseOnTransaction(ai, txId))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mb-5 rounded-2xl border border-line bg-card p-4 shadow-card">
      <h2 className="mb-2 flex items-center gap-2 text-base font-bold">
        <Scale className="size-[18px] text-brand-ink" aria-hidden="true" />
        Quanto pesa questa spesa
      </h2>
      {lines.length ? (
        <ul className="space-y-1.5 text-base">
          {lines.map((l) => (
            <li key={l.text} className="flex gap-2">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${dot[l.tone]}`} aria-hidden="true" />
              {l.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Registra qualche altra spesa simile e potrò confrontarla con le tue abitudini.</p>
      )}
      {advice ? (
        <div className="mt-3 rounded-xl bg-brand-soft p-3 text-base">
          <RichText text={advice} />
        </div>
      ) : (
        ai && (
          <Button variant="secondary" size="sm" busy={busy} onClick={ask} className="mt-3 w-full">
            {!busy && <Sparkles className="size-4" aria-hidden="true" />}
            Parere dell’AI
          </Button>
        )
      )}
      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </section>
  )
}

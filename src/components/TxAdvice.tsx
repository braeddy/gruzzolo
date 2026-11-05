import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { RichText } from './RichText'
import { Button, Disclosure, ErrorMessage } from './ui'
import { adviseOnTransaction } from '../lib/assistant'
import type { Data } from '../lib/finance'
import { txContext, type Tone } from '../lib/insights'

const dot: Record<Tone, string> = { bad: 'bg-bad', warn: 'bg-warn', info: 'bg-sky', good: 'bg-good' }

/** sotto una spesa già registrata, a richiesta: quanto pesa davvero, confronti oggettivi e il parere dell'AI */
export function TxAdvice({ data, txId }: { data: Data; txId: string }) {
  const [advice, setAdvice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const tx = data.transactions.find((t) => t.id === txId)
  if (!tx) return null
  const lines = txContext(data, tx)
  const ai = data.settings.ai
  if (!lines.length && !ai) return null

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
    <div className="mt-5 overflow-hidden rounded-2xl bg-card">
      <Disclosure summary="Quanto pesa questa spesa">
        <ul className="space-y-1.5 text-base">
          {lines.map((l) => (
            <li key={l.text} className="flex gap-2">
              <span className={`mt-2 size-2 shrink-0 rounded-full ${dot[l.tone]}`} aria-hidden="true" />
              {l.text}
            </li>
          ))}
        </ul>
        {advice ? (
          <div className="mt-3 text-base">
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
      </Disclosure>
    </div>
  )
}

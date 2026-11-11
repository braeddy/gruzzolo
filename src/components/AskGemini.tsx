import { useEffect, useState } from 'react'
import { icons } from './icons'
import { handoffText } from '../lib/aiContext'
import type { Data } from '../lib/finance'
import { groupBriefs, type GroupBrief } from '../lib/groups'

// «Chiedi a Gemini»: la domanda, insieme ai numeri già calcolati dall'app, si copia e si apre l'app Gemini (meglio il Gem
// «Gruzzolo»). Lì risponde il modello dell'abbonamento di chi la usa, anche Pro. Si accende in Impostazioni → AI.

export function useAskGemini(data: Data | undefined) {
  const [groups, setGroups] = useState<GroupBrief[]>([])
  const [hint, setHint] = useState('')
  const link = data?.settings.geminiLink ?? null

  useEffect(() => {
    if (link) groupBriefs().then(setGroups, () => setGroups([]))
  }, [link])

  useEffect(() => {
    if (!hint) return
    const t = setTimeout(() => setHint(''), 9000)
    return () => clearTimeout(t)
  }, [hint])

  /** va chiamata direttamente dal tocco: copiare e aprire un'altra app dopo un'attesa il telefono non lo permette */
  function ask(question: string) {
    if (!data || !link || !question.trim()) return false
    // con un Gem le istruzioni ce le ha già lui: si mandano solo numeri e domanda
    const text = handoffText(data, question, { groups, withRules: !/\/gem\//.test(link) })
    let copied: Promise<void>
    try {
      copied = navigator.clipboard.writeText(text)
    } catch {
      copied = Promise.reject(new Error('no clipboard'))
    }
    window.open(link, '_blank', 'noopener')
    setHint('Domanda copiata. In Gemini tieni premuto nel campo del messaggio, scegli «Incolla» e invia.')
    copied.catch(() => setHint('Non sono riuscito a copiare la domanda. Riprova, oppure scrivila direttamente in Gemini.'))
    return true
  }

  return { enabled: !!link, ask, hint }
}

export function GeminiButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const Icon = icons.gemini
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-fill px-4 text-base font-semibold text-ink active:bg-fill-strong disabled:opacity-40"
    >
      Chiedi a Gemini
      <Icon className="size-4" aria-hidden="true" />
    </button>
  )
}

import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowUp, Bot, RefreshCw, Sparkles } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { GeminiButton, useAskGemini } from '../components/AskGemini'
import { RichText } from '../components/RichText'
import { icons } from '../components/icons'
import { InsightRow, NextMoveWidget } from '../components/widgets'
import { Button, Chip, Disclosure, ErrorMessage, RowLink } from '../components/ui'
import { savingOpportunities } from '../lib/advisor'
import { checkup } from '../lib/assistant'
import { nowIso, setSetting } from '../lib/db'
import { daysBetween, today } from '../lib/dates'
import { insights } from '../lib/insights'
import { eur } from '../lib/money'
import { useData } from '../lib/useData'

const ideas = ['Come sta andando questo mese?', 'Quanto posso ancora spendere?', 'Dove spendo più del solito?']
const r = (c: number) => eur(c, { round: true })

// Il consulente: in cima si chiede, sotto la prossima mossa. Tutto il resto è una riga che si apre, così la pagina resta corta.
export function ConsultantPage() {
  const data = useData()
  const navigate = useNavigate()
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const gemini = useAskGemini(data)
  if (!data) return <Splash />
  const ai = data.settings.ai
  const list = insights(data)
  const tips = savingOpportunities(data).slice(0, 4)
  const saved = data.settings.checkup
  const age = saved ? daysBetween(saved.createdAt.slice(0, 10), today()) : null

  function ask(e?: FormEvent, text = question) {
    e?.preventDefault()
    // senza chiave AI ma con Gemini acceso, la domanda va a Gemini
    if (!ai && gemini.enabled && gemini.ask(text)) return setQuestion('')
    navigate(text.trim() ? `/chat?q=${encodeURIComponent(text.trim())}` : '/chat')
  }

  async function runCheckup() {
    if (!ai) return
    setBusy(true)
    setError('')
    try {
      await setSetting('checkup', { text: await checkup(ai), createdAt: nowIso() })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title="Consulente">
      <form onSubmit={ask} className="flex items-center gap-2 rounded-2xl bg-card p-1.5 pl-4 focus-within:ring-2 focus-within:ring-brand/30">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Chiedi quello che vuoi…"
          aria-label="Domanda al consulente"
          className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        <button type="submit" aria-label="Chiedi" className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-white">
          <ArrowUp className="size-5" aria-hidden="true" />
        </button>
      </form>
      {gemini.enabled && ai && question.trim() && (
        <div className="mt-2 flex justify-end">
          <GeminiButton onClick={() => gemini.ask(question) && setQuestion('')} />
        </div>
      )}
      {gemini.hint && <p role="status" className="mt-2 px-1 text-base text-muted">{gemini.hint}</p>}
      <div className="no-scrollbar -mx-4 mt-3 mb-6 flex gap-2 overflow-x-auto px-4">
        {ideas.map((x) => (
          <Chip key={x} onClick={() => ask(undefined, x)}>
            {x}
          </Chip>
        ))}
      </div>

      <NextMoveWidget data={data} roadmap />

      <div className="mb-5 divide-y divide-line overflow-hidden rounded-2xl bg-card">
        {!ai && !gemini.enabled && (
          <RowLink to="/impostazioni/ai" icon={Bot} detail="Gratis, ci vogliono 2 minuti">
            Collega l’AI per la chat
          </RowLink>
        )}
        <RowLink to="/posso" icon={icons.posso}>
          Posso permettermelo?
        </RowLink>
        {tips.length > 0 && (
          <Disclosure icon={icons.risparmiare} summary="Dove puoi risparmiare" detail={tips[0].title}>
            {tips.map((o) => (
              <div key={o.id} className="flex gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium">{o.title}</p>
                  <p className="text-sm text-muted">{o.detail}</p>
                </div>
                <p className="shrink-0 text-right text-base font-semibold tabular-nums">
                  {r(o.monthly)}
                  <span className="block text-sm font-normal text-muted">al mese</span>
                </p>
              </div>
            ))}
          </Disclosure>
        )}
        {list.length > 0 && (
          <Disclosure icon={icons.segnali} summary="Da tenere d’occhio" detail={list[0].title}>
            {list.map((x) => (
              <InsightRow key={x.id} insight={x} />
            ))}
          </Disclosure>
        )}
        {ai && (
          <Disclosure icon={icons.checkup} summary="Check-up dei conti" detail={saved ? (age === 0 ? 'Fatto oggi' : age === 1 ? 'Fatto ieri' : `Fatto ${age} giorni fa`) : 'Cosa va bene, cosa sistemare, cosa fare'}>
            {saved && (
              <div className="text-base">
                <RichText text={saved.text} />
              </div>
            )}
            <Button variant={saved ? 'secondary' : 'primary'} size="sm" onClick={runCheckup} busy={busy} className="mt-3 w-full">
              {!busy && (saved ? <RefreshCw className="size-4" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />)}
              {saved ? 'Rifallo' : 'Fai il check-up'}
            </Button>
            {error && (
              <div className="mt-3">
                <ErrorMessage>{error}</ErrorMessage>
              </div>
            )}
          </Disclosure>
        )}
        <RowLink to="/impostazioni/memorie" icon={icons.memorie} value={data.memories.length || undefined}>
          Cosa ricorda di te
        </RowLink>
      </div>

      <p className="px-1 text-sm text-muted">
        Ti aiuta a ragionare, ma non è un consulente abilitato: le decisioni restano tue.{' '}
        <Link to="/impostazioni/info" className="underline">
          Come funziona
        </Link>
      </p>
    </Screen>
  )
}

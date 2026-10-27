import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowUp, Brain, ClipboardCheck, History, ListChecks, MessageCircle, RefreshCw, Sparkles } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { RichText } from '../components/RichText'
import { VerdictBadge } from '../components/VerdictBadge'
import { AffordWidget, InsightRow } from '../components/widgets'
import { Button, ButtonLink, ErrorMessage, TextLink, Widget } from '../components/ui'
import { checkup } from '../lib/assistant'
import { nowIso, setSetting } from '../lib/db'
import { daysBetween, shortDate, today } from '../lib/dates'
import { insights } from '../lib/insights'
import { eur } from '../lib/money'
import { useData } from '../lib/useData'

const ideas = ['Dove posso tagliare questo mese?', 'Ho soldi fermi: cosa ne faccio?', 'Sto risparmiando abbastanza?', 'Com’è andato il VWCE oggi?']

// Il consulente: chat, verdetti sugli acquisti, check-up dei conti e segnali oggettivi in un'unica sezione
export function ConsultantPage() {
  const data = useData()
  const navigate = useNavigate()
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!data) return <Splash />
  const ai = data.settings.ai
  const list = insights(data)
  const saved = data.settings.checkup
  const age = saved ? daysBetween(saved.createdAt.slice(0, 10), today()) : null

  function ask(e?: FormEvent, text = question) {
    e?.preventDefault()
    if (!text.trim()) return navigate('/chat')
    navigate(`/chat?q=${encodeURIComponent(text.trim())}`)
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
    <Screen
      wide
      title="Consulente"
      subtitle="Consigli oggettivi, calcolati sui tuoi numeri"
      right={
        <Link to="/impostazioni/memorie" aria-label="Cosa ricorda di te" title="Cosa ricorda di te" className="grid size-10 place-items-center rounded-full hover:bg-black/5">
          <Brain className="size-[22px]" strokeWidth={2} />
        </Link>
      }
    >
      {!ai && (
        <div className="mb-4 rounded-2xl border border-brand/30 bg-brand-soft p-4">
          <p className="font-semibold">L’AI non è ancora collegata</p>
          <p className="mt-0.5 text-sm text-muted">
            Segnali e verdetti funzionano già. Per chat, check-up e spiegazioni serve una chiave gratuita (Google Gemini o Groq): 2 minuti.
          </p>
          <ButtonLink to="/impostazioni/ai" size="sm" className="mt-3">
            Collega l’AI
          </ButtonLink>
        </div>
      )}

      <div className="gap-4 md:columns-2">
        <Widget title="Chiedi qualsiasi cosa" icon={MessageCircle} action={<TextLink to="/chat">Apri la chat</TextLink>}>
          <form onSubmit={ask} className="flex items-center gap-2 rounded-2xl border border-line p-1.5 pl-3 focus-within:border-brand">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Es. posso andare in vacanza ad agosto?"
              aria-label="Domanda al consulente"
              className="h-9 min-w-0 flex-1 bg-transparent text-base outline-none"
            />
            <button type="submit" aria-label="Chiedi" className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand text-white">
              <ArrowUp className="size-5" />
            </button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {ideas.map((x) => (
              <button key={x} type="button" onClick={() => ask(undefined, x)} className="rounded-full bg-fill px-3 py-1.5 text-sm hover:bg-fill-strong">
                {x}
              </button>
            ))}
          </div>
        </Widget>

        <AffordWidget />

        <Widget
          title="Check-up dei conti"
          icon={ClipboardCheck}
          action={
            saved && ai ? (
              <button type="button" onClick={runCheckup} disabled={busy} className="flex items-center gap-1 text-sm font-semibold text-brand disabled:opacity-50">
                <RefreshCw className={`size-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
                Rifai
              </button>
            ) : undefined
          }
        >
          {saved ? (
            <>
              <p className="mb-2 text-xs text-muted">
                Fatto {age === 0 ? 'oggi' : age === 1 ? 'ieri' : `${age} giorni fa`}
                {age !== null && age > 14 ? ' · rifallo per avere dati aggiornati' : ''}
              </p>
              <div className="text-[15px]">
                <RichText text={saved.text} />
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">
                L’AI legge tutti i tuoi movimenti e i segnali qui sotto e ti dice, senza giri di parole, cosa va bene, cosa sistemare e 3 cose da fare questo
                mese.
              </p>
              <Button onClick={runCheckup} busy={busy} disabled={!ai} className="mt-3 w-full">
                <Sparkles className="size-4" aria-hidden="true" />
                Fai il check-up
              </Button>
            </>
          )}
          {busy && saved && <p className="mt-2 text-sm text-muted">Sto rifacendo il check-up…</p>}
          {error && (
            <div className="mt-3">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
        </Widget>

        <Widget title="Segnali sui tuoi soldi" icon={ListChecks}>
          {list.length ? (
            <div className="divide-y divide-line">
              {list.map((x) => (
                <InsightRow key={x.id} insight={x} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">Nessun segnale per ora: registra qualche settimana di movimenti e i ricorrenti (stipendio, affitto…).</p>
          )}
          <p className="mt-3 text-xs text-muted">Controlli automatici sui tuoi numeri: uguali per tutti, senza AI.</p>
        </Widget>

        {data.decisions.length > 0 && (
          <Widget title="Ultime valutazioni" icon={History} action={<TextLink to="/posso">Nuova</TextLink>}>
            <div className="divide-y divide-line">
              {data.decisions.slice(0, 6).map((x) => (
                <div key={x.id} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{x.item}</span>
                    <span className="block text-[13px] text-muted">
                      {eur(x.price, { round: true })} · {shortDate(x.createdAt.slice(0, 10))}
                      {x.outcome ? ` · ${x.outcome === 'comprato' ? 'comprato' : 'rinunciato'}` : ''}
                    </span>
                  </span>
                  <VerdictBadge verdict={x.verdict} />
                </div>
              ))}
            </div>
          </Widget>
        )}
      </div>
      <p className="mt-2 px-1 text-xs text-muted">
        Gruzzolo ti aiuta a ragionare ma non è un consulente finanziario abilitato: le decisioni restano tue.{' '}
        <Link to="/impostazioni/info" className="underline">
          Come funziona
        </Link>
      </p>
    </Screen>
  )
}

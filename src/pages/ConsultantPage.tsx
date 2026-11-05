import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowUp, Brain, ChevronRight, ClipboardCheck, ListChecks, MessageCircle, RefreshCw, Scale, Sparkles } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { RichText } from '../components/RichText'
import { InsightRow, NextMoveWidget, SavingTipsWidget } from '../components/widgets'
import { Button, ButtonLink, ErrorMessage, TextLink, Widget } from '../components/ui'
import { checkup } from '../lib/assistant'
import { nowIso, setSetting } from '../lib/db'
import { daysBetween, today } from '../lib/dates'
import { insights } from '../lib/insights'
import { useData } from '../lib/useData'

const ideas = ['Quanto posso spendere al mese senza rimetterci?', 'Sto mettendo da parte abbastanza?', 'Ho dei soldi fermi: cosa ne faccio?']

// Il consulente: chiedi, valuta un acquisto, fai il check-up. Sotto, i segnali calcolati sui tuoi numeri.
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
    <Screen wide title="Consulente" subtitle="Consigli calcolati sui tuoi numeri">
      {!ai && (
        <div className="mb-4 rounded-2xl border border-brand/30 bg-brand-soft p-4">
          <p className="text-lg font-semibold">Collega l’AI per chat e check-up</p>
          <p className="mt-1 text-base text-muted">È gratis e ci vogliono 2 minuti. I segnali qui sotto e «Posso permettermelo?» funzionano già anche senza.</p>
          <ButtonLink to="/impostazioni/ai" size="sm" className="mt-3">
            Collega l’AI
          </ButtonLink>
        </div>
      )}

      <div className="gap-4 md:columns-2">
        <NextMoveWidget data={data} roadmap />

        <Widget title="Chiedi qualsiasi cosa" icon={MessageCircle} action={<TextLink to="/chat">Apri la chat</TextLink>}>
          <form onSubmit={ask} className="flex items-center gap-2 rounded-2xl border border-line p-1.5 pl-3 focus-within:border-brand">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Scrivi una domanda…"
              aria-label="Domanda al consulente"
              className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
            />
            <button type="submit" aria-label="Chiedi" className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-white">
              <ArrowUp className="size-5" />
            </button>
          </form>
          <div className="mt-3 flex flex-col gap-2">
            {ideas.map((x) => (
              <button key={x} type="button" onClick={() => ask(undefined, x)} className="min-h-11 rounded-xl bg-fill px-3 py-2 text-left text-base hover:bg-fill-strong">
                {x}
              </button>
            ))}
          </div>
        </Widget>

        <Link to="/posso" className="mb-4 flex break-inside-avoid items-center gap-3 rounded-2xl border border-line bg-card p-4 shadow-card hover:bg-fill/40">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand" aria-hidden="true">
            <Scale className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold">Posso permettermelo?</span>
            <span className="block text-base text-muted">Scrivi cosa vuoi comprare e il prezzo: ti dico sì o no, e perché.</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
        </Link>

        <SavingTipsWidget data={data} />

        <Widget
          title="Check-up dei conti"
          icon={ClipboardCheck}
          action={
            saved && ai ? (
              <button type="button" onClick={runCheckup} disabled={busy} className="flex min-h-11 items-center gap-1 text-base font-semibold text-brand disabled:opacity-50">
                <RefreshCw className={`size-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
                Rifai
              </button>
            ) : undefined
          }
        >
          {saved ? (
            <>
              <p className="mb-2 text-sm text-muted">
                Fatto {age === 0 ? 'oggi' : age === 1 ? 'ieri' : `${age} giorni fa`}
                {age !== null && age > 14 ? ' · rifallo per avere dati aggiornati' : ''}
              </p>
              <div className="text-base">
                <RichText text={saved.text} />
              </div>
            </>
          ) : (
            <>
              <p className="text-base text-muted">L’AI legge i tuoi movimenti e ti dice, senza giri di parole, cosa va bene, cosa sistemare e 3 cose da fare questo mese.</p>
              <Button onClick={runCheckup} busy={busy} disabled={!ai} className="mt-3 w-full">
                <Sparkles className="size-5" aria-hidden="true" />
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
            <p className="text-base text-muted">Nessun segnale per ora: registra qualche settimana di movimenti e i ricorrenti (stipendio, affitto…).</p>
          )}
          <p className="mt-3 text-sm text-muted">Controlli automatici sui tuoi numeri, sempre uguali per tutti.</p>
        </Widget>
      </div>

      <Link to="/impostazioni/memorie" className="mt-2 flex min-h-12 w-fit items-center gap-2 rounded-xl px-1 text-base font-semibold text-brand">
        <Brain className="size-5" aria-hidden="true" />
        Cosa ricorda di te
      </Link>
      <p className="mt-2 px-1 text-sm text-muted">
        Gruzzolo ti aiuta a ragionare ma non è un consulente finanziario abilitato: le decisioni restano tue.{' '}
        <Link to="/impostazioni/info" className="underline">
          Come funziona
        </Link>
      </p>
    </Screen>
  )
}

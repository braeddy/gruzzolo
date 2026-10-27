import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { MessageCircle } from 'lucide-react'
import { Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { RichText } from '../components/RichText'
import { VerdictBadge } from '../components/VerdictBadge'
import { AppIcon } from '../components/Logo'
import { Button, ButtonLink, Card, MoneyField, Notice, Segmented, SelectField, SectionTitle, Stat, TextArea, TextField } from '../components/ui'
import { adviseOnPurchase, saveDecision } from '../lib/assistant'
import { db, newId, nowIso } from '../lib/db'
import { shortDate } from '../lib/dates'
import { affordability, type AffordResult, type Need } from '../lib/finance'
import { eur, parseAmount, pct } from '../lib/money'
import { useData } from '../lib/useData'

export function AffordPage() {
  const data = useData()
  const [params] = useSearchParams()
  // arrivando dal riquadro della Home cosa e prezzo sono già scritti
  const [item, setItem] = useState(params.get('cosa') ?? '')
  const [price, setPrice] = useState(params.get('prezzo') ?? '')
  const [pay, setPay] = useState<'subito' | 'rate'>('subito')
  const [months, setMonths] = useState('12')
  const [need, setNeed] = useState<Need>('desiderio')
  const [details, setDetails] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<AffordResult | null>(null)
  const [decisionId, setDecisionId] = useState<string | null>(null)
  const [advice, setAdvice] = useState('')
  const [adviceError, setAdviceError] = useState('')
  const [thinking, setThinking] = useState(false)
  const [outcome, setOutcome] = useState<'comprato' | 'rinunciato' | null>(null)

  if (!data) return <Splash />
  const ai = data.settings.ai

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!data) return
    setError('')
    const cents = parseAmount(price)
    if (!item.trim()) return setError('Scrivi cosa vuoi comprare.')
    if (!cents) return setError('Scrivi il prezzo.')
    const r = affordability(data, { item: item.trim(), price: cents, months: pay === 'rate' ? Number(months) : 1, need })
    setResult(r)
    setAdvice('')
    setAdviceError('')
    setOutcome(null)
    const id = await saveDecision(r, '')
    setDecisionId(id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (!ai) return
    setThinking(true)
    try {
      const text = await adviseOnPurchase(ai, r, details.trim())
      setAdvice(text)
      await db.decisions.update(id, { advice: text })
    } catch (err) {
      setAdviceError((err as Error).message)
    } finally {
      setThinking(false)
    }
  }

  async function decide(o: 'comprato' | 'rinunciato') {
    if (!decisionId || !result) return
    setOutcome(o)
    await db.decisions.update(decisionId, { outcome: o })
    await db.memories.add({
      id: newId(),
      text: `${o === 'comprato' ? 'Ha deciso di comprare' : 'Ha rinunciato a comprare'} ${result.item} (${eur(result.price, { round: true })})`,
      source: 'utente',
      createdAt: nowIso(),
    })
  }

  function reset() {
    setResult(null)
    setItem('')
    setPrice('')
    setDetails('')
  }

  const chatQuestion = result
    ? `Parliamo meglio di ${result.item} da ${eur(result.price, { round: true })}: come posso organizzarmi per comprarlo senza fare danni?`
    : ''

  return (
    <Screen title="Posso permettermelo?" back="/consulente">
      {result ? (
        <div className="space-y-4">
          <div className="text-center">
            <p className="text-muted">
              {result.item} · <strong className="text-ink">{eur(result.price)}</strong>
              {result.monthly ? ` in rate da ${eur(result.monthly)}` : ''}
            </p>
            <div className="mt-3">
              <VerdictBadge verdict={result.verdict} large />
            </div>
          </div>

          {ai && (
            <div className="flex items-end gap-2">
              <AppIcon className="size-8 shrink-0" />
              <div className="min-w-0 flex-1 rounded-3xl bg-fill px-4 py-3 text-[15px]">
                {thinking ? (
                  <span className="flex items-center gap-2 text-muted">
                    <span className="flex gap-1">
                      {[0, 1, 2].map((i) => (
                        <span key={i} className="size-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />
                      ))}
                    </span>
                    Ci sto pensando con i tuoi numeri…
                  </span>
                ) : advice ? (
                  <RichText text={advice} />
                ) : (
                  <span className="text-bad-ink">{adviceError || 'Nessuna risposta dall’AI.'}</span>
                )}
              </div>
            </div>
          )}

          <Card className="grid grid-cols-2 gap-4 p-4">
            <Stat label="Spendibile ora" value={eur(result.safe, { round: true })} detail="fino alla prossima entrata" />
            <Stat label="Dopo l’acquisto" value={eur(result.safeAfter, { round: true })} detail={result.monthly ? 'con la prima rata' : undefined} />
            {result.workHours !== null && <Stat label="Ore di lavoro" value={`${Math.round(result.workHours)} ore`} detail="che ti costa" />}
            {result.pctIncome !== null && <Stat label="Del tuo mese" value={pct(result.pctIncome)} detail="delle entrate mensili" />}
            <Stat label="Risparmi al mese" value={eur(result.surplus, { round: true })} detail="in media" />
            <Stat
              label="Fondo emergenza"
              value={Number.isFinite(result.emergencyMonths) ? `${result.emergencyMonths.toLocaleString('it-IT', { maximumFractionDigits: 1 })} mesi` : 'ampio'}
              detail={`obiettivo ${result.emergencyTarget} mesi`}
            />
          </Card>

          {result.monthsToSave !== null && result.monthlySave !== null && result.verdict !== 'si' && (
            <Notice>
              <strong>Piano:</strong> metti da parte {eur(result.monthlySave, { round: true })} al mese per {result.monthsToSave}{' '}
              {result.monthsToSave === 1 ? 'mese' : 'mesi'} in un salvadanaio dedicato.{' '}
              <Link to="/conti/nuovo?tipo=salvadanaio" className="font-semibold underline">
                Crealo
              </Link>
            </Notice>
          )}

          <div>
            <h2 className="mb-1.5 text-sm font-semibold text-muted">I numeri dietro al verdetto</h2>
            <ul className="list-disc space-y-1 pl-5 text-[15px]">
              {result.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>

          {outcome ? (
            <p className="rounded-xl bg-fill p-3 text-center text-sm">
              {outcome === 'comprato' ? '🛍️ Segnato come comprato.' : '💪 Ottima scelta, segnato come rinunciato.'} Me lo ricorderò per i prossimi consigli.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => decide('comprato')}>
                L’ho comprato
              </Button>
              <Button variant="secondary" onClick={() => decide('rinunciato')}>
                Ci rinuncio
              </Button>
            </div>
          )}

          {ai && (
            <ButtonLink to={`/chat?q=${encodeURIComponent(chatQuestion)}`} className="w-full">
              <MessageCircle className="size-5" aria-hidden="true" />
              Parlane in chat
            </ButtonLink>
          )}
          <Button variant="secondary" onClick={reset} className="w-full">
            Valuta un’altra cosa
          </Button>
          {!ai && (
            <Notice>
              Collegando l’AI (gratis) avrai anche un parere ragionato che tiene conto di obiettivi, scadenze e decisioni passate.{' '}
              <Link to="/impostazioni/ai" className="font-semibold underline">
                Collega ora
              </Link>
            </Notice>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-muted">Ti rispondo con franchezza, guardando entrate, spese fisse, scadenze, obiettivi e fondo emergenza.</p>
          <TextField label="Cosa vuoi comprare?" value={item} onChange={(e) => setItem(e.target.value)} placeholder="Es. iPhone 17, weekend a Parigi, bici" />
          <MoneyField label="Prezzo" value={price} onChange={(e) => setPrice(e.target.value)} />
          <div>
            <p className="mb-1.5 text-sm font-semibold">Come paghi</p>
            <Segmented
              label="Come paghi"
              value={pay}
              onChange={setPay}
              options={[
                { value: 'subito', label: 'Tutto subito' },
                { value: 'rate', label: 'A rate' },
              ]}
            />
          </div>
          {pay === 'rate' && (
            <SelectField label="Numero di rate mensili" value={months} onChange={(e) => setMonths(e.target.value)}>
              {[3, 6, 10, 12, 18, 24, 36, 48].map((m) => (
                <option key={m} value={m}>
                  {m} rate
                </option>
              ))}
            </SelectField>
          )}
          <div>
            <p className="mb-1.5 text-sm font-semibold">Quanto ti serve davvero?</p>
            <Segmented
              label="Quanto ti serve"
              value={need}
              onChange={setNeed}
              options={[
                { value: 'necessario', label: 'Necessario' },
                { value: 'utile', label: 'Utile' },
                { value: 'desiderio', label: 'Desiderio' },
              ]}
            />
          </div>
          {ai && (
            <TextArea
              label="Dettagli (facoltativo)"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Es. il mio telefono ha 5 anni e la batteria non regge"
            />
          )}
          {error && <p className="text-sm text-bad-ink">{error}</p>}
          <Button type="submit" className="w-full">
            Dimmi la verità
          </Button>
          <History />
        </form>
      )}
    </Screen>
  )
}

function History() {
  const data = useData()
  if (!data?.decisions.length) return null
  return (
    <>
      <SectionTitle>Le tue ultime domande</SectionTitle>
      <ul className="-mx-4">
        {data.decisions.slice(0, 10).map((d) => (
          <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{d.item}</span>
              <span className="block text-[13px] text-muted">
                {eur(d.price, { round: true })} · {shortDate(d.createdAt.slice(0, 10))}
                {d.outcome ? ` · ${d.outcome === 'comprato' ? 'comprato' : 'rinunciato'}` : ''}
              </span>
            </span>
            <VerdictBadge verdict={d.verdict} />
          </li>
        ))}
      </ul>
    </>
  )
}

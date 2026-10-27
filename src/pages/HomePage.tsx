import { useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, CalendarClock, ChevronDown, MessageCircle, Share, Sparkles, X } from 'lucide-react'
import { HeaderLink, Screen } from '../components/Screen'
import { NewStoryLink, StoryLink } from '../components/Stories'
import { TxRow } from '../components/TxRow'
import { Card, Meter, SectionTitle, Stat, TextLink } from '../components/ui'
import { Splash } from '../components/Splash'
import { budgetStatus, goalStatus, monthTotals, occurrences, pots, safeToSpend, split503020, totals, type Data } from '../lib/finance'
import { addDays, dayLabel, monthOf, shortDate, today } from '../lib/dates'
import { eur } from '../lib/money'
import { readSetting, writeSetting } from '../lib/storage'
import { useData } from '../lib/useData'

export function HomePage() {
  const data = useData()
  if (!data) return <Splash />
  const month = monthOf(today())
  const m = monthTotals(data, month)
  const tot = totals(data)

  return (
    <Screen
      right={
        <>
          <HeaderLink to="/impostazioni/ricorrenti" label="Scadenze e ricorrenti">
            <CalendarClock className="size-[26px]" strokeWidth={1.8} />
          </HeaderLink>
          <HeaderLink to="/chat" label="Chiedi all’AI">
            <MessageCircle className="size-[26px]" strokeWidth={1.8} />
            {!data.settings.ai && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-brand ring-2 ring-white" aria-hidden="true" />}
          </HeaderLink>
        </>
      }
    >
      <InstallHint />

      {/* storie: i salvadanai */}
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
        <NewStoryLink to="/conti/nuovo?tipo=salvadanaio" label="Nuovo" />
        {pots(data).map((p) => (
          <StoryLink key={p.id} to={`/conti/${p.id}`} label={p.name} emoji={p.emoji} progress={goalStatus(data, p).progress} />
        ))}
      </div>

      <SafeCard data={data} />

      <div className="mt-4 grid grid-cols-3 gap-3 px-1">
        <Stat label="Patrimonio" value={eur(tot.netWorth, { round: true })} />
        <Stat label="Entrate" value={eur(m.income, { round: true })} detail="questo mese" />
        <Stat label="Uscite" value={eur(m.expense, { round: true })} detail="questo mese" />
      </div>

      <Link
        to="/posso"
        className="mt-5 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-brand to-sky p-4 text-white shadow-[0_8px_24px_-12px_rgba(10,125,79,0.7)] active:scale-[.99]"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/20 text-2xl" aria-hidden="true">
          🤔
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold">Posso permettermelo?</span>
          <span className="block text-sm text-white/85">Una risposta franca, con i tuoi numeri</span>
        </span>
        <Sparkles className="size-5 shrink-0" aria-hidden="true" />
      </Link>

      {!data.settings.ai && (
        <Link to="/impostazioni/ai" className="mt-3 flex items-center gap-3 rounded-2xl border border-line p-3 active:bg-fill">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-xl" aria-hidden="true">
            ✨
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-semibold">Collega l’AI, è gratis</span>
            <span className="block text-muted">Serve per la chat e i consigli. Ci vogliono 2 minuti.</span>
          </span>
        </Link>
      )}

      <MethodWidget data={data} />
      <Upcoming data={data} />

      <SectionTitle action={<TextLink to="/movimenti">Vedi tutti</TextLink>}>Ultimi movimenti</SectionTitle>
      {data.transactions.length === 0 ? (
        <p className="py-4 text-sm text-muted">
          Ancora niente. Tocca <strong>+</strong> in basso per registrare la prima spesa.
        </p>
      ) : (
        data.transactions.slice(0, 6).map((t) => <TxRow key={t.id} data={data} tx={t} />)
      )}
    </Screen>
  )
}

function SafeCard({ data }: { data: Data }) {
  const [open, setOpen] = useState(false)
  const s = safeToSpend(data)
  const negative = s.amount < 0
  return (
    <Card className="mt-3 p-4">
      <p className="text-sm font-semibold text-muted">{negative ? 'Questo mese sei oltre di' : 'Puoi ancora spendere'}</p>
      <p className={`mt-0.5 text-[44px] leading-none font-bold tracking-tight ${negative ? 'text-bad-ink' : ''}`}>
        {negative && <AlertTriangle className="mr-1 mb-1 inline size-8" aria-label="attenzione" />}
        {eur(Math.abs(s.amount), { round: true })}
      </p>
      <p className="mt-1.5 text-sm text-muted">
        {negative
          ? 'Prova a rimandare le spese non necessarie fino alle prossime entrate.'
          : `fino al ${shortDate(s.until)}${s.untilIncome ? ' (prossima entrata)' : ''} · circa ${eur(Math.max(0, s.perDay), { round: true })} al giorno`}
      </p>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-2 flex items-center gap-1 text-sm font-semibold">
        Come lo calcolo
        <ChevronDown className={`size-4 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <dl className="mt-2 space-y-1 text-sm">
          {[
            ['Soldi su conti, carte e contanti', s.liquid],
            ['+ altre entrate previste prima di allora', s.expectedIn],
            ['− uscite fisse e versamenti previsti', -s.expectedOut],
            ['− spese di tutti i giorni stimate', -s.variableRest],
            ['− cuscinetto per gli imprevisti', -s.cushion],
          ].map(([label, v]) => (
            <div key={label as string} className="flex justify-between gap-3">
              <dt className="text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">{eur(v as number, { round: true })}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  )
}

function MethodWidget({ data }: { data: Data }) {
  const month = monthOf(today())
  if (data.settings.method === '50-30-20') {
    const s = split503020(data, month)
    if (!s.income) return null
    const rows = [
      { label: 'Necessità', value: s.needs, target: 0.5 },
      { label: 'Desideri', value: s.wants, target: 0.3 },
      { label: 'Risparmio', value: s.saved, target: 0.2, isSaving: true },
    ]
    return (
      <>
        <SectionTitle action={<TextLink to="/impostazioni/metodo">Metodo</TextLink>}>50 / 30 / 20 di questo mese</SectionTitle>
        <Card className="space-y-3 p-4">
          {rows.map((r) => {
            const limit = s.income * r.target
            return (
              <div key={r.label}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold">
                    {r.label} <span className="font-normal text-muted">· obiettivo {Math.round(r.target * 100)}%</span>
                  </span>
                  <span className="tabular-nums">
                    {eur(r.value, { round: true })} <span className="text-muted">/ {eur(limit, { round: true })}</span>
                  </span>
                </div>
                {r.isSaving ? (
                  <div className="h-2 overflow-hidden rounded-full bg-brand-soft">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (r.value / limit) * 100)}%` }} />
                  </div>
                ) : (
                  <Meter ratio={r.value / limit} label={r.label} />
                )}
              </div>
            )
          })}
        </Card>
      </>
    )
  }
  const budgets = budgetStatus(data, month)
  if (!budgets.length) {
    if (data.settings.method !== 'buste') return null
    return (
      <>
        <SectionTitle>Le tue buste</SectionTitle>
        <Link to="/impostazioni/budget" className="block rounded-2xl border border-dashed border-line p-4 text-sm text-muted active:bg-fill">
          Dai un budget mensile alle categorie per riempire le buste →
        </Link>
      </>
    )
  }
  return (
    <>
      <SectionTitle action={<TextLink to="/impostazioni/budget">Modifica</TextLink>}>{data.settings.method === 'buste' ? 'Le tue buste' : 'Budget del mese'}</SectionTitle>
      <Card className="space-y-3 p-4">
        {budgets.slice(0, 6).map((b) => (
          <div key={b.budget.categoryId}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-semibold">
                {b.category!.emoji} {b.category!.name}
              </span>
              <span className="tabular-nums">
                {b.left >= 0 ? (
                  <>
                    restano <strong>{eur(b.left, { round: true })}</strong>
                  </>
                ) : (
                  <span className="font-semibold text-bad-ink">sforato di {eur(-b.left, { round: true })}</span>
                )}
              </span>
            </div>
            <Meter ratio={b.ratio} label={b.category!.name} />
          </div>
        ))}
      </Card>
    </>
  )
}

function Upcoming({ data }: { data: Data }) {
  const t = today()
  const list = occurrences(data, addDays(t, 1), addDays(t, 14))
  if (!list.length) return null
  return (
    <>
      <SectionTitle action={<TextLink to="/impostazioni/ricorrenti">Tutte</TextLink>}>In arrivo</SectionTitle>
      <Card className="divide-y divide-line">
        {list.slice(0, 5).map((o) => {
          const r = o.recurring
          const cat = data.categories.find((c) => c.id === r.categoryId)
          const plus = r.kind === 'entrata'
          return (
            <div key={`${r.id}-${o.date}`} className="flex items-center gap-3 px-4 py-2.5">
              <span className="text-xl" aria-hidden="true">
                {r.kind === 'investimento' ? '📈' : r.kind === 'trasferimento' ? '🐷' : (cat?.emoji ?? '🔹')}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{r.note || cat?.name}</span>
                <span className="block text-[13px] text-muted">{dayLabel(o.date)}</span>
              </span>
              <span className={`font-semibold tabular-nums ${plus ? 'text-brand' : ''}`}>
                {plus ? '+' : '−'}
                {eur(r.amount)}
              </span>
            </div>
          )
        })}
      </Card>
    </>
  )
}

/** su iPhone in Safari: ricorda come installare l'app sulla schermata Home */
function InstallHint() {
  const [hidden, setHidden] = useState(() => readSetting('gruzzolo-install-visto') === '1')
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  if (hidden || standalone || !ios) return null
  return (
    <div className="relative mb-3 rounded-2xl bg-fill p-3 pr-10 text-sm">
      <p className="font-semibold">Installa Gruzzolo sull’iPhone</p>
      <p className="mt-0.5 text-muted">
        Tocca <Share className="inline size-4 align-text-bottom" aria-label="Condividi" /> e poi «Aggiungi alla schermata Home». Così funziona come
        un’app e i dati restano al sicuro.
      </p>
      <button
        type="button"
        aria-label="Chiudi"
        onClick={() => {
          writeSetting('gruzzolo-install-visto', '1')
          setHidden(true)
        }}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full active:bg-black/5"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}

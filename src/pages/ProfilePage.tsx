import { useState } from 'react'
import { Link } from 'react-router'
import { Grid3x3, Menu, Plus, Target, TrendingUp } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import { HeaderLink, Screen } from '../components/Screen'
import { Splash } from '../components/Splash'
import { ProgressRing } from '../components/Stories'
import { LineChart } from '../components/charts'
import { ButtonLink, Card, Empty, SectionTitle, Stat } from '../components/ui'
import { addMonths, fullDate, monthShort, today } from '../lib/dates'
import { activeAccounts, emergency, goalStatus, history, pots, projection, totals, typical, type Data } from '../lib/finance'
import { accountKinds, savingMethods } from '../lib/labels'
import { eur, pct } from '../lib/money'
import { useData } from '../lib/useData'
import { readSetting, writeSetting } from '../lib/storage'

type Tab = 'conti' | 'obiettivi' | 'futuro'

// Profilo come quello di Instagram: cerchio, numeri, bio, "storie in evidenza" e griglia
export function ProfilePage() {
  const data = useData()
  const [tab, setTab] = useState<Tab>(() => (readSetting('gruzzolo-scheda-profilo') as Tab) || 'conti')
  if (!data) return <Splash />
  const p = data.settings.profile
  const tot = totals(data)
  const typ = typical(data)
  const rate = typ.income > 0 ? typ.surplus / typ.income : 0
  const em = emergency(data)

  function choose(t: Tab) {
    setTab(t)
    writeSetting('gruzzolo-scheda-profilo', t)
  }

  return (
    <Screen
      title={p.name || 'Profilo'}
      leftTitle
      right={
        <>
          <HeaderLink to="/conti/nuovo" label="Nuovo conto o salvadanaio">
            <Plus className="size-7" strokeWidth={1.8} />
          </HeaderLink>
          <HeaderLink to="/impostazioni" label="Impostazioni">
            <Menu className="size-7" strokeWidth={1.8} />
          </HeaderLink>
        </>
      }
    >
      <div className="flex items-center gap-5">
        <Avatar name={p.name} size="lg" ring="story" />
        <div className="grid flex-1 grid-cols-3 text-center">
          <div>
            <p className="text-[17px] leading-tight font-bold">{eur(tot.netWorth, { round: true })}</p>
            <p className="text-[13px]">patrimonio</p>
          </div>
          <div>
            <p className="text-[17px] leading-tight font-bold">{typ.income ? pct(Math.max(-1, rate)) : '—'}</p>
            <p className="text-[13px]">risparmio</p>
          </div>
          <div>
            <p className="text-[17px] leading-tight font-bold">{pots(data).length}</p>
            <p className="text-[13px]">obiettivi</p>
          </div>
        </div>
      </div>

      <div className="mt-3 text-sm">
        <p className="font-semibold">{p.name || 'Tu'}</p>
        {(p.job || p.age) && <p>{[p.job, p.age ? `${p.age} anni` : ''].filter(Boolean).join(' · ')}</p>}
        <p className="text-muted">Metodo: {savingMethods[data.settings.method].label}</p>
        <p>
          🛟 Fondo emergenza: {Number.isFinite(em.months) ? em.months.toLocaleString('it-IT', { maximumFractionDigits: 1 }) : 'molti'} mesi su {em.targetMonths}
        </p>
        {p.goals && <p className="line-clamp-2">🎯 {p.goals}</p>}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <ButtonLink to="/impostazioni/profilo" variant="secondary" size="sm">
          Modifica profilo
        </ButtonLink>
        <ButtonLink to="/chat" variant="secondary" size="sm">
          Chiedi all’AI
        </ButtonLink>
      </div>

      {/* in evidenza: i conti */}
      <div className="no-scrollbar -mx-4 mt-4 flex gap-4 overflow-x-auto px-4 pb-1">
        {activeAccounts(data)
          .filter((a) => a.kind !== 'salvadanaio')
          .map((a) => (
            <Link key={a.id} to={`/conti/${a.id}`} className="flex w-16 shrink-0 flex-col items-center gap-1 active:opacity-70">
              <span className="grid size-16 place-items-center rounded-full border border-line p-[3px]">
                <span className="grid size-full place-items-center rounded-full bg-fill text-2xl" aria-hidden="true">
                  {a.emoji}
                </span>
              </span>
              <span className="w-full truncate text-center text-xs">{a.name}</span>
            </Link>
          ))}
        <Link to="/conti/nuovo" className="flex w-16 shrink-0 flex-col items-center gap-1 active:opacity-70">
          <span className="grid size-16 place-items-center rounded-full border border-line">
            <Plus className="size-6" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <span className="text-xs">Nuovo</span>
        </Link>
      </div>

      <div className="-mx-4 mt-3 flex border-t border-line" role="tablist">
        {(
          [
            ['conti', Grid3x3, 'Conti'],
            ['obiettivi', Target, 'Obiettivi'],
            ['futuro', TrendingUp, 'Futuro'],
          ] as const
        ).map(([v, Icon, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={tab === v}
            aria-label={label}
            onClick={() => choose(v)}
            className={`flex h-11 flex-1 items-center justify-center border-t-2 ${tab === v ? 'border-ink text-ink' : 'border-transparent text-muted'}`}
          >
            <Icon className="size-6" strokeWidth={tab === v ? 2.2 : 1.6} />
          </button>
        ))}
      </div>

      {tab === 'conti' && <AccountsGrid data={data} />}
      {tab === 'obiettivi' && <Goals data={data} />}
      {tab === 'futuro' && <Future data={data} />}
    </Screen>
  )
}

const tileTone: Record<string, string> = {
  conto: 'from-sky-50 to-sky-100',
  carta: 'from-violet-50 to-violet-100',
  contanti: 'from-amber-50 to-amber-100',
  risparmio: 'from-emerald-50 to-emerald-100',
  salvadanaio: 'from-pink-50 to-pink-100',
}

function AccountsGrid({ data }: { data: Data }) {
  const tot = totals(data)
  const list = activeAccounts(data)
  return (
    <div className="-mx-4 grid grid-cols-3 gap-[2px]">
      {list.map((a) => (
        <Link key={a.id} to={`/conti/${a.id}`} className={`flex aspect-square flex-col justify-between bg-gradient-to-br p-2.5 active:opacity-80 ${tileTone[a.kind]}`}>
          <span className="text-2xl" aria-hidden="true">
            {a.emoji}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[12px] text-ink/70">{a.name}</span>
            <span className="block truncate text-[15px] font-bold tabular-nums">{eur(tot.balances.get(a.id) ?? 0, { round: true })}</span>
          </span>
        </Link>
      ))}
      <Link to="/investimenti" className="flex aspect-square flex-col justify-between bg-gradient-to-br from-lime-50 to-lime-100 p-2.5 active:opacity-80">
        <span className="text-2xl" aria-hidden="true">
          📈
        </span>
        <span>
          <span className="block text-[12px] text-ink/70">Investimenti</span>
          <span className="block truncate text-[15px] font-bold tabular-nums">{eur(tot.investments, { round: true })}</span>
        </span>
      </Link>
    </div>
  )
}

function Goals({ data }: { data: Data }) {
  const list = pots(data)
  if (!list.length)
    return (
      <>
        <Empty emoji="🐷" title="Nessun salvadanaio">
          Vacanza, auto nuova, fondo emergenza: dai un nome ai tuoi obiettivi e guardali crescere.
        </Empty>
        <ButtonLink to="/conti/nuovo?tipo=salvadanaio" className="w-full">
          Crea un salvadanaio
        </ButtonLink>
      </>
    )
  return (
    <div className="mt-3 space-y-2">
      {list.map((p) => {
        const g = goalStatus(data, p)
        return (
          <Link key={p.id} to={`/conti/${p.id}`} className="flex items-center gap-3 rounded-2xl border border-line p-3 active:bg-fill">
            <ProgressRing progress={g.progress} size={56}>
              <span aria-hidden="true">{p.emoji}</span>
            </ProgressRing>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{p.name}</span>
              <span className="block text-sm tabular-nums">
                {eur(g.balance, { round: true })}
                {g.target > 0 && <span className="text-muted"> di {eur(g.target, { round: true })}</span>}
              </span>
              <span className={`block text-[13px] ${g.onTrack ? 'text-muted' : 'font-semibold text-warn-ink'}`}>
                {g.remaining === 0 && g.target > 0
                  ? '🎉 Obiettivo raggiunto'
                  : g.required
                    ? `${g.onTrack ? '✓' : '⚠'} servono ${eur(g.required, { round: true })}/mese`
                    : g.eta
                      ? `al ritmo attuale ~${Math.ceil(g.eta)} mesi`
                      : 'nessun versamento ancora'}
              </span>
            </span>
            <span className="text-sm font-bold">{g.target > 0 ? pct(g.progress) : ''}</span>
          </Link>
        )
      })}
    </div>
  )
}

function Future({ data }: { data: Data }) {
  const typ = typical(data)
  const proj = projection(data, 12)
  const past = history(data, 6)
  const em = emergency(data)
  return (
    <div className="mt-2">
      <SectionTitle>Il tuo patrimonio tra un anno</SectionTitle>
      <LineChart points={proj.map((p) => ({ label: monthShort(p.month), value: p.value }))} label="Proiezione del patrimonio" />
      <p className="mt-1 text-[13px] text-muted">
        Se continui così: {typ.surplus >= 0 ? `+${eur(typ.surplus, { round: true })}` : eur(typ.surplus, { round: true })} al mese
        {typ.source !== 'storico' ? ' (stima basata su quanto hai dichiarato)' : ` (media degli ultimi ${typ.monthsOfData} mesi)`}. Gli investimenti sono considerati a valore
        costante.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Card className="p-3">
          <Stat label="Tra 12 mesi" value={eur(proj[proj.length - 1].value, { round: true })} detail={fullDate(addMonths(today(), 12))} />
        </Card>
        <Card className="p-3">
          <Stat
            label="Fondo emergenza"
            value={em.ok ? '✓ completo' : `${eur(Math.max(0, em.target - em.fund), { round: true })}`}
            detail={em.ok ? `${em.targetMonths} mesi coperti` : 'mancano per l’obiettivo'}
          />
        </Card>
      </div>
      {past.some((m) => m.count > 0) && (
        <>
          <SectionTitle>Risparmio degli ultimi mesi</SectionTitle>
          <ul className="space-y-1.5">
            {past.map((m) => {
              const saved = m.income - m.expense
              return (
                <li key={m.month} className="flex justify-between text-[15px]">
                  <span className="capitalize">{monthShort(m.month)}</span>
                  <span className={`font-semibold tabular-nums ${saved >= 0 ? 'text-good-ink' : 'text-bad-ink'}`}>
                    {saved >= 0 ? '▲' : '▼'} {eur(saved, { round: true, sign: true })}
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <p className="mt-4 text-[13px] text-muted">
        Vuoi sapere quando potrai comprare casa o quanto avrai a 60 anni? Chiedilo in chat: l’AI usa questi numeri. {accountKinds.salvadanaio.emoji}
      </p>
    </div>
  )
}

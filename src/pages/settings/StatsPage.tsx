import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Screen } from '../../components/Screen'
import { Button, ErrorMessage, Stat, TextField, Widget } from '../../components/ui'
import { statsKeyName, summarizeUsage, type Features, type UsageRow } from '../../lib/analytics'
import { shortDate } from '../../lib/dates'
import { readSetting, writeSetting } from '../../lib/storage'

const problems: Record<string, string> = {
  auth: 'La chiave non è giusta: controlla di averla copiata tutta.',
  not_configured: 'Sul server manca ancora la chiave delle statistiche (STATS_KEY).',
}

const names: Record<string, string> = { telefono: 'Telefono', tablet: 'Tablet', computer: 'Computer', installata: 'App installata', browser: 'Nel browser' }

/**
 * «Quanti usano AuraGruzzolo»: la dashboard del proprietario. Numeri anonimi contati dal server (analytics.ts):
 * dispositivi attivi, nuovi, da cosa, e cosa usano. Si apre con la chiave segreta, ricordata solo su questo dispositivo;
 * il link con la chiave dopo il «#» la salva da solo e poi la toglie dall'indirizzo.
 */
export function StatsPage() {
  const navigate = useNavigate()
  const [key, setKey] = useState(() => {
    const fromLink = /chiave=([\w-]+)/.exec(location.hash)?.[1]
    if (fromLink) {
      writeSetting(statsKeyName, fromLink)
      history.replaceState(history.state, '', location.pathname)
    }
    return fromLink ?? readSetting(statsKeyName) ?? ''
  })
  const [typed, setTyped] = useState('')
  const [data, setData] = useState<{ usage: UsageRow[]; features: Features } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (k: string) => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/stats', { headers: { Authorization: `Bearer ${k}` } })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) return setError(problems[body.error] ?? 'Il server non risponde: riprova tra poco.')
      setData(body)
    } catch {
      setError('Per vedere i numeri serve internet.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (key) load(key)
  }, [key, load])

  function save(e: FormEvent) {
    e.preventDefault()
    const k = typed.trim()
    if (!k) return
    writeSetting(statsKeyName, k)
    setKey(k)
  }

  if (!key)
    return (
      <Screen title="Quanti usano l’app" back="/impostazioni">
        <form onSubmit={save} className="space-y-4">
          <p className="text-base">Questa pagina è per chi gestisce l’app. Scrivi la chiave delle statistiche: resta solo su questo dispositivo.</p>
          <TextField label="Chiave" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <Button type="submit" className="w-full" disabled={!typed.trim()}>
            Apri le statistiche
          </Button>
        </form>
      </Screen>
    )

  // il server conta i giorni secondo l'ora di Greenwich: anche «oggi» qui è il suo
  const s = data ? summarizeUsage(data.usage, new Date().toISOString().slice(0, 10)) : null
  const f = data?.features ?? {}

  return (
    <Screen title="Quanti usano l’app" back="/impostazioni">
      {error && (
        <div className="mb-4 space-y-2">
          <ErrorMessage>{error}</ErrorMessage>
          <Button variant="secondary" onClick={() => load(key)} busy={busy} className="w-full">
            Riprova
          </Button>
        </div>
      )}
      {!data && !error && <p className="px-1 text-base text-muted">Chiedo i numeri al server…</p>}
      {s && (
        <>
          <section className="hero-surface mb-2 grid grid-cols-3 gap-3 rounded-2xl p-5">
            <Big label="Oggi" value={s.today} />
            <Big label="Questo mese" value={s.month.attivi} />
            <Big label="Nuovi" value={s.month.nuovi} />
          </section>
          <p className="mb-6 px-1 text-sm text-muted">
            Dispositivi, non persone: chi la usa su iPhone e computer conta due. Il mese scorso {s.prevMonth.attivi === 1 ? 'era 1' : `erano ${s.prevMonth.attivi}`}.
          </p>

          <Widget title="Giorno per giorno">
            <DayBars days={s.days} />
          </Widget>

          <Parts title="Da cosa, questo mese" groups={[s.dev, s.os, s.app]} />

          <Widget title="Cosa usano">
            <section className="grid grid-cols-2 gap-4 rounded-2xl bg-card p-4">
              <Stat label="Gruppi" value={f.groups ?? 0} detail={`${f.groups30 ?? 0} con spese nell’ultimo mese`} />
              <Stat label="Sincronizzazione" value={f.sync ?? 0} detail={`${f.sync30 ?? 0} attive nell’ultimo mese`} />
              <Stat label="Promemoria la sera" value={f.reminders ?? 0} detail="telefoni con il promemoria" />
              <Stat label="Allegati" value={f.files ?? 0} detail={`${((f.filesSize ?? 0) / 1_000_000).toFixed(1).replace('.', ',')} MB su 900`} />
            </section>
          </Widget>
        </>
      )}
      <button
        type="button"
        onClick={() => {
          writeSetting(statsKeyName, '')
          navigate('/impostazioni', { replace: true })
        }}
        className="flex min-h-11 w-full items-center justify-center text-base font-semibold text-muted"
      >
        Dimentica la chiave su questo dispositivo
      </button>
    </Screen>
  )
}

function Big({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-white/75">{label}</p>
      <p className="text-[2.25rem] leading-tight font-extrabold tabular-nums">{value}</p>
    </div>
  )
}

/** gli ultimi 30 giorni, una barretta per giorno: toccandola si legge il numero */
function DayBars({ days }: { days: { day: string; attivi: number; nuovi: number }[] }) {
  const [pick, setPick] = useState<string | null>(null)
  const max = Math.max(1, ...days.map((d) => d.attivi))
  const shown = days.find((d) => d.day === pick) ?? days[days.length - 1]
  return (
    <div className="rounded-2xl bg-card p-4">
      <p className="text-base">
        <span className="font-semibold">{shortDate(shown.day)}</span>: {shown.attivi} {shown.attivi === 1 ? 'dispositivo' : 'dispositivi'}
        {shown.nuovi > 0 && <span className="text-muted"> · {shown.nuovi === 1 ? '1 nuovo' : `${shown.nuovi} nuovi`}</span>}
      </p>
      <div className="mt-3 flex h-28 items-end gap-0.5" role="list" aria-label="Dispositivi attivi negli ultimi 30 giorni">
        {days.map((d) => (
          <button key={d.day} type="button" role="listitem" onClick={() => setPick(d.day)} aria-label={`${shortDate(d.day)}: ${d.attivi}`} className="flex h-full min-w-0 flex-1 items-end">
            <span className={`block w-full rounded-t-sm ${d.day === shown.day ? 'bg-brand' : 'bg-brand/35'}`} style={{ height: `${Math.max(d.attivi ? 4 : 1, (d.attivi / max) * 100)}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-sm text-muted">
        <span>{shortDate(days[0].day)}</span>
        <span>oggi</span>
      </div>
    </div>
  )
}

/** telefono o computer, iPhone o Android, installata o browser: ognuno con la sua barra della quota */
function Parts({ title, groups }: { title: string; groups: { name: string; n: number }[][] }) {
  const shown = groups.filter((g) => g.some((p) => p.n > 0))
  if (!shown.length) return null
  return (
    <Widget title={title}>
      <div className="space-y-4 rounded-2xl bg-card p-4">
        {shown.map((parts, i) => {
          const total = parts.reduce((s, p) => s + p.n, 0)
          return (
            <ul key={i} className="space-y-2">
              {parts.map((p) => (
                <li key={p.name}>
                  <p className="flex justify-between gap-2 text-base">
                    <span className="min-w-0 truncate">{names[p.name] ?? p.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {p.n} <span className="font-normal text-muted">· {Math.round((p.n / total) * 100)}%</span>
                    </span>
                  </p>
                  <span className="mt-1 block h-2 rounded-full bg-fill" aria-hidden="true">
                    <span className="block h-full rounded-full bg-brand" style={{ width: `${(p.n / total) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )
        })}
      </div>
    </Widget>
  )
}

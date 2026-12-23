import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { parseNumber, quantityToInput } from '../../components/invest'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Disclosure, ErrorMessage, SaveButton, Segmented } from '../../components/ui'
import { getSettings, type HoldingKind, type InvestTargets } from '../../lib/db'
import { holdingKinds } from '../../lib/labels'
import { loadPortfolio } from '../../lib/markets'
import { pct } from '../../lib/money'
import { saveInvestTargets } from '../../lib/ops'
import { portfolio } from '../../lib/portfolio'

type Texts = Record<keyof InvestTargets, Record<string, string>>
interface Line {
  key: string
  label: string
}

const toTexts = (t: Partial<Record<string, number>>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, quantityToInput(v ?? 0)]))

/** le percentuali che vorresti: le scrivi tu, l'app misura solo quanto sei lontano */
export function TargetsPage() {
  const navigate = useNavigate()
  const [lines, setLines] = useState<{ tipo: Line[]; altri: Line[]; titolo: Line[] }>()
  const [by, setBy] = useState<keyof InvestTargets>('tipo')
  const [texts, setTexts] = useState<Texts>({ tipo: {}, titolo: {} })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([loadPortfolio(), getSettings()]).then(([data, { investTargets }]) => {
      if (!alive) return
      const open = portfolio(data).open
      const all = Object.keys(holdingKinds) as HoldingKind[]
      const used = all.filter((k) => investTargets.tipo[k] || open.some((p) => p.holding.kind === k))
      const line = (k: HoldingKind) => ({ key: k, label: holdingKinds[k].label })
      setTexts({ tipo: toTexts(investTargets.tipo), titolo: toTexts(investTargets.titolo) })
      setLines({
        tipo: used.map(line),
        altri: all.filter((k) => !used.includes(k)).map(line),
        // un titolo venduto non ha più un obiettivo: con la prima modifica sparisce
        titolo: open.map((p) => ({ key: p.holding.id, label: p.holding.name })),
      })
    })
    return () => {
      alive = false
    }
  }, [])

  if (!lines) return <Splash />
  const rows = { tipo: [...lines.tipo, ...lines.altri], titolo: lines.titolo }
  const sum = rows[by].reduce((a, l) => a + (parseNumber(texts[by][l.key] ?? '') ?? 0), 0)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy || !lines) return
    const out: InvestTargets = { tipo: {}, titolo: {} }
    for (const group of ['tipo', 'titolo'] as const) {
      let total = 0
      for (const l of rows[group]) {
        const text = (texts[group][l.key] ?? '').replace('%', '').trim()
        if (!text) continue
        const v = parseNumber(text)
        if (v === null || v > 100) {
          setBy(group)
          return setError(`${l.label}: scrivi una percentuale da 0 a 100.`)
        }
        if (v > 0) out[group][l.key as HoldingKind] = v
        total += v
      }
      if (total > 100.001) {
        setBy(group)
        return setError(`In tutto fanno ${pct(total / 100, 1)}: non possono superare il 100%.`)
      }
    }
    setBusy(true)
    await saveInvestTargets(out)
    navigate(-1)
  }

  const field = (l: Line) => (
    <label key={l.key} className="flex min-h-14 items-center gap-3 px-4 py-2 text-base">
      <span className="min-w-0 flex-1 font-semibold break-words">{l.label}</span>
      <span className="relative w-24 shrink-0">
        <input
          inputMode="decimal"
          autoComplete="off"
          placeholder="–"
          value={texts[by][l.key] ?? ''}
          onChange={(e) => setTexts({ ...texts, [by]: { ...texts[by], [l.key]: e.target.value } })}
          className="h-11 w-full rounded-xl border border-line bg-field pr-9 pl-3 text-right text-base tabular-nums outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">%</span>
      </span>
    </label>
  )

  return (
    <Screen title="Obiettivi" back="/investimenti" right={<SaveButton form="obiettivi" busy={busy} />}>
      <form id="obiettivi" onSubmit={save} className="space-y-4">
        <Segmented
          label="Dividi per"
          value={by}
          onChange={setBy}
          options={[
            { value: 'tipo', label: 'Per tipo' },
            { value: 'titolo', label: 'Per titolo' },
          ]}
        />
        <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
          {(by === 'tipo' ? lines.tipo : lines.titolo).map(field)}
          {by === 'tipo' && lines.altri.length > 0 && (
            <Disclosure summary="Altri tipi">
              <div className="-mx-4 divide-y divide-line">{lines.altri.map(field)}</div>
            </Disclosure>
          )}
          <p className="flex min-h-14 items-center justify-between px-4 text-base">
            In tutto <strong className={`tabular-nums ${sum > 100.001 ? 'text-bad-ink' : ''}`}>{pct(sum / 100, 1)}</strong>
          </p>
        </div>
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </form>
    </Screen>
  )
}

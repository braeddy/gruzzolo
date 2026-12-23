import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { parseNumber, quantityText } from '../../components/invest'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { ErrorMessage, MoneyField, SaveButton, Segmented, TextField } from '../../components/ui'
import { today } from '../../lib/dates'
import type { PortfolioData } from '../../lib/portfolio'
import { loadPortfolio } from '../../lib/markets'
import { eur, parseAmount } from '../../lib/money'
import { saveValuation } from '../../lib/ops'
import { quantityOn, usesQuantity } from '../../lib/portfolio'

/** quanto vale, scritto a mano: per chi non ha un prezzo automatico o quando il prezzo non arriva */
export function ValueEditPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<PortfolioData>()
  const [mode, setMode] = useState<'tutto' | 'quota'>('tutto')
  const [text, setText] = useState('')
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    loadPortfolio().then((d) => alive && setData(d))
    return () => {
      alive = false
    }
  }, [])

  if (!data) return <Splash />
  const h = data.holdings.find((x) => x.id === id)
  const owned = quantityOn(
    data.trades.filter((t) => t.holdingId === id),
    date || today(),
  )
  const canUnit = Boolean(h && usesQuantity(h))
  const unit = canUnit && mode === 'quota'
  const price = parseNumber(text)
  // il prezzo di una quota può avere più di due decimali: si arrotonda solo il totale
  const total = unit ? (price === null ? null : Math.round(price * owned * 100)) : parseAmount(text)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!date || date > today()) return setError('La data non può essere nel futuro.')
    if (unit && owned <= 0) return setError('In quella data non avevi quote.')
    if (total === null) return setError('Scrivi il valore.')
    setBusy(true)
    await saveValuation(id, date, total)
    navigate(-1)
  }

  return (
    <Screen title="Quanto vale" subtitle={h?.name} back={`/investimenti/${id}`} right={<SaveButton form="valore" busy={busy} />}>
      <form id="valore" onSubmit={save} className="space-y-5">
        {canUnit && (
          <Segmented
            label="Che cifra scrivi"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'tutto', label: 'In tutto' },
              { value: 'quota', label: 'Una quota' },
            ]}
          />
        )}
        <MoneyField
          label={unit ? 'Prezzo di una quota' : 'Valore in tutto'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          hint={unit && owned > 0 ? `${quantityText(owned)} quote${total ? `: ${eur(total)} in tutto` : ''}` : undefined}
        />
        <TextField label="Data" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </form>
    </Screen>
  )
}

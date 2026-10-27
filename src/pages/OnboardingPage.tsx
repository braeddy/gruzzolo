import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { AppIcon, Wordmark } from '../components/Logo'
import { Button, MoneyField, Notice, SelectField, TextField, Toggle } from '../components/ui'
import { db, defaultProfile, newId, nowIso, setSetting, type IncomeType, type SavingMethod } from '../lib/db'
import { daysInMonth, monthOf, today } from '../lib/dates'
import { savingMethods } from '../lib/labels'
import { parseAmount } from '../lib/money'
import { createAccount, nextOccurrence } from '../lib/ops'

const steps = 4

// Prima apertura: 4 passi brevi per avere subito numeri sensati
export function OnboardingPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [bank, setBank] = useState('')
  const [cash, setCash] = useState('')
  const [savings, setSavings] = useState('')
  const [incomeType, setIncomeType] = useState<IncomeType>('fisso')
  const [income, setIncome] = useState('')
  const [expenses, setExpenses] = useState('')
  const [autoSalary, setAutoSalary] = useState(true)
  const [salaryDay, setSalaryDay] = useState('27')
  const [method, setMethod] = useState<SavingMethod>('50-30-20')
  const [busy, setBusy] = useState(false)

  async function finish() {
    setBusy(true)
    const main = await createAccount({ name: 'Conto corrente', kind: 'conto', emoji: '🏦', initialBalance: parseAmount(bank) ?? 0 })
    if (parseAmount(cash)) await createAccount({ name: 'Contanti', kind: 'contanti', emoji: '💶', initialBalance: parseAmount(cash)! })
    if (parseAmount(savings)) await createAccount({ name: 'Risparmi', kind: 'risparmio', emoji: '🔒', initialBalance: parseAmount(savings)! })
    const declaredIncome = parseAmount(income) ?? 0
    await setSetting('profile', {
      ...defaultProfile,
      name: name.trim(),
      incomeType,
      declaredIncome,
      declaredExpenses: parseAmount(expenses) ?? 0,
      emergencyMonths: incomeType === 'fisso' || incomeType === 'pensione' ? 6 : 9,
    })
    await setSetting('method', method)
    if (autoSalary && declaredIncome > 0 && incomeType !== 'nessuno') {
      const salary = await db.categories.filter((c) => c.name === 'Stipendio').first()
      // anche il 30 o il 31: nei mesi più corti arriva l'ultimo giorno del mese
      const day = Math.min(31, Math.max(1, Number(salaryDay) || 27))
      const t = today()
      const month = monthOf(t)
      let next = `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`
      if (next <= t) next = nextOccurrence({ frequency: 'mensile', anchorDay: day }, next)
      await db.recurring.add({
        id: newId(),
        kind: 'entrata',
        amount: declaredIncome,
        accountId: main.id,
        categoryId: salary?.id,
        note: incomeType === 'pensione' ? 'Pensione' : 'Stipendio',
        frequency: 'mensile',
        anchorDay: day,
        nextDate: next,
        active: true,
        createdAt: nowIso(),
      })
    }
    await setSetting('onboarded', true)
    navigate('/', { replace: true })
  }

  function next(e: FormEvent) {
    e.preventDefault()
    if (step < steps - 1) setStep(step + 1)
    else finish()
  }

  return (
    <div className="flex flex-1 flex-col pt-safe pb-safe">
      <div className="mx-auto flex h-12 w-full max-w-xl items-center px-2">
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)} aria-label="Indietro" className="grid size-10 place-items-center rounded-full active:bg-black/[.05]">
            <ChevronLeft className="size-7" strokeWidth={1.8} />
          </button>
        )}
        <div className="ml-auto flex gap-1.5 px-3" aria-label={`Passo ${step + 1} di ${steps}`}>
          {Array.from({ length: steps }, (_, i) => (
            <span key={i} className={`h-1.5 w-6 rounded-full ${i <= step ? 'bg-ink' : 'bg-fill-strong'}`} />
          ))}
        </div>
      </div>

      <form onSubmit={next} className="mx-auto flex w-full max-w-xl flex-1 flex-col px-6 pt-4 pb-6">
        <div className="flex-1 space-y-5">
          {step === 0 && (
            <>
              <AppIcon className="size-20" />
              <div>
                <h1 className="text-[1.75rem] leading-tight font-bold">
                  Ciao, sono <Wordmark />
                </h1>
                <p className="mt-2 text-lg text-muted">
                  Il tuo consulente per spese, risparmi e investimenti. Tieni tutto sotto controllo e chiedimi qualsiasi cosa, anche
                  «posso permettermelo?».
                </p>
              </div>
              <TextField label="Come ti chiami?" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" placeholder="Il tuo nome" />
              <Notice>I tuoi dati restano sui tuoi dispositivi. Nessun account, nessun collegamento alla banca.</Notice>
              <Link to="/collega" className="block rounded-xl border border-line bg-white p-3 text-sm hover:bg-fill">
                <span className="font-semibold text-brand">Usi già Gruzzolo su un altro dispositivo?</span> Collegalo con il codice di sincronizzazione e ritrovi
                tutti i dati.
              </Link>
              <Link to="/gruppi/entra" className="block rounded-xl border border-line bg-white p-3 text-sm hover:bg-fill">
                <span className="font-semibold text-brand">Ti hanno invitato in un gruppo?</span> Entra subito con il codice: il resto dell’app puoi configurarlo
                dopo.
              </Link>
            </>
          )}

          {step === 1 && (
            <>
              <div>
                <h1 className="text-[1.625rem] font-bold">Quanti soldi hai adesso?</h1>
                <p className="mt-1 text-muted">Cifre indicative vanno benissimo: potrai correggerle quando vuoi.</p>
              </div>
              <MoneyField label="🏦 Conto corrente" value={bank} onChange={(e) => setBank(e.target.value)} />
              <MoneyField label="💶 Contanti" value={cash} onChange={(e) => setCash(e.target.value)} hint="Lascia vuoto se non ne hai" />
              <MoneyField
                label="🔒 Risparmi da parte"
                value={savings}
                onChange={(e) => setSavings(e.target.value)}
                hint="Conto deposito o soldi che non tocchi. Gli investimenti li aggiungi dopo."
              />
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h1 className="text-[1.625rem] font-bold">Il tuo mese tipo</h1>
                <p className="mt-1 text-muted">Servono per i primi consigli, finché non avrò abbastanza movimenti.</p>
              </div>
              <SelectField label="Le tue entrate sono" value={incomeType} onChange={(e) => setIncomeType(e.target.value as IncomeType)}>
                <option value="fisso">Stipendio fisso</option>
                <option value="variabile">Variabili (partita IVA, provvigioni…)</option>
                <option value="studente">Sono studente</option>
                <option value="pensione">Pensione</option>
                <option value="nessuno">Al momento nessuna</option>
              </SelectField>
              <MoneyField label="Entrate nette al mese" value={income} onChange={(e) => setIncome(e.target.value)} />
              <MoneyField label="Spese al mese, più o meno" value={expenses} onChange={(e) => setExpenses(e.target.value)} hint="Affitto, bollette, spesa, uscite… tutto insieme" />
              {incomeType !== 'nessuno' && (
                <>
                  <Toggle checked={autoSalary} onChange={setAutoSalary} label="Registra le entrate da sole ogni mese" hint="Puoi cambiarlo in Movimenti ricorrenti" />
                  {autoSalary && (
                    <TextField label="Giorno del mese in cui arrivano" inputMode="numeric" value={salaryDay} onChange={(e) => setSalaryDay(e.target.value.replace(/\D/g, ''))} />
                  )}
                </>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <h1 className="text-[1.625rem] font-bold">Come vuoi risparmiare?</h1>
                <p className="mt-1 text-muted">Puoi cambiare idea quando vuoi.</p>
              </div>
              <div role="radiogroup" aria-label="Metodo di risparmio" className="space-y-2">
                {(Object.keys(savingMethods) as SavingMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={method === m}
                    onClick={() => setMethod(m)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${method === m ? 'border-brand bg-brand-soft/40 ring-1 ring-brand' : 'border-line bg-white'}`}
                  >
                    <span className="block font-bold">{savingMethods[m].label}</span>
                    <span className="mt-0.5 block text-sm text-muted">{savingMethods[m].description}</span>
                  </button>
                ))}
              </div>
              <p className="text-sm text-muted">
                Gruzzolo ti aiuta a ragionare sui tuoi soldi, ma non è un consulente finanziario abilitato: le decisioni restano tue.
              </p>
            </>
          )}
        </div>
        <Button type="submit" busy={busy} className="mt-6 w-full">
          {step < steps - 1 ? 'Avanti' : 'Inizia'}
        </Button>
      </form>
    </div>
  )
}

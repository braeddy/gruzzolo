import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { PhotoPicker } from '../../components/groupParts'
import { MeAvatar } from '../../components/ProfileButton'
import { ErrorMessage, MoneyField, SaveButton, SelectField, TextArea, TextField } from '../../components/ui'
import { setSetting, type IncomeType, type PayInfo, type Profile } from '../../lib/db'
import { cleanIban, formatIban, paypalName, shareMyPayment, shareMyPhoto, validIban } from '../../lib/groups'
import { centsToInput, parseAmount } from '../../lib/money'
import { safePhoto } from '../../lib/photo'
import { useData } from '../../lib/useData'

// Tu: nome e foto, i dati che servono ai calcoli (entrate e spese stimate), come ricevere i soldi dagli amici
// e quello che vuoi far sapere all'AI. Foto e dati per ricevere i soldi finiscono nella tua scheda di ogni gruppo.

function Part({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="px-1">
        <h2 className="text-lg font-bold">{title}</h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

export function ProfileEditPage() {
  const data = useData()
  const navigate = useNavigate()
  const [p, setP] = useState<Profile | null>(null)
  const [income, setIncome] = useState('')
  const [expenses, setExpenses] = useState('')
  const [paypal, setPaypal] = useState('')
  const [iban, setIban] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data && !p) {
      setP(data.settings.profile)
      setIncome(centsToInput(data.settings.profile.declaredIncome))
      setExpenses(centsToInput(data.settings.profile.declaredExpenses))
      setPaypal(data.settings.payment?.paypal ?? '')
      setIban(data.settings.payment?.iban ? formatIban(data.settings.payment.iban) : '')
    }
  }, [data, p])

  if (!data || !p) return <Splash />
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP({ ...p, [k]: v })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!p || !data) return
    setError('')
    const name = paypal.trim() ? paypalName(paypal) : null
    if (paypal.trim() && !name) return setError('Scrivi il tuo nome PayPal.me, per esempio paypal.me/MarioRossi.')
    if (iban.trim() && !validIban(iban)) return setError('L’IBAN non sembra giusto: controlla di averlo copiato tutto.')
    const pay: PayInfo | null = name || iban.trim() ? { ...(name ? { paypal: name } : {}), ...(iban.trim() ? { iban: cleanIban(iban) } : {}) } : null
    setBusy(true)
    try {
      await setSetting('profile', { ...p, declaredIncome: parseAmount(income) ?? 0, declaredExpenses: parseAmount(expenses) ?? 0 })
      // i dati per ricevere i soldi vanno anche nella tua scheda di ogni gruppo: solo se sono cambiati
      if (JSON.stringify(pay) !== JSON.stringify(data.settings.payment ?? null)) {
        await setSetting('payment', pay)
        await shareMyPayment(pay)
      }
      navigate(-1)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title="Modifica profilo" back="/impostazioni" right={<SaveButton form="profilo" busy={busy} />}>
      <form id="profilo" onSubmit={submit} className="space-y-8">
        <Part title="Tu">
          <div className="space-y-4 rounded-2xl bg-card p-4">
            <PhotoPicker
              what="la tua foto"
              photo={data.settings.groupPhoto ?? undefined}
              fallback={<MeAvatar name={p.name.trim()} photo={safePhoto(data.settings.groupPhoto ?? undefined)} size="lg" />}
              onChange={async (photo) => {
                await setSetting('groupPhoto', photo)
                await shareMyPhoto(photo)
              }}
            />
            <TextField label="Nome" value={p.name} onChange={(e) => set('name', e.target.value)} autoComplete="given-name" />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Età" inputMode="numeric" value={p.age ?? ''} onChange={(e) => set('age', Number(e.target.value.replace(/\D/g, '')) || undefined)} />
              <TextField
                label="Persone a carico"
                inputMode="numeric"
                value={String(p.dependents)}
                onChange={(e) => set('dependents', Number(e.target.value.replace(/\D/g, '')) || 0)}
              />
            </div>
            <TextField label="Lavoro" value={p.job ?? ''} onChange={(e) => set('job', e.target.value)} placeholder="Es. impiegato, studente, freelance" />
          </div>
        </Part>

        <Part title="Entrate e spese" hint="Stime che servono finché non hai qualche mese di movimenti. Facoltative.">
          <div className="space-y-4 rounded-2xl bg-card p-4">
            <SelectField label="Le tue entrate sono" value={p.incomeType} onChange={(e) => set('incomeType', e.target.value as IncomeType)}>
              <option value="fisso">Stipendio fisso</option>
              <option value="variabile">Variabili</option>
              <option value="studente">Studente</option>
              <option value="pensione">Pensione</option>
              <option value="nessuno">Al momento nessuna</option>
            </SelectField>
            <MoneyField label="Entrate nette mensili" value={income} onChange={(e) => setIncome(e.target.value)} hint="Da qui nasce il budget consigliato, se lo usi." />
            <MoneyField label="Spese mensili" value={expenses} onChange={(e) => setExpenses(e.target.value)} />
          </div>
        </Part>

        <Part title="Come ricevere i soldi" hint="Li vedono solo le persone dei tuoi gruppi: compaiono nei promemoria e quando ti devono dei soldi. Come la foto.">
          <div className="space-y-4 rounded-2xl bg-card p-4">
            <TextField
              label="PayPal.me"
              value={paypal}
              onChange={(e) => setPaypal(e.target.value)}
              placeholder="paypal.me/MarioRossi"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            <TextField label="IBAN" value={iban} onChange={(e) => setIban(e.target.value)} placeholder="IT60 X054 2811 1010 0000 0123 456" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          </div>
        </Part>

        <Part title="Per l’AI" hint="Restano sul telefono; all’AI non arrivano mai nome e lavoro.">
          <div className="space-y-4 rounded-2xl bg-card p-4">
            <TextArea label="I tuoi obiettivi" value={p.goals} onChange={(e) => set('goals', e.target.value)} placeholder="Es. comprare casa entro 5 anni, andare in pensione a 60" />
            <TextArea label="Altro da sapere" value={p.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Es. ho un finanziamento auto fino al 2027" />
          </div>
        </Part>

        {error && <ErrorMessage>{error}</ErrorMessage>}
      </form>
    </Screen>
  )
}

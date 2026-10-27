import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, MoneyField, SelectField, TextArea, TextField } from '../../components/ui'
import { setSetting, type IncomeType, type Profile, type Risk } from '../../lib/db'
import { centsToInput, parseAmount } from '../../lib/money'
import { useData } from '../../lib/useData'

export function ProfileEditPage() {
  const data = useData()
  const navigate = useNavigate()
  const [p, setP] = useState<Profile | null>(null)
  const [income, setIncome] = useState('')
  const [expenses, setExpenses] = useState('')

  useEffect(() => {
    if (data && !p) {
      setP(data.settings.profile)
      setIncome(centsToInput(data.settings.profile.declaredIncome))
      setExpenses(centsToInput(data.settings.profile.declaredExpenses))
    }
  }, [data, p])

  if (!p) return <Splash />
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP({ ...p, [k]: v })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!p) return
    await setSetting('profile', { ...p, declaredIncome: parseAmount(income) ?? 0, declaredExpenses: parseAmount(expenses) ?? 0 })
    navigate(-1)
  }

  return (
    <Screen title="Profilo finanziario" back="/impostazioni">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">Più l’AI ti conosce, più i consigli sono su misura. Tutto resta sul tuo telefono.</p>
        <TextField label="Nome" value={p.name} onChange={(e) => set('name', e.target.value)} />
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
        <SelectField label="Le tue entrate sono" value={p.incomeType} onChange={(e) => set('incomeType', e.target.value as IncomeType)}>
          <option value="fisso">Stipendio fisso</option>
          <option value="variabile">Variabili</option>
          <option value="studente">Studente</option>
          <option value="pensione">Pensione</option>
          <option value="nessuno">Al momento nessuna</option>
        </SelectField>
        <MoneyField label="Entrate nette mensili (stima)" value={income} onChange={(e) => setIncome(e.target.value)} hint="Usate finché non ci sono 2 mesi di movimenti." />
        <MoneyField label="Spese mensili (stima)" value={expenses} onChange={(e) => setExpenses(e.target.value)} />
        <SelectField
          label="Propensione al rischio negli investimenti"
          value={p.risk}
          onChange={(e) => set('risk', e.target.value as Risk)}
          hint="Bassa: non sopporti di vedere i soldi scendere. Alta: accetti cali forti per guadagnare di più nel lungo periodo."
        >
          <option value="bassa">Bassa</option>
          <option value="media">Media</option>
          <option value="alta">Alta</option>
        </SelectField>
        <SelectField
          label="Fondo emergenza desiderato"
          value={String(p.emergencyMonths)}
          onChange={(e) => set('emergencyMonths', Number(e.target.value))}
          hint="Quanti mesi di spese vuoi avere da parte per gli imprevisti. Con entrate variabili meglio di più."
        >
          {[3, 4, 6, 9, 12].map((m) => (
            <option key={m} value={m}>
              {m} mesi
            </option>
          ))}
        </SelectField>
        <TextArea label="I tuoi obiettivi" value={p.goals} onChange={(e) => set('goals', e.target.value)} placeholder="Es. comprare casa entro 5 anni, andare in pensione a 60" />
        <TextArea label="Altro da sapere" value={p.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Es. ho un finanziamento auto fino al 2027" />
        <Button type="submit" className="w-full">
          Salva
        </Button>
      </form>
    </Screen>
  )
}

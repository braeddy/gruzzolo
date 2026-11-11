import { useEffect, useState } from 'react'
import { FileDown } from 'lucide-react'
import { Button, Disclosure, ErrorMessage, MoneyField, Segmented, SelectField, TextArea } from './ui'
import { setSetting, type MonthGoal, type MonthPlan } from '../lib/db'
import type { Data } from '../lib/finance'
import { groupBriefs } from '../lib/groups'
import { centsToInput, parseAmount } from '../lib/money'
import { goalText, r0 } from '../lib/report'

// Pezzi comuni dei resoconti (mese, anno, viaggio): il pulsante del PDF, l'obiettivo del mese dopo, la tua nota.

type PdfModule = typeof import('../lib/reportPdf')

/**
 * «Salva PDF». Il modulo del PDF si scarica appena si apre la pagina: al tocco il file si crea subito, così il telefono
 * permette di aprire il menu di condivisione (dopo un'attesa lo rifiuterebbe).
 */
export function PdfButton({ make, label = 'Salva PDF' }: { make: (m: PdfModule) => { blob: Blob; name: string }; label?: string }) {
  const [mod, setMod] = useState<PdfModule | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    import('../lib/reportPdf').then(setMod, () => setNote('Non riesco a preparare il PDF: controlla la connessione e riapri la pagina.'))
  }, [])

  async function save() {
    if (!mod) return
    setNote('')
    try {
      const { blob, name } = make(mod)
      const how = await mod.deliverPdf(blob, name)
      if (how === 'scaricato') setNote(`Salvato come «${name}» nella cartella dei download.`)
    } catch (e) {
      setNote(`Non sono riuscito a creare il PDF (${(e as Error).message}).`)
    }
  }

  return (
    <div>
      <Button variant="secondary" onClick={save} disabled={!mod} className="w-full">
        <FileDown className="size-5" aria-hidden="true" />
        {label}
      </Button>
      {note && <p className="mt-2 px-1 text-sm text-muted">{note}</p>}
    </div>
  )
}

/** a che punto sei con gli amici, una riga per gruppo: per il resoconto */
export function useFriendLines() {
  const [lines, setLines] = useState<string[]>([])
  useEffect(() => {
    groupBriefs().then(
      (list) =>
        setLines(
          list
            .filter((g) => g.myBalance !== 0)
            .map((g) => `${g.name}: ${g.myBalance > 0 ? `ti devono ${r0(g.myBalance)}` : `devi ${r0(-g.myBalance)}`}`),
        ),
      () => setLines([]),
    )
  }, [])
  return lines
}

async function savePlan(data: Data, month: string, patch: Partial<MonthPlan>) {
  const plans = data.settings.monthPlans ?? {}
  const next = { ...plans[month], ...patch }
  if (!next.note) delete next.note
  if (!next.goal) delete next.goal
  await setSetting('monthPlans', { ...plans, [month]: next })
}

/** l'obiettivo per il mese dopo: quello proposto dall'app, da accettare o cambiare. Si controlla da solo nel resoconto dopo */
export function GoalEditor({ data, month, suggestion, nextLabel }: { data: Data; month: string; suggestion: MonthGoal | null; nextLabel: string }) {
  const saved = data.settings.monthPlans?.[month]?.goal ?? null
  const goal = saved ?? suggestion
  const cats = data.categories.filter((c) => c.group !== 'entrata' && !c.archived)
  const [kind, setKind] = useState<MonthGoal['kind']>(goal?.kind ?? 'categoria')
  const [categoryId, setCategoryId] = useState(goal?.kind === 'categoria' ? goal.categoryId : (cats.find((c) => c.group === 'desideri')?.id ?? cats[0]?.id ?? ''))
  const [amount, setAmount] = useState(goal ? centsToInput(goal.kind === 'categoria' ? goal.limit : goal.amount) : '')
  const [error, setError] = useState('')

  async function choose() {
    setError('')
    const cents = parseAmount(amount)
    if (!cents) return setError('Scrivi una cifra, per esempio 120.')
    if (kind === 'categoria' && !categoryId) return setError('Scegli la categoria.')
    await savePlan(data, month, { goal: kind === 'categoria' ? { kind, categoryId, limit: cents } : { kind, amount: cents } })
  }

  return (
    <div className="rounded-2xl bg-card">
      <div className="p-4">
        {goal ? (
          <>
            <p className="text-lg font-semibold">{goalText(data, goal)}</p>
            <p className="mt-1 text-sm text-muted">
              {saved ? `Lo controllo da solo nel resoconto di ${nextLabel}.` : `È la mia proposta per ${nextLabel}: se ti va bene, il prossimo resoconto ti dirà se ci sei riuscito.`}
            </p>
            {!saved && (
              <Button onClick={() => savePlan(data, month, { goal })} className="mt-3 w-full">
                Va bene
              </Button>
            )}
          </>
        ) : (
          <p className="text-base text-muted">Scegli tu una cosa da fare in {nextLabel}.</p>
        )}
      </div>
      <Disclosure summary={goal ? 'Cambia obiettivo' : 'Scegli un obiettivo'}>
        <div className="space-y-3">
          <Segmented<MonthGoal['kind']>
            label="Tipo di obiettivo"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'categoria', label: 'Spendere meno' },
              { value: 'risparmio', label: 'Mettere da parte' },
            ]}
          />
          {kind === 'categoria' && (
            <SelectField label="In cosa" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </SelectField>
          )}
          <MoneyField label={kind === 'categoria' ? 'Al massimo' : 'Almeno'} value={amount} onChange={(e) => setAmount(e.target.value)} />
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <div className="flex gap-2">
            <Button onClick={choose} className="flex-1">
              Salva obiettivo
            </Button>
            {saved && (
              <Button variant="secondary" onClick={() => savePlan(data, month, { goal: undefined })} className="flex-1">
                Nessun obiettivo
              </Button>
            )}
          </div>
        </div>
      </Disclosure>
    </div>
  )
}

/** una riga tua sul mese: tra un anno spiega perché quel mese è diverso */
export function NoteEditor({ data, month }: { data: Data; month: string }) {
  const saved = data.settings.monthPlans?.[month]?.note ?? ''
  const [text, setText] = useState(saved)
  useEffect(() => setText(saved), [saved])
  return (
    <TextArea
      label="La tua nota"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== saved && savePlan(data, month, { note: text.trim() || undefined })}
      rows={2}
      placeholder="Es. il mese del matrimonio di Luca"
      hint="Finisce anche nel PDF."
    />
  )
}

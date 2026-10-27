import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { ButtonLink, Notice } from '../../components/ui'
import { setSetting, type SavingMethod } from '../../lib/db'
import { savingMethods } from '../../lib/labels'
import { useData } from '../../lib/useData'

const extra: Record<SavingMethod, string> = {
  nessuno: '',
  '50-30-20': 'In Home vedi ogni mese quanto hai speso in necessità e desideri. Puoi cambiare il gruppo di ogni categoria in Categorie.',
  buste: 'Imposta un budget per le categorie dove spendi di più: in Home vedrai quanto resta in ogni busta.',
  'paga-prima-te': 'Crea un salvadanaio e un versamento automatico il giorno dopo lo stipendio: così risparmi prima di spendere.',
}

export function MethodPage() {
  const data = useData()
  if (!data) return <Splash />
  const current = data.settings.method
  return (
    <Screen title="Metodo di risparmio" back="/impostazioni">
      <div role="radiogroup" aria-label="Metodo di risparmio" className="space-y-2">
        {(Object.keys(savingMethods) as SavingMethod[]).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={current === m}
            onClick={() => setSetting('method', m)}
            className={`w-full rounded-2xl border p-4 text-left transition ${current === m ? 'border-brand bg-brand-soft/40 ring-1 ring-brand' : 'border-line bg-white'}`}
          >
            <span className="block font-bold">{savingMethods[m].label}</span>
            <span className="mt-0.5 block text-sm text-muted">{savingMethods[m].description}</span>
          </button>
        ))}
      </div>
      {extra[current] && <Notice className="mt-4">{extra[current]}</Notice>}
      {current === 'buste' && (
        <ButtonLink to="/impostazioni/budget" variant="secondary" className="mt-3 w-full">
          Imposta le buste
        </ButtonLink>
      )}
      {current === 'paga-prima-te' && (
        <ButtonLink to="/conti/nuovo?tipo=salvadanaio" variant="secondary" className="mt-3 w-full">
          Crea un salvadanaio
        </ButtonLink>
      )}
      <p className="mt-4 text-sm text-muted">Non sai quale scegliere? Chiedi in chat: «Quale metodo di risparmio è giusto per me?»</p>
    </Screen>
  )
}

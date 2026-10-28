import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { MethodCharts } from '../../components/MethodCharts'
import { ButtonLink, Notice } from '../../components/ui'
import { setSetting, type SavingMethod } from '../../lib/db'
import { savingMethods } from '../../lib/labels'
import { useData } from '../../lib/useData'

const extra: Record<SavingMethod, string> = {
  nessuno: '',
  '50-30-20': 'Il gruppo di ogni categoria (necessità o desiderio) si cambia in Impostazioni → Categorie.',
  buste: 'Le buste sono i budget delle categorie: falli preparare dall’app o dall’AI in Budget del mese.',
  'paga-prima-te': 'Imposta un versamento automatico verso un salvadanaio il giorno dopo lo stipendio: così risparmi prima di spendere.',
}

/** il metodo scelto con i suoi grafici, e sotto la scelta del metodo */
export function MethodPage() {
  const data = useData()
  if (!data) return <Splash />
  const current = data.settings.method
  return (
    <Screen title="Metodo di risparmio" back="/impostazioni">
      <h2 className="mb-2 px-1 text-lg font-bold">Come stai andando · {savingMethods[current].label}</h2>
      <MethodCharts data={data} />

      <h2 className="mt-6 mb-2 px-1 text-lg font-bold">Cambia metodo</h2>
      <div role="radiogroup" aria-label="Metodo di risparmio" className="space-y-2">
        {(Object.keys(savingMethods) as SavingMethod[]).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={current === m}
            onClick={() => setSetting('method', m)}
            className={`w-full rounded-2xl border p-4 text-left transition ${current === m ? 'border-brand bg-brand-soft/40 ring-1 ring-brand' : 'border-line bg-card'}`}
          >
            <span className="block text-lg font-bold">{savingMethods[m].label}</span>
            <span className="mt-0.5 block text-base text-muted">{savingMethods[m].description}</span>
          </button>
        ))}
      </div>
      {extra[current] && <Notice className="mt-4">{extra[current]}</Notice>}
      {current === 'buste' && (
        <ButtonLink to="/impostazioni/budget" variant="secondary" className="mt-3 w-full">
          Budget del mese
        </ButtonLink>
      )}
      <p className="mt-4 text-sm text-muted">Non sai quale scegliere? Chiedi al consulente: «Quale metodo di risparmio è giusto per me?»</p>
    </Screen>
  )
}

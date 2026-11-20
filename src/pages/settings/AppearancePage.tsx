import { useState } from 'react'
import { Screen } from '../../components/Screen'
import { Section, Segmented, Toggle } from '../../components/ui'
import { getTextSize, setTextSize, textSizes, type TextSize } from '../../lib/textSize'
import { getTheme, setTheme, themes, type Theme } from '../../lib/theme'
import { getGlass, setGlass, systemNoGlass } from '../../lib/glass'

// Come si vede l'app su questo dispositivo: grandezza del testo, colori ed effetto vetro (non si sincronizzano).
export function AppearancePage() {
  const [size, setSize] = useState<TextSize>(getTextSize)
  const [tema, setTema] = useState<Theme>(getTheme)
  const [vetro, setVetro] = useState(getGlass)
  return (
    <Screen title="Aspetto" back="/impostazioni">
      <Section title="Su questo dispositivo">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <span className="min-w-0 flex-1 text-base font-semibold">Testo</span>
          {/* quattro "A" sempre più grandi: si capisce senza leggere. Misure fisse in px, così il selettore resta uguale a ogni grandezza */}
          <div role="radiogroup" aria-label="Grandezza del testo" className="flex gap-1">
            {textSizes.map((t, i) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={size === t.value}
                aria-label={t.label}
                onClick={() => {
                  setSize(t.value)
                  setTextSize(t.value)
                }}
                className={`grid size-11 place-items-center rounded-full font-bold transition-transform duration-300 ease-spring active:scale-90 ${size === t.value ? 'bg-brand text-white' : 'bg-ink/[.07]'}`}
                style={{ fontSize: `${13 + i * 4}px` }}
              >
                A
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <Segmented<Theme>
            label="Colori dell’app"
            value={tema}
            onChange={(v) => {
              setTema(v)
              setTheme(v)
            }}
            options={[
              { value: 'automatico', label: 'Automatico' },
              { value: 'chiaro', label: 'Chiaro' },
              { value: 'scuro', label: 'Scuro' },
            ]}
          />
        </div>
        <div className="px-4 py-2">
          <Toggle
            label="Effetto vetro"
            hint={systemNoGlass() ? 'Spento da «Riduci trasparenza» o «Aumenta contrasto» del telefono' : 'Spento: barre e pulsanti pieni, più facili da leggere'}
            disabled={systemNoGlass()}
            checked={vetro && !systemNoGlass()}
            onChange={(v) => {
              setVetro(v)
              setGlass(v)
            }}
          />
        </div>
      </Section>
    </Screen>
  )
}

/** come si vede l'app, in una parola: per la riga del profilo (più lunga, «Aspetto» andava a capo) */
export function appearanceSummary() {
  return themes.find((t) => t.value === getTheme())?.value === 'chiaro' ? 'Chiaro' : getTheme() === 'scuro' ? 'Scuro' : 'Automatico'
}

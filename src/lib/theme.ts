import { readSetting, writeSetting } from './storage'

// Tema chiaro o scuro, scelto su questo dispositivo (non si sincronizza: il telefono può essere scuro e il PC chiaro).
// Il lavoro vero lo fa il CSS: qui mettiamo solo data-tema="scuro" su <html> e tutti i colori cambiano da soli.

export type Theme = 'automatico' | 'chiaro' | 'scuro'

export const themes: { value: Theme; label: string; hint: string }[] = [
  { value: 'automatico', label: 'Come il telefono', hint: 'Segue l’impostazione di iPhone o del computer' },
  { value: 'chiaro', label: 'Chiaro', hint: 'Sempre su sfondo chiaro' },
  { value: 'scuro', label: 'Scuro', hint: 'Sempre su sfondo scuro, più riposante di sera' },
]

const key = 'gruzzolo-tema'
const dark = () => window.matchMedia?.('(prefers-color-scheme: dark)')

export function getTheme(): Theme {
  const v = readSetting(key)
  return themes.find((t) => t.value === v)?.value ?? 'automatico'
}

/** scuro davvero, tenendo conto dell'impostazione del telefono */
export function isDark(theme = getTheme()) {
  return theme === 'scuro' || (theme === 'automatico' && !!dark()?.matches)
}

export function applyTheme(theme = getTheme()) {
  const scuro = isDark(theme)
  document.documentElement.dataset.tema = scuro ? 'scuro' : 'chiaro'
  // colore della barra di stato quando l'app è installata sull'iPhone
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scuro ? '#0e1210' : '#f1f1ed')
}

export function setTheme(theme: Theme) {
  writeSetting(key, theme)
  applyTheme(theme)
}

/** con "come il telefono" il tema cambia anche mentre l'app è aperta (es. al tramonto) */
export function watchTheme() {
  dark()?.addEventListener?.('change', () => {
    if (getTheme() === 'automatico') applyTheme()
  })
}

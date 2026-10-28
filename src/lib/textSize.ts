import { readSetting, writeSetting } from './storage'

// Dimensione del testo scelta su questo dispositivo: rimpicciolisce o ingrandisce tutta l'app (testi, pulsanti, spazi),
// perché le misure sono in "rem", cioè relative alla grandezza del testo.

export type TextSize = 'piccolo' | 'normale' | 'grande' | 'molto-grande'

export const textSizes: { value: TextSize; label: string; scale: string }[] = [
  { value: 'piccolo', label: 'Piccolo', scale: '87.5%' },
  { value: 'normale', label: 'Normale', scale: '100%' },
  { value: 'grande', label: 'Grande', scale: '112.5%' },
  { value: 'molto-grande', label: 'Molto grande', scale: '125%' },
]

const key = 'gruzzolo-testo'

export function getTextSize(): TextSize {
  const v = readSetting(key)
  return textSizes.find((t) => t.value === v)?.value ?? 'normale'
}

export function applyTextSize(size = getTextSize()) {
  document.documentElement.style.fontSize = textSizes.find((t) => t.value === size)?.scale ?? '100%'
}

export function setTextSize(size: TextSize) {
  writeSetting(key, size)
  applyTextSize(size)
}

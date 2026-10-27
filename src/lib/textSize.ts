import { readSetting, writeSetting } from './storage'

// Dimensione del testo scelta su questo dispositivo: ingrandisce tutta l'app (testi, pulsanti, spazi),
// perché le misure sono in "rem", cioè relative alla grandezza del testo.

export type TextSize = 'normale' | 'grande' | 'molto-grande'

const scale: Record<TextSize, string> = { normale: '100%', grande: '112.5%', 'molto-grande': '125%' }
const key = 'gruzzolo-testo'

export function getTextSize(): TextSize {
  const v = readSetting(key)
  return v === 'grande' || v === 'molto-grande' ? v : 'normale'
}

export function applyTextSize(size = getTextSize()) {
  document.documentElement.style.fontSize = scale[size]
}

export function setTextSize(size: TextSize) {
  writeSetting(key, size)
  applyTextSize(size)
}

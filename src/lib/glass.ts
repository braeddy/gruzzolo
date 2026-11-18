import { readSetting, writeSetting } from './storage'

// «Effetto vetro»: le barre e i pulsanti che galleggiano sono trasparenti come in iOS. Chi vede meno bene o ha un telefono
// lento lo spegne e ha superfici piene. Scelta di questo dispositivo, come il tema. Il lavoro vero lo fa il CSS
// (data-vetro="no" su <html>, vedi index.css); «Riduci trasparenza» di iPhone lo spegne comunque da solo.

const key = 'gruzzolo-vetro'

export function getGlass(): boolean {
  return readSetting(key) !== 'no'
}

export function applyGlass(on = getGlass()) {
  document.documentElement.dataset.vetro = on ? 'si' : 'no'
}

export function setGlass(on: boolean) {
  writeSetting(key, on ? 'si' : 'no')
  applyGlass(on)
}

/** «Riduci trasparenza» o «Aumenta contrasto» del telefono: il vetro è già spento e l'interruttore dell'app non conta */
export function systemNoGlass(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-transparency: reduce), (prefers-contrast: more)').matches
}

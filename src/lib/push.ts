import { readSetting, writeSetting } from './storage'

// Promemoria la sera con le notifiche del telefono. Il server (worker/index.ts, /api/push) conosce solo l'indirizzo delle
// notifiche di questo telefono, l'ora e il fuso orario: nessun dato dei conti. È una scelta di questo dispositivo
// (come il tema), quindi si ricorda qui e non nella sincronizzazione.

/** la chiave pubblica del server per le notifiche: la stessa di VAPID_PUBLIC in wrangler.jsonc */
export const vapidPublic = 'BNizi3Jy3e0_54atXSytliOcl-mA3xwimY6Yhx7_ozcJh4UiDWECBO_ioHpl7d4KPk4oOgkwoUXFD0PjtiFXjT8'

const key = 'promemoria-sera'

export type PushSupport = 'ok' | 'installa' | 'no'

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

/** sull'iPhone le notifiche ci sono solo con l'app aggiunta alla schermata Home */
export function pushSupport(): PushSupport {
  const api = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (isIos() && !standalone()) return 'installa'
  return api ? 'ok' : 'no'
}

/** l'ora del promemoria su questo telefono (null = spento) */
export function reminderHour(): number | null {
  const v = readSetting(key)
  return v === null || v === '' ? null : Number(v)
}

function toKey(b64: string) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

async function post(body: unknown) {
  const res = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error('Il server dei promemoria non risponde: riprova tra poco.')
}

/** accende (o sposta) il promemoria: chiede il permesso, va chiamata dal tocco */
export async function enableReminder(hour: number) {
  if (pushSupport() !== 'ok') throw new Error('Su questo dispositivo le notifiche non si possono usare.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Senza il permesso per le notifiche il promemoria non può arrivare. Puoi darlo nelle impostazioni del telefono, alla voce Gruzzolo.')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(vapidPublic) }))
  const json = sub.toJSON()
  await post({ action: 'subscribe', endpoint: json.endpoint, keys: json.keys, hour, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
  writeSetting(key, String(hour))
}

export async function disableReminder() {
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await post({ action: 'unsubscribe', endpoint: sub.endpoint }).catch(() => {})
      await sub.unsubscribe()
    }
  } finally {
    writeSetting(key, '')
  }
}

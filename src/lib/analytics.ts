// Quante persone usano Gruzzolo, contate dal server di Gruzzolo (niente servizi esterni). Una volta al giorno ogni
// dispositivo dice solo «sono stato usato oggi», con il tipo (telefono, tablet, computer), il sistema e se l'app è
// installata. Niente nomi, niente codici, niente identificativi: sul telefono resta solo il giorno dell'ultimo
// conteggio, per non contare due volte. I numeri li vede il proprietario nella pagina «Quanti usano Gruzzolo»
// (StatsPage), aperta con la chiave segreta STATS_KEY del server.

import { readSetting, writeSetting } from './storage'

const savedKey = 'gruzzolo-conteggio'
/** dove la pagina delle statistiche ricorda la chiave (solo su questo dispositivo) */
export const statsKeyName = 'gruzzolo-chiave-statistiche'

export interface DeviceInfo {
  dev: 'telefono' | 'tablet' | 'computer'
  os: 'iPhone' | 'Android' | 'Windows' | 'Mac' | 'altro'
  app: 'installata' | 'browser'
}

/** la pagina delle statistiche, aperta dal proprietario con il link che ha la chiave dopo il «#» */
export const statsPath = '/impostazioni/statistiche'

/**
 * All'avvio, prima di tutto il resto: se l'indirizzo è il link della dashboard, la chiave si salva subito e sparisce
 * dall'indirizzo. Prima la salvava la pagina stessa, ma dove l'app non era ancora configurata (Safari sull'iPhone,
 * aperto da WhatsApp) si finiva nell'accoglienza e la chiave andava persa.
 */
export function saveStatsKeyFromLink() {
  const key = /chiave=([\w-]+)/.exec(location.hash)?.[1]
  if (!key || location.pathname !== statsPath) return
  writeSetting(statsKeyName, key)
  history.replaceState(history.state, '', location.pathname)
}

/** che dispositivo è, solo a grandi linee */
export function deviceInfo(userAgent: string, standalone: boolean, touch: boolean): DeviceInfo {
  const ua = userAgent
  // l'iPad si presenta come un Mac, ma ha lo schermo che si tocca
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch)
  const os: DeviceInfo['os'] = /iPhone|iPod/.test(ua) || ipad ? 'iPhone' : /Android/i.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : 'altro'
  const dev: DeviceInfo['dev'] = ipad || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? 'tablet' : /iPhone|iPod|Android|Mobile/i.test(ua) ? 'telefono' : 'computer'
  return { dev, os, app: standalone ? 'installata' : 'browser' }
}

/** si conta oggi? Una volta al giorno; `mese` la prima volta nel mese, `nuovo` la prima volta in assoluto */
export function usagePlan(saved: string | null, today: string): { nuovo: boolean; mese: boolean } | null {
  if (saved === today) return null
  return { nuovo: !saved, mese: !saved || saved.slice(0, 7) !== today.slice(0, 7) }
}

function localDay() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** all'avvio e al rientro nell'app: se oggi questo dispositivo non è ancora stato contato, lo conta */
export function startUsageCount() {
  if (!import.meta.env.PROD) return
  let sending = false
  const run = async () => {
    const today = localDay()
    const plan = usagePlan(readSetting(savedKey), today)
    if (!plan || sending || !navigator.onLine) return
    sending = true
    try {
      const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
      const info = deviceInfo(navigator.userAgent, !!standalone, navigator.maxTouchPoints > 1)
      const res = await fetch('/api/conta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...info, ...plan }) })
      // se non è arrivato si riprova alla prossima apertura
      if (res.ok) writeSetting(savedKey, today)
    } catch {
      // senza rete: si riprova la prossima volta
    } finally {
      sending = false
    }
  }
  run()
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && run())
}

// ---------- i numeri per la pagina del proprietario ----------

export interface UsageRow {
  day: string
  key: string
  n: number
}
export interface Features {
  sync?: number
  sync30?: number
  groups?: number
  groups30?: number
  reminders?: number
  files?: number
  filesSize?: number
}

/** dai totali di ogni giorno: gli ultimi 30 giorni, il mese in corso e quello prima, e da cosa nel mese */
export function summarizeUsage(rows: UsageRow[], today: string) {
  const get = (day: string, key: string) => rows.find((r) => r.day === day && r.key === key)?.n ?? 0
  const days: { day: string; attivi: number; nuovi: number }[] = []
  for (let i = 29; i >= 0; i--) {
    const d = new Date(`${today}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() - i)
    const day = d.toISOString().slice(0, 10)
    days.push({ day, attivi: get(day, 'attivi'), nuovi: get(day, 'nuovi') })
  }
  const month = today.slice(0, 7)
  const prev = new Date(`${month}-01T12:00:00Z`)
  prev.setUTCMonth(prev.getUTCMonth() - 1)
  const prevMonth = prev.toISOString().slice(0, 7)
  const inMonth = (m: string, key: string) => rows.filter((r) => r.day.startsWith(m) && r.key === key).reduce((s, r) => s + r.n, 0)
  const split = (kind: 'dev' | 'os' | 'app') => {
    const parts = new Map<string, number>()
    for (const r of rows) if (r.day.startsWith(month) && r.key.startsWith(`mese:${kind}:`)) parts.set(r.key.slice(`mese:${kind}:`.length), (parts.get(r.key.slice(`mese:${kind}:`.length)) ?? 0) + r.n)
    return [...parts].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
  }
  return {
    today: get(today, 'attivi'),
    days,
    month: { attivi: inMonth(month, 'mese'), nuovi: inMonth(month, 'nuovi') },
    prevMonth: { attivi: inMonth(prevMonth, 'mese') },
    dev: split('dev'),
    os: split('os'),
    app: split('app'),
  }
}

import { liveQuery } from 'dexie'
import { db, type Category, type Recurring } from './db'
import { addDays, fromDay, today } from './dates'
import { eur } from './money'
import { nextOccurrence } from './ops'
import { readSetting, writeSetting } from './storage'

// Avvisi delle spese fisse, insieme al promemoria la sera (push.ts). Il server non sa niente delle spese fisse: manda
// ogni giorno lo stesso promemoria, e il telefono, quando lo riceve (public/push-sw.js), guarda qui se quel giorno c'è
// da avvisare di un affitto o di un abbonamento in arrivo. Per questo l'app prepara in anticipo i testi dei prossimi
// due mesi e li lascia in un piccolo database a parte, che il service worker sa leggere senza Dexie.
// Come il promemoria, è una scelta di questo dispositivo: si ricorda qui e non nella sincronizzazione.

export interface FixedReminderPrefs {
  on: boolean
  /** quanti giorni prima avvisare (0 = il giorno stesso) */
  before: number
  /** spese fisse di cui non avvisare */
  skip: string[]
}

export const beforeOptions = [
  { value: 0, label: 'Il giorno stesso' },
  { value: 1, label: 'Il giorno prima' },
  { value: 2, label: '2 giorni prima' },
  { value: 3, label: '3 giorni prima' },
  { value: 7, label: 'Una settimana prima' },
]

const key = 'promemoria-fisse'
const defaults: FixedReminderPrefs = { on: true, before: 1, skip: [] }

export function fixedReminderPrefs(): FixedReminderPrefs {
  try {
    const v = JSON.parse(readSetting(key) ?? 'null') as Partial<FixedReminderPrefs> | null
    if (!v) return defaults
    return {
      on: v.on !== false,
      before: beforeOptions.some((o) => o.value === v.before) ? (v.before as number) : defaults.before,
      skip: Array.isArray(v.skip) ? v.skip.filter((s) => typeof s === 'string') : [],
    }
  } catch {
    return defaults
  }
}

export function saveFixedReminderPrefs(p: FixedReminderPrefs) {
  writeSetting(key, JSON.stringify(p))
  void writeSchedule()
}

/** le spese fisse di cui si può essere avvisati: solo le uscite attive */
export const remindable = (list: Recurring[]) => list.filter((r) => r.active && r.kind === 'uscita')

export const fixedName = (r: Pick<Recurring, 'note' | 'categoryId'>, cats: Pick<Category, 'id' | 'name'>[]) =>
  r.note.trim() || cats.find((c) => c.id === r.categoryId)?.name || 'Spesa fissa'

export interface FixedNotice {
  /** il giorno in cui arriva l'avviso (AAAA-MM-GG) */
  day: string
  /** il giorno in cui esce la spesa */
  due: string
  title: string
  body: string
}

/** «mercoledì 2 dicembre»: mai «domani», perché il testo si prepara giorni prima che arrivi */
const dayText = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

const when = (before: number) => (before === 0 ? 'Oggi' : before === 1 ? 'Domani' : before === 7 ? 'Tra una settimana' : `Tra ${before} giorni`)

/**
 * gli avvisi da `from` per `horizon` giorni: uno per giorno, con dentro tutte le spese fisse di quel giorno.
 * Una spesa che esce in un giorno già passato (l'app non è stata aperta) non si annuncia più
 */
export function fixedNotices(list: Recurring[], cats: Pick<Category, 'id' | 'name'>[], prefs: FixedReminderPrefs, from: string, horizon = 60): FixedNotice[] {
  if (!prefs.on) return []
  const last = addDays(from, horizon)
  const byDue = new Map<string, { name: string; amount: number }[]>()
  for (const r of remindable(list)) {
    if (prefs.skip.includes(r.id)) continue
    let due = r.nextDate
    for (let i = 0; due <= addDays(last, prefs.before) && i < 400; i++) {
      if (r.endDate && due > r.endDate) break
      if (addDays(due, -prefs.before) >= from) byDue.set(due, [...(byDue.get(due) ?? []), { name: fixedName(r, cats), amount: r.amount }])
      due = nextOccurrence(r, due)
    }
  }
  return [...byDue.entries()]
    .map(([due, items]) => {
      items.sort((a, b) => b.amount - a.amount)
      const total = items.reduce((s, x) => s + x.amount, 0)
      const title = items.length === 1 ? `${when(prefs.before)}: ${items[0].name}, ${eur(items[0].amount)}` : `${when(prefs.before)}: ${items.length} spese fisse, ${eur(total)}`
      const day = prefs.before === 0 ? 'oggi' : dayText.format(fromDay(due))
      const body = items.length === 1 ? `Esce ${day}: la segna AuraGruzzolo da solo.` : items.map((x) => `${x.name} ${eur(x.amount)}`).join(' · ')
      return { day: addDays(due, -prefs.before), due, title, body }
    })
    .filter((n) => n.day >= from && n.day <= last)
    .sort((a, b) => a.day.localeCompare(b.day))
}

// ---------- il piccolo database che legge il service worker ----------

const store = { name: 'gruzzolo-promemoria', table: 'kv', key: 'fisse' }

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(store.name, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(store.table)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function writeNotices(list: FixedNotice[]) {
  const idb = await openStore()
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(store.table, 'readwrite')
    tx.objectStore(store.table).put(list, store.key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  idb.close()
}

async function writeSchedule() {
  try {
    const [list, cats] = await Promise.all([db.recurring.toArray(), db.categories.toArray()])
    await writeNotices(fixedNotices(list, cats, fixedReminderPrefs(), today()))
  } catch {
    // niente avvisi delle spese fisse finché l'app non si riapre: il promemoria la sera arriva lo stesso
  }
}

/** all'avvio: rifà gli avvisi ogni volta che cambiano le spese fisse (anche dalla sincronizzazione) e ogni giorno */
export function startFixedReminders() {
  if (typeof indexedDB === 'undefined') return
  liveQuery(() => Promise.all([db.recurring.toArray(), db.categories.toArray()])).subscribe({ next: () => void writeSchedule(), error: () => {} })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void writeSchedule()
  })
}

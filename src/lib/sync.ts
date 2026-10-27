import { useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, tableNames, type Tombstone } from './db'

// Sincronizzazione tra dispositivi (telefono, PC, tablet) senza account.
//
// Il "codice di sincronizzazione" (32 caratteri) è l'unica chiave: da lui si ricavano
//  - l'indirizzo della copia sul server,
//  - la password per scriverci,
//  - la chiave di cifratura AES: i dati partono già cifrati, il server vede solo byte illeggibili.
// Ogni dispositivo scarica la copia, la unisce ai suoi dati record per record (vince la modifica più
// recente, campo _u) e ricarica il risultato. Le eliminazioni viaggiano come "lapidi" (tabella tombstones).

const api = '/api/sync'
/** impostazioni legate a questo dispositivo: non si sincronizzano */
const deviceOnly = new Set(['lockCredential', 'lastBackup'])
/** le lapidi più vecchie di così non servono più */
const tombstoneDays = 180

type Row = Record<string, unknown> & { _u?: number }

interface Payload {
  v: 1
  tables: Record<string, Row[]>
  tombstones: Tombstone[]
}

export interface SyncState {
  code: string
  version: number
  lastSync: string | null
}

const keyOf = (table: string) => (table === 'budgets' ? 'categoryId' : table === 'settings' ? 'key' : 'id')

// ---------- stato visibile nell'app ----------

export type SyncStatus = 'spento' | 'in-corso' | 'ok' | 'offline' | 'errore'
let status: SyncStatus = 'spento'
let statusMessage = ''
const listeners = new Set<() => void>()

function setStatus(s: SyncStatus, message = '') {
  status = s
  statusMessage = message
  listeners.forEach((l) => l())
}

export function useSyncStatus() {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
  )
  return { status: s, message: statusMessage }
}

export async function getSyncState() {
  return ((await db.local.get('sync'))?.value as SyncState | undefined) ?? null
}

async function saveSyncState(state: SyncState | null) {
  if (state) await db.local.put({ key: 'sync', value: state })
  else await db.local.delete('sync')
}

export function useSyncState() {
  return useLiveQuery(getSyncState)
}

// ---------- registrare quando e cosa cambia ----------

let applyingRemote = false
let timer: ReturnType<typeof setTimeout> | undefined

/** dopo ogni modifica: sincronizza tra poco (le modifiche ravvicinate partono insieme) */
export function scheduleSync(delay = 2500) {
  clearTimeout(timer)
  timer = setTimeout(() => syncNow().catch(() => {}), delay)
}

for (const name of tableNames) {
  const table = db.table(name)
  const local = (key: unknown) => name === 'settings' && deviceOnly.has(String(key))
  table.hook('creating', function (key, obj: Row) {
    if (applyingRemote) return
    obj._u = Date.now()
    if (!local(key ?? obj.key)) scheduleSync()
  })
  table.hook('updating', function (_mods, key) {
    if (applyingRemote) return
    if (!local(key)) scheduleSync()
    return { _u: Date.now() }
  })
  table.hook('deleting', function (key, _obj, tx) {
    if (applyingRemote || local(key)) return
    const k = String(key)
    tx.on('complete', () => {
      db.tombstones.put({ table: name, key: k, at: Date.now() }).catch(() => {})
    })
    scheduleSync()
  })
}

// ---------- codice e cifratura ----------

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  let bits = ''
  for (const b of bytes) bits += b.toString(2).padStart(8, '0')
  let out = ''
  for (let i = 0; i < bits.length; i += 5) out += alphabet[parseInt(bits.slice(i, i + 5), 2)]
  return out
}

/** toglie spazi e trattini, corregge le lettere che si confondono (O→0, I/L→1) */
export function normalizeCode(input: string) {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
}

export function formatCode(code: string) {
  return code.match(/.{1,4}/g)?.join('-') ?? code
}

function codeBytes(code: string) {
  let bits = ''
  for (const ch of code) {
    const v = alphabet.indexOf(ch)
    if (v < 0) throw new Error('Il codice contiene caratteri non validi.')
    bits += v.toString(2).padStart(5, '0')
  }
  return new Uint8Array(Array.from({ length: 20 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2)))
}

const enc = new TextEncoder()
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

interface Keys {
  id: string
  auth: string
  key: CryptoKey
}

async function deriveKeys(code: string): Promise<Keys> {
  if (code.length !== 32) throw new Error('Il codice deve avere 32 caratteri.')
  const base = await crypto.subtle.importKey('raw', codeBytes(code), 'HKDF', false, ['deriveBits', 'deriveKey'])
  const params = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('gruzzolo'), info: enc.encode(info) })
  const [id, auth, key] = await Promise.all([
    crypto.subtle.deriveBits(params('id'), base, 256),
    crypto.subtle.deriveBits(params('auth'), base, 256),
    crypto.subtle.deriveKey(params('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  ])
  return { id: hex(id), auth: hex(auth), key }
}

async function streamBytes(data: BufferSource, transform: CompressionStream | DecompressionStream) {
  const stream = new Blob([data]).stream().pipeThrough(transform)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function toBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function encrypt(keys: Keys, payload: Payload) {
  const zipped = await streamBytes(enc.encode(JSON.stringify(payload)), new CompressionStream('gzip'))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keys.key, zipped))
  const out = new Uint8Array(iv.length + sealed.length)
  out.set(iv)
  out.set(sealed, iv.length)
  return toBase64(out)
}

async function decrypt(keys: Keys, data: string): Promise<Payload> {
  const bytes = fromBase64(data)
  let zipped: ArrayBuffer
  try {
    zipped = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, keys.key, bytes.subarray(12))
  } catch {
    throw new Error('Non riesco a leggere i dati: il codice non è quello giusto.')
  }
  return JSON.parse(new TextDecoder().decode(await streamBytes(zipped, new DecompressionStream('gzip'))))
}

// ---------- server ----------

class SyncError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function call(keys: Keys, method: 'GET' | 'PUT' | 'DELETE', body?: unknown) {
  let res: Response
  try {
    res = await fetch(`${api}/${keys.id}`, {
      method,
      headers: { Authorization: `Bearer ${keys.auth}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new SyncError('Sei offline: sincronizzo appena torna la connessione.', 0)
  }
  const data = (await res.json().catch(() => ({}))) as { version?: number; data?: string; error?: string }
  if (!res.ok) {
    const msg =
      res.status === 404
        ? 'Nessun dato trovato con questo codice. Controlla di averlo scritto bene.'
        : res.status === 413
          ? 'I dati sono troppi per la sincronizzazione gratuita.'
          : res.status === 403
            ? 'Il codice non è valido.'
            : 'Il server di sincronizzazione non risponde. Riprovo più tardi.'
    throw new SyncError(msg, res.status)
  }
  return data
}

// ---------- unione dei dati ----------

async function localPayload(): Promise<Payload> {
  const tables: Record<string, Row[]> = {}
  for (const name of tableNames) {
    const rows = (await db.table(name).toArray()) as Row[]
    tables[name] = name === 'settings' ? rows.filter((r) => !deviceOnly.has(String(r.key))) : rows
  }
  return { v: 1, tables, tombstones: await db.tombstones.toArray() }
}

/** unisce due copie: per ogni record vince la modifica più recente, le lapidi cancellano ciò che è più vecchio */
export function merge(a: Payload, b: Payload): Payload {
  const oldest = Date.now() - tombstoneDays * 86400000
  const tombs = new Map<string, Tombstone>()
  for (const t of [...a.tombstones, ...b.tombstones]) {
    if (t.at < oldest) continue
    const k = `${t.table}|${t.key}`
    if ((tombs.get(k)?.at ?? -1) < t.at) tombs.set(k, t)
  }
  const tables: Record<string, Row[]> = {}
  for (const name of tableNames) {
    const pk = keyOf(name)
    const map = new Map<string, Row>()
    for (const r of [...(b.tables[name] ?? []), ...(a.tables[name] ?? [])]) {
      const k = String(r[pk])
      const cur = map.get(k)
      if (!cur || (r._u ?? 0) > (cur._u ?? 0)) map.set(k, r)
    }
    tables[name] = [...map.entries()].filter(([k, r]) => (tombs.get(`${name}|${k}`)?.at ?? -1) < (r._u ?? 0)).map(([, r]) => r)
  }
  return { v: 1, tables, tombstones: [...tombs.values()] }
}

/** "impronta" di una copia: se due copie hanno la stessa, non serve scrivere */
function fingerprint(p: Payload) {
  const parts: string[] = []
  for (const name of tableNames) {
    const pk = keyOf(name)
    parts.push(name, ...(p.tables[name] ?? []).map((r) => `${String(r[pk])}:${r._u ?? 0}`).sort())
  }
  parts.push('t', ...p.tombstones.map((t) => `${t.table}|${t.key}:${t.at}`).sort())
  return parts.join(',')
}

/** scrive nel database di questo dispositivo la copia unita, senza farla risultare "modifica nuova" */
async function applyLocal(merged: Payload, current: Payload, replaceAll = false) {
  const all = [...tableNames.map((n) => db.table(n)), db.tombstones]
  applyingRemote = true
  try {
    await db.transaction('rw', all, async () => {
      for (const name of tableNames) {
        const table = db.table(name)
        const pk = keyOf(name)
        const now = new Map((current.tables[name] ?? []).map((r) => [String(r[pk]), r]))
        const next = merged.tables[name] ?? []
        const keep = new Set(next.map((r) => String(r[pk])))
        const toDelete = replaceAll ? [...now.keys()] : [...now.keys()].filter((k) => !keep.has(k))
        if (toDelete.length) await table.bulkDelete(toDelete)
        const toPut = replaceAll ? next : next.filter((r) => now.get(String(r[pk]))?._u !== r._u || !now.has(String(r[pk])))
        if (toPut.length) await table.bulkPut(toPut)
      }
      await db.tombstones.clear()
      if (merged.tombstones.length) await db.tombstones.bulkPut(merged.tombstones)
    })
  } finally {
    applyingRemote = false
  }
}

// ---------- operazioni ----------

let running: Promise<void> | null = null
let again = false

/** scarica, unisce, ricarica. replaceRemote: la copia di questo dispositivo sostituisce quella sul server */
export function syncNow(opts: { replaceRemote?: boolean } = {}): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    try {
      do {
        again = false
        await syncOnce(opts.replaceRemote ?? false)
      } while (again)
    } finally {
      running = null
    }
  })()
  return running
}

async function syncOnce(replaceRemote: boolean) {
  const state = await getSyncState()
  if (!state) return setStatus('spento')
  if (!navigator.onLine) return setStatus('offline', 'Sei offline: sincronizzo appena torna la connessione.')
  setStatus('in-corso')
  try {
    const keys = await deriveKeys(state.code)
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = await call(keys, 'GET').catch((e: SyncError) => {
        if (e.status === 404) return null
        throw e
      })
      const local = await localPayload()
      const remotePayload = remote?.data ? await decrypt(keys, remote.data) : null
      const merged = remotePayload && !replaceRemote ? merge(local, remotePayload) : local
      if (fingerprint(merged) !== fingerprint(local)) await applyLocal(merged, local)
      let version = remote?.version ?? 0
      if (!remotePayload || fingerprint(merged) !== fingerprint(remotePayload)) {
        try {
          version = (await call(keys, 'PUT', { version, data: await encrypt(keys, merged) })).version ?? version + 1
        } catch (e) {
          // un altro dispositivo ha scritto nel frattempo: si riparte dall'unione
          if ((e as SyncError).status === 409) continue
          throw e
        }
      }
      await saveSyncState({ ...state, version, lastSync: new Date().toISOString() })
      return setStatus('ok')
    }
    setStatus('errore', 'Troppe modifiche insieme: riprovo tra poco.')
  } catch (e) {
    const err = e as SyncError
    setStatus(err.status === 0 ? 'offline' : 'errore', err.message)
  }
}

/** primo dispositivo: crea un codice nuovo e carica i dati */
export async function startSync() {
  const code = newCode()
  await saveSyncState({ code, version: 0, lastSync: null })
  await syncNow()
  return code
}

/** altro dispositivo: scarica i dati collegati al codice; quelli di questo dispositivo vengono sostituiti */
export async function joinSync(input: string) {
  const code = normalizeCode(input)
  const keys = await deriveKeys(code)
  const remote = await call(keys, 'GET')
  const payload = await decrypt(keys, remote.data ?? '')
  await applyLocal(payload, await localPayload(), true)
  await saveSyncState({ code, version: remote.version ?? 0, lastSync: new Date().toISOString() })
  setStatus('ok')
}

/** scollega questo dispositivo; deleteRemote cancella anche la copia sul server (per tutti i dispositivi) */
export async function stopSync(deleteRemote = false) {
  const state = await getSyncState()
  if (state && deleteRemote) await call(await deriveKeys(state.code), 'DELETE')
  await saveSyncState(null)
  setStatus('spento')
}

/** all'avvio: sincronizza adesso, al ritorno nell'app, quando torna internet e ogni minuto mentre la usi */
export function startAutoSync() {
  syncNow().catch(() => {})
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow().catch(() => {})
  })
  window.addEventListener('online', () => syncNow().catch(() => {}))
  setInterval(() => {
    if (document.visibilityState === 'visible') syncNow().catch(() => {})
  }, 60_000)
}

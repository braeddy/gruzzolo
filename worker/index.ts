// Il piccolo server di Gruzzolo (Cloudflare Workers, piano gratuito).
// Fa solo poche cose, tutto il resto dell'app gira sul telefono:
//  1. /api/sync   custodisce una copia CIFRATA dei dati per vederli da più dispositivi.
//                 Il server non può leggerla: la chiave è nel codice di sincronizzazione, che resta sui dispositivi.
//  2. /api/group  spese condivise dei gruppi, un record cifrato per ogni spesa/pagamento/persona.
//                 Anche qui la chiave è nel codice del gruppo, che conoscono solo i membri.
//     Gli allegati delle spese (/api/group/<id>/file/<file>) sono file cifrati allo stesso modo, in Workers KV.
//  3. /api/push   il promemoria la sera: solo l'indirizzo delle notifiche e l'ora, nessun dato.
//  4. /api/conta  quanti usano l'app: solo totali per giorno; /api/stats li legge per il proprietario (chiave STATS_KEY).
//  5. /api/quote, /api/history, /api/chart, /api/search   prezzi di borsa per la pagina Investimenti (quotes.ts): riceve solo i codici dei titoli.

import { sendPush } from './push'
import { quotesApi } from './quotes'

interface D1Result<T> {
  results: T[]
}
interface D1Statement {
  bind(...values: unknown[]): D1Statement
  first<T>(): Promise<T | null>
  run(): Promise<unknown>
  all<T>(): Promise<D1Result<T>>
}
interface D1Database {
  prepare(sql: string): D1Statement
  batch<T>(statements: D1Statement[]): Promise<D1Result<T>[]>
}
interface KVNamespace {
  get(key: string, type: 'arrayBuffer'): Promise<ArrayBuffer | null>
  put(key: string, value: ArrayBuffer): Promise<void>
  delete(key: string): Promise<void>
}
interface Env {
  DB: D1Database
  /** gli allegati cifrati delle spese dei gruppi (piano gratuito: 1 GB in tutto, 1.000 scritture al giorno) */
  FILES: KVNamespace
  ASSETS: { fetch(req: Request): Promise<Response> }
  /** chiave pubblica VAPID (la stessa di src/lib/push.ts) */
  VAPID_PUBLIC?: string
  /** chiave privata VAPID in JWK: è un segreto (wrangler secret put VAPID_PRIVATE_JWK) */
  VAPID_PRIVATE_JWK?: string
  VAPID_SUBJECT?: string
  /** chiave segreta della dashboard «Quanti usano Gruzzolo» (wrangler secret put STATS_KEY) */
  STATS_KEY?: string
}

const MAX_DATA = 1_900_000

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// ---------- sincronizzazione ----------

interface VaultRow {
  auth: string
  version: number
  data: string
  updated_at: string
}

async function sync(req: Request, env: Env, id: string) {
  if (!/^[0-9a-f]{64}$/.test(id)) return json({ error: 'id' }, 400)
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  if (!/^[0-9a-f]{64}$/.test(token)) return json({ error: 'auth' }, 401)
  const auth = await sha256(token)
  const row = await env.DB.prepare('SELECT auth, version, data, updated_at FROM vaults WHERE id = ?').bind(id).first<VaultRow>()
  if (row && row.auth !== auth) return json({ error: 'auth' }, 403)

  if (req.method === 'GET') {
    if (!row) return json({ error: 'missing' }, 404)
    return json({ version: row.version, data: row.data, updatedAt: row.updated_at })
  }

  if (req.method === 'PUT') {
    const body = (await req.json().catch(() => null)) as { version?: number; data?: string } | null
    if (!body || typeof body.data !== 'string' || typeof body.version !== 'number') return json({ error: 'body' }, 400)
    if (body.data.length > MAX_DATA) return json({ error: 'too_big' }, 413)
    const now = new Date().toISOString()
    if (!row) {
      if (body.version !== 0) return json({ error: 'missing' }, 404)
      await env.DB.prepare('INSERT INTO vaults (id, auth, version, data, updated_at) VALUES (?, ?, 1, ?, ?)').bind(id, auth, body.data, now).run()
      return json({ version: 1, updatedAt: now })
    }
    // qualcun altro ha salvato nel frattempo: il dispositivo deve prima unire i dati nuovi
    if (body.version !== row.version) return json({ error: 'conflict', version: row.version }, 409)
    await env.DB.prepare('UPDATE vaults SET version = version + 1, data = ?, updated_at = ? WHERE id = ? AND version = ?')
      .bind(body.data, now, id, row.version)
      .run()
    return json({ version: row.version + 1, updatedAt: now })
  }

  if (req.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM vaults WHERE id = ?').bind(id).run()
    return json({ ok: true })
  }
  return json({ error: 'method' }, 405)
}

// ---------- gruppi ----------

const MAX_RECORD = 16_000
const MAX_RECORDS_PER_GROUP = 20_000

async function group(req: Request, env: Env, id: string, url: URL) {
  if (!/^[0-9a-f]{64}$/.test(id)) return json({ error: 'id' }, 400)
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  if (!/^[0-9a-f]{64}$/.test(token)) return json({ error: 'auth' }, 401)
  const auth = await sha256(token)
  const row = await env.DB.prepare('SELECT auth FROM group_vaults WHERE id = ?').bind(id).first<{ auth: string }>()
  if (row && row.auth !== auth) return json({ error: 'auth' }, 403)

  // novità dopo il numero "since": chiamato ogni pochi secondi da chi ha il gruppo aperto
  if (req.method === 'GET') {
    if (!row) return json({ error: 'missing' }, 404)
    const since = Math.max(0, Number(url.searchParams.get('since')) || 0)
    const { results } = await env.DB.prepare('SELECT seq, rec_id AS id, data FROM group_records WHERE group_id = ? AND seq > ? ORDER BY seq LIMIT 500')
      .bind(id, since)
      .all<{ seq: number; id: string; data: string }>()
    return json({ records: results, more: results.length === 500 })
  }

  if (req.method === 'POST') {
    const body = (await req.json().catch(() => null)) as { create?: boolean; records?: { id: string; data: string }[] } | null
    const records = body?.records
    if (!Array.isArray(records) || records.length < 1 || records.length > 50) return json({ error: 'body' }, 400)
    if (records.some((r) => typeof r.id !== 'string' || !/^[\w-]{1,64}$/.test(r.id) || typeof r.data !== 'string' || r.data.length > MAX_RECORD))
      return json({ error: 'body' }, 400)
    const now = new Date().toISOString()
    if (!row) {
      if (!body?.create) return json({ error: 'missing' }, 404)
      await env.DB.prepare('INSERT INTO group_vaults (id, auth, created_at) VALUES (?, ?, ?)').bind(id, auth, now).run()
    } else {
      const count = await env.DB.prepare('SELECT count(*) AS n FROM group_records WHERE group_id = ?').bind(id).first<{ n: number }>()
      if ((count?.n ?? 0) > MAX_RECORDS_PER_GROUP) return json({ error: 'too_big' }, 413)
    }
    // REPLACE cancella la versione vecchia e ne scrive una nuova con un numero più alto: così gli altri la vedono come novità
    const results = await env.DB.batch<{ seq: number }>(
      records.map((r) =>
        env.DB.prepare('INSERT OR REPLACE INTO group_records (group_id, rec_id, data, updated_at) VALUES (?, ?, ?, ?) RETURNING seq').bind(id, r.id, r.data, now),
      ),
    )
    return json({ seqs: results.map((r) => r.results[0]?.seq ?? null) })
  }

  if (req.method === 'DELETE') {
    if (!row) return json({ ok: true })
    // via anche gli allegati: nessuno potrebbe più aprirli
    const { results: files } = await env.DB.prepare('SELECT id FROM group_files WHERE group_id = ?').bind(id).all<{ id: string }>()
    for (const f of files) await env.FILES.delete(`${id}/${f.id}`)
    await env.DB.batch([
      env.DB.prepare('DELETE FROM group_records WHERE group_id = ?').bind(id),
      env.DB.prepare('DELETE FROM group_files WHERE group_id = ?').bind(id),
      env.DB.prepare('DELETE FROM group_vaults WHERE id = ?').bind(id),
    ])
    return json({ ok: true })
  }
  return json({ error: 'method' }, 405)
}

// ---------- allegati delle spese dei gruppi ----------
// Il file arriva già cifrato con il codice del gruppo: il server ne conosce solo il peso.
// Lo spazio gratuito di KV è 1 GB in tutto: ogni gruppo ha la sua parte, e tutti insieme non lo riempiono mai.

const MAX_FILE = 2_100_000
const MAX_GROUP_FILES = 100_000_000
const MAX_ALL_FILES = 900_000_000

async function groupFile(req: Request, env: Env, id: string, fileId: string) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  if (!/^[0-9a-f]{64}$/.test(token)) return json({ error: 'auth' }, 401)
  const row = await env.DB.prepare('SELECT auth FROM group_vaults WHERE id = ?').bind(id).first<{ auth: string }>()
  if (!row) return json({ error: 'missing' }, 404)
  if (row.auth !== (await sha256(token))) return json({ error: 'auth' }, 403)
  const key = `${id}/${fileId}`

  if (req.method === 'GET') {
    const data = await env.FILES.get(key, 'arrayBuffer')
    if (!data) return json({ error: 'missing' }, 404)
    return new Response(data, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } })
  }

  if (req.method === 'PUT') {
    const data = await req.arrayBuffer()
    if (data.byteLength < 29 || data.byteLength > MAX_FILE) return json({ error: 'too_big' }, 413)
    const used = await env.DB.batch<{ n: number | null }>([
      env.DB.prepare('SELECT sum(size) AS n FROM group_files WHERE group_id = ? AND id <> ?').bind(id, fileId),
      env.DB.prepare('SELECT sum(size) AS n FROM group_files'),
    ])
    if ((used[0].results[0]?.n ?? 0) + data.byteLength > MAX_GROUP_FILES) return json({ error: 'group_full' }, 413)
    if ((used[1].results[0]?.n ?? 0) + data.byteLength > MAX_ALL_FILES) return json({ error: 'full' }, 507)
    await env.FILES.put(key, data)
    await env.DB.prepare('INSERT OR REPLACE INTO group_files (group_id, id, size, created_at) VALUES (?, ?, ?, ?)')
      .bind(id, fileId, data.byteLength, new Date().toISOString())
      .run()
    return json({ ok: true })
  }

  if (req.method === 'DELETE') {
    await env.FILES.delete(key)
    await env.DB.prepare('DELETE FROM group_files WHERE group_id = ? AND id = ?').bind(id, fileId).run()
    return json({ ok: true })
  }
  return json({ error: 'method' }, 405)
}

// ---------- 3. /api/push: il promemoria la sera ----------
// Per ogni telefono solo l'indirizzo delle notifiche, l'ora scelta e il fuso orario. Ogni ora il server guarda a chi
// tocca e manda lo stesso promemoria a tutti: non sa niente dei conti.

const pushHosts = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[\w.-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/
const MAX_SUBS = 5000

async function subId(endpoint: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function validTz(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length > 64) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

async function push(req: Request, env: Env) {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const body = (await req.json().catch(() => null)) as {
    action?: string
    endpoint?: string
    keys?: { p256dh?: string; auth?: string }
    hour?: number
    tz?: string
  } | null
  if (!body || typeof body.endpoint !== 'string' || body.endpoint.length > 1000) return json({ error: 'body' }, 400)
  let host = ''
  try {
    const u = new URL(body.endpoint)
    if (u.protocol !== 'https:') throw new Error()
    host = u.hostname
  } catch {
    return json({ error: 'endpoint' }, 400)
  }
  if (!pushHosts.test(host)) return json({ error: 'endpoint' }, 400)
  const id = await subId(body.endpoint)
  if (body.action === 'unsubscribe') {
    await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(id).run()
    return json({ ok: true })
  }
  // «Mandami una notifica di prova»: subito, solo a un telefono già iscritto. Dice come ha risposto il servizio
  // delle notifiche (Apple, Google...), così si capisce se il problema è sul server o sul telefono
  if (body.action === 'test') {
    const s = await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE id = ?').bind(id).first<{ endpoint: string; p256dh: string; auth: string }>()
    if (!s) return json({ error: 'missing' }, 404)
    if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC) return json({ error: 'vapid' }, 503)
    const vapid = { publicKey: env.VAPID_PUBLIC, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK) as JsonWebKey, subject: env.VAPID_SUBJECT ?? 'https://gruzzolo.app' }
    const status = await sendPush(s, JSON.stringify({ title: 'Gruzzolo', body: 'Prova riuscita: il promemoria arriva così.', url: '/impostazioni/promemoria', kind: 'prova' }), vapid)
    if (status === 404 || status === 410) {
      await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(id).run()
      return json({ error: 'gone', status }, 410)
    }
    return json({ ok: status < 300, status })
  }
  const { p256dh, auth } = body.keys ?? {}
  const hour = Number(body.hour)
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) return json({ error: 'keys' }, 400)
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !validTz(body.tz)) return json({ error: 'hour' }, 400)
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>()
  const exists = await env.DB.prepare('SELECT id FROM push_subs WHERE id = ?').bind(id).first()
  if (!exists && (count?.n ?? 0) >= MAX_SUBS) return json({ error: 'full' }, 503)
  await env.DB.prepare(
    'INSERT INTO push_subs (id, endpoint, p256dh, auth, hour, tz, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, hour = excluded.hour, tz = excluded.tz',
  )
    .bind(id, body.endpoint, p256dh, auth, hour, body.tz, new Date().toISOString())
    .run()
  return json({ ok: true })
}

/** ora e giorno di adesso nel fuso orario di quel telefono */
function localNow(tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  )
  return { hour: Number(parts.hour), day: `${parts.year}-${parts.month}-${parts.day}` }
}

const reminder = JSON.stringify({ title: 'Gruzzolo', body: 'Hai segnato le spese di oggi? Tocca qui per aggiungerle.', url: '/nuovo' })

async function sendReminders(env: Env) {
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC) return
  const vapid = { publicKey: env.VAPID_PUBLIC, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK) as JsonWebKey, subject: env.VAPID_SUBJECT ?? 'https://gruzzolo.app' }
  const { results } = await env.DB.prepare('SELECT id, endpoint, p256dh, auth, hour, tz, last_sent FROM push_subs').all<{
    id: string
    endpoint: string
    p256dh: string
    auth: string
    hour: number
    tz: string
    last_sent: string | null
  }>()
  for (const s of results) {
    const now = localNow(s.tz)
    if (now.hour !== s.hour || s.last_sent === now.day) continue
    try {
      const status = await sendPush(s, reminder, vapid)
      if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(s.id).run()
      else if (status < 300) await env.DB.prepare('UPDATE push_subs SET last_sent = ? WHERE id = ?').bind(now.day, s.id).run()
    } catch {
      // un telefono che non risponde non deve fermare gli altri
    }
  }
}

// ---------- 4. /api/conta e /api/stats: quanti usano l'app ----------
// Ogni dispositivo, una volta al giorno, dice solo «sono stato usato oggi» con il tipo (telefono, tablet, computer),
// il sistema e se l'app è installata: niente nomi, niente codici, niente indirizzi IP salvati. Il server tiene solo i
// totali di ogni giorno (tabella usage). Chi ha la chiave STATS_KEY (il proprietario) li legge con /api/stats.

const usageValues: Record<string, string[]> = {
  dev: ['telefono', 'tablet', 'computer'],
  os: ['iPhone', 'Android', 'Windows', 'Mac', 'altro'],
  app: ['installata', 'browser'],
}

async function countUse(req: Request, env: Env) {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const text = await req.text()
  if (text.length > 300) return json({ error: 'body' }, 400)
  const body = (() => {
    try {
      return JSON.parse(text) as Record<string, unknown>
    } catch {
      return null
    }
  })()
  if (!body) return json({ error: 'body' }, 400)
  for (const [k, list] of Object.entries(usageValues)) if (!list.includes(String(body[k]))) return json({ error: 'body' }, 400)
  const keys = ['attivi', `dev:${body.dev}`, `os:${body.os}`, `app:${body.app}`]
  if (body.nuovo === true) keys.push('nuovi')
  // la prima volta nel mese: serve a contare i dispositivi diversi del mese, e da cosa
  if (body.mese === true) keys.push('mese', `mese:dev:${body.dev}`, `mese:os:${body.os}`, `mese:app:${body.app}`)
  const day = new Date().toISOString().slice(0, 10)
  await env.DB.batch(keys.map((k) => env.DB.prepare('INSERT INTO usage (day, key, n) VALUES (?, ?, 1) ON CONFLICT (day, key) DO UPDATE SET n = n + 1').bind(day, k)))
  return json({ ok: true })
}

async function stats(req: Request, env: Env) {
  if (req.method !== 'GET') return json({ error: 'method' }, 405)
  if (!env.STATS_KEY) return json({ error: 'not_configured' }, 503)
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  if ((await sha256(token)) !== (await sha256(env.STATS_KEY))) return json({ error: 'auth' }, 403)
  const now = Date.now()
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  const from = day(now - 62 * 86_400_000)
  const month30 = day(now - 30 * 86_400_000)
  const [rows, features] = await env.DB.batch<Record<string, number | string | null>>([
    env.DB.prepare('SELECT day, key, n FROM usage WHERE day >= ? ORDER BY day').bind(from),
    env.DB.prepare(
      `SELECT
        (SELECT count(*) FROM vaults) AS sync,
        (SELECT count(*) FROM vaults WHERE updated_at >= ?) AS sync30,
        (SELECT count(*) FROM group_vaults) AS groups,
        (SELECT count(DISTINCT group_id) FROM group_records WHERE updated_at >= ?) AS groups30,
        (SELECT count(*) FROM push_subs) AS reminders,
        (SELECT count(*) FROM group_files) AS files,
        (SELECT coalesce(sum(size), 0) FROM group_files) AS filesSize`,
    ).bind(month30, month30),
  ])
  return json({ usage: rows.results, features: features.results[0] ?? {} })
}

export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url)
    const path = url.pathname
    try {
      if (path.startsWith('/api/sync/')) return await sync(req, env, path.slice('/api/sync/'.length))
      const file = /^\/api\/group\/([0-9a-f]{64})\/file\/([\w-]{1,64})$/.exec(path)
      if (file) return await groupFile(req, env, file[1], file[2])
      if (path.startsWith('/api/group/')) return await group(req, env, path.slice('/api/group/'.length), url)
      if (path === '/api/push') return await push(req, env)
      if (path === '/api/conta') return await countUse(req, env)
      if (path === '/api/stats') return await stats(req, env)
      const quotes = await quotesApi(url)
      if (quotes) return quotes
      if (path.startsWith('/api/')) return json({ error: 'not_found' }, 404)
    } catch (e) {
      return json({ error: 'server', message: (e as Error).message }, 500)
    }
    return env.ASSETS.fetch(req)
  },
  // ogni ora: i promemoria di chi li ha chiesti a quest'ora
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(sendReminders(env))
  },
}

// Il piccolo server di Gruzzolo (Cloudflare Workers, piano gratuito).
// Fa solo due cose, tutto il resto dell'app gira sul telefono:
//  1. /api/sync   custodisce una copia CIFRATA dei dati per vederli da più dispositivi.
//                 Il server non può leggerla: la chiave è nel codice di sincronizzazione, che resta sui dispositivi.
//  2. /api/group  spese condivise dei gruppi, un record cifrato per ogni spesa/pagamento/persona.
//                 Anche qui la chiave è nel codice del gruppo, che conoscono solo i membri.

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
interface Env {
  DB: D1Database
  ASSETS: { fetch(req: Request): Promise<Response> }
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
    await env.DB.batch([
      env.DB.prepare('DELETE FROM group_records WHERE group_id = ?').bind(id),
      env.DB.prepare('DELETE FROM group_vaults WHERE id = ?').bind(id),
    ])
    return json({ ok: true })
  }
  return json({ error: 'method' }, 405)
}

export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url)
    const path = url.pathname
    try {
      if (path.startsWith('/api/sync/')) return await sync(req, env, path.slice('/api/sync/'.length))
      if (path.startsWith('/api/group/')) return await group(req, env, path.slice('/api/group/'.length), url)
      if (path.startsWith('/api/')) return json({ error: 'not_found' }, 404)
    } catch (e) {
      return json({ error: 'server', message: (e as Error).message }, 500)
    }
    return env.ASSETS.fetch(req)
  },
}

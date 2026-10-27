// Il piccolo server di Gruzzolo (Cloudflare Workers, piano gratuito).
// Fa solo tre cose, tutto il resto dell'app gira sul telefono:
//  1. /api/sync   custodisce una copia CIFRATA dei dati per vederli da più dispositivi.
//                 Il server non può leggerla: la chiave è nel codice di sincronizzazione, che resta sui dispositivi.
//  2. /api/group  spese condivise dei gruppi, un record cifrato per ogni spesa/pagamento/persona.
//                 Anche qui la chiave è nel codice del gruppo, che conoscono solo i membri.
//  3. /api/quote, /api/history, /api/search   prezzi di ETF, azioni, crypto... presi da Yahoo Finance
//                 (gratis, di solito con 15 minuti di ritardo). Il telefono non può chiamarlo direttamente.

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
interface Ctx {
  waitUntil(p: Promise<unknown>): void
}
declare const caches: { default: { match(req: Request): Promise<Response | undefined>; put(req: Request, res: Response): Promise<void> } }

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

// ---------- prezzi ----------

const yahoo = 'https://query1.finance.yahoo.com'
const ua = { 'User-Agent': 'Mozilla/5.0 (compatible; Gruzzolo/1.0)' }

/** chiede a Yahoo e tiene la risposta in cache per qualche secondo, così non lo tempestiamo di richieste */
async function cached(url: string, seconds: number, ctx: Ctx) {
  const key = new Request(url)
  const hit = await caches.default.match(key)
  if (hit) return hit.json()
  const res = await fetch(url, { headers: ua })
  if (!res.ok) return null
  const body = await res.json()
  ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify(body), { headers: { 'Cache-Control': `max-age=${seconds}` } })))
  return body
}

interface ChartMeta {
  symbol: string
  currency?: string
  longName?: string
  shortName?: string
  instrumentType?: string
  fullExchangeName?: string
  regularMarketPrice?: number
  regularMarketTime?: number
  chartPreviousClose?: number
  previousClose?: number
  regularMarketChangePercent?: number
}
interface ChartResponse {
  chart?: { result?: { meta: ChartMeta; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] }
}

async function meta(symbol: string, ctx: Ctx) {
  const body = (await cached(`${yahoo}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`, 60, ctx)) as ChartResponse | null
  return body?.chart?.result?.[0]?.meta ?? null
}

/** quanti euro vale 1 unità della valuta (le sterline di Londra arrivano in pence: GBp) */
async function eurRate(currency: string | undefined, ctx: Ctx) {
  if (!currency || currency === 'EUR') return 1
  const pence = currency === 'GBp' || currency === 'GBX'
  const cur = pence ? 'GBP' : currency.toUpperCase()
  const m = await meta(`EUR${cur}=X`, ctx)
  if (!m?.regularMarketPrice) return null
  return (pence ? 0.01 : 1) / m.regularMarketPrice
}

async function quote(symbol: string, ctx: Ctx) {
  const m = await meta(symbol, ctx)
  if (!m || typeof m.regularMarketPrice !== 'number') return { symbol, error: 'not_found' }
  const prev = m.chartPreviousClose ?? m.previousClose
  const changePct = typeof m.regularMarketChangePercent === 'number' ? m.regularMarketChangePercent / 100 : prev ? m.regularMarketPrice / prev - 1 : 0
  return {
    symbol: m.symbol,
    name: m.longName ?? m.shortName ?? m.symbol,
    type: m.instrumentType ?? '',
    exchange: m.fullExchangeName ?? '',
    currency: m.currency ?? '',
    price: m.regularMarketPrice,
    changePct,
    time: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
    eurRate: await eurRate(m.currency, ctx),
  }
}

const ranges: Record<string, { range: string; interval: string; ttl: number }> = {
  '1g': { range: '1d', interval: '5m', ttl: 120 },
  '1m': { range: '1mo', interval: '1d', ttl: 1800 },
  '6m': { range: '6mo', interval: '1d', ttl: 3600 },
  '1a': { range: '1y', interval: '1d', ttl: 3600 },
  '5a': { range: '5y', interval: '1wk', ttl: 21600 },
}

async function history(symbol: string, r: string, ctx: Ctx) {
  const opt = ranges[r] ?? ranges['1a']
  const body = (await cached(`${yahoo}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${opt.range}&interval=${opt.interval}`, opt.ttl, ctx)) as ChartResponse | null
  const res = body?.chart?.result?.[0]
  if (!res) return { symbol, points: [] }
  const close = res.indicators?.quote?.[0]?.close ?? []
  const points = (res.timestamp ?? [])
    .map((t, i) => ({ t: t * 1000, c: close[i] }))
    .filter((p): p is { t: number; c: number } => typeof p.c === 'number')
  return { symbol, currency: res.meta.currency ?? '', points }
}

const kinds = new Set(['EQUITY', 'ETF', 'MUTUALFUND', 'CRYPTOCURRENCY', 'INDEX', 'CURRENCY', 'FUTURE'])

async function search(q: string, ctx: Ctx) {
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=12&newsCount=0&listsCount=0`
  const body = (await cached(url, 3600, ctx)) as { quotes?: { symbol: string; shortname?: string; longname?: string; exchDisp?: string; quoteType?: string }[] } | null
  return (body?.quotes ?? [])
    .filter((x) => x.symbol && kinds.has(x.quoteType ?? ''))
    .map((x) => ({ symbol: x.symbol, name: x.longname ?? x.shortname ?? x.symbol, exchange: x.exchDisp ?? '', type: x.quoteType ?? '' }))
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx) {
    const url = new URL(req.url)
    const path = url.pathname
    try {
      if (path.startsWith('/api/sync/')) return await sync(req, env, path.slice('/api/sync/'.length))
      if (path.startsWith('/api/group/')) return await group(req, env, path.slice('/api/group/'.length), url)
      if (path === '/api/quote') {
        const symbols = (url.searchParams.get('s') ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40)
        return json({ quotes: await Promise.all(symbols.map((s) => quote(s, ctx))) })
      }
      if (path === '/api/history') return json(await history(url.searchParams.get('s') ?? '', url.searchParams.get('r') ?? '1a', ctx))
      if (path === '/api/search') {
        const q = (url.searchParams.get('q') ?? '').trim()
        return json({ results: q ? await search(q, ctx) : [] })
      }
      if (path.startsWith('/api/')) return json({ error: 'not_found' }, 404)
    } catch (e) {
      return json({ error: 'server', message: (e as Error).message }, 500)
    }
    return env.ASSETS.fetch(req)
  },
}

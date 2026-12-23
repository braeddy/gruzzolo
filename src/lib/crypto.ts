// Cifratura usata da sincronizzazione, gruppi e backup. Tutto avviene sul dispositivo:
// al server arrivano solo dati già cifrati.

// ---------- codici (sincronizzazione: 32 caratteri, gruppi: 24) ----------

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** codice casuale leggibile (niente O, I, L, U che si confondono) */
export function newCode(bytes = 20) {
  const raw = crypto.getRandomValues(new Uint8Array(bytes))
  let bits = ''
  for (const b of raw) bits += b.toString(2).padStart(8, '0')
  let out = ''
  for (let i = 0; i + 5 <= bits.length; i += 5) out += alphabet[parseInt(bits.slice(i, i + 5), 2)]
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

/** i 20 (o 15) byte scritti nel codice: da qui nascono le chiavi, anche nel widget (`src/widget/`) */
export function codeBytes(code: string) {
  let bits = ''
  for (const ch of code) {
    const v = alphabet.indexOf(ch)
    if (v < 0) throw new Error('Il codice contiene caratteri non validi.')
    bits += v.toString(2).padStart(5, '0')
  }
  return new Uint8Array(Array.from({ length: Math.floor(bits.length / 8) }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2)))
}

const enc = /* @__PURE__ */ new TextEncoder()
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

export interface Keys {
  /** indirizzo dei dati sul server */
  id: string
  /** password per leggere e scrivere sul server */
  auth: string
  /** chiave AES per cifrare: non lascia mai il dispositivo */
  key: CryptoKey
}

/** dal codice ricava indirizzo, password e chiave (salt diverso per sincronizzazione e gruppi) */
export async function deriveKeys(code: string, salt = 'gruzzolo'): Promise<Keys> {
  const base = await crypto.subtle.importKey('raw', codeBytes(code), 'HKDF', false, ['deriveBits', 'deriveKey'])
  const params = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(salt), info: enc.encode(info) })
  const [id, auth, key] = await Promise.all([
    crypto.subtle.deriveBits(params('id'), base, 256),
    crypto.subtle.deriveBits(params('auth'), base, 256),
    crypto.subtle.deriveKey(params('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  ])
  return { id: hex(id), auth: hex(auth), key }
}

/** chiave da una password scelta dall'utente (backup): lenta apposta, per resistere ai tentativi */
export async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310_000 }, base, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
}

// ---------- byte, compressione, base64 ----------

async function streamBytes(data: BufferSource, transform: CompressionStream | DecompressionStream) {
  const stream = new Blob([data]).stream().pipeThrough(transform)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export function toBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export function randomBytes(n: number) {
  return crypto.getRandomValues(new Uint8Array(n))
}

/** un file (allegato) → AES-GCM: vettore iniziale + dati cifrati, senza base64 perché viaggia così com'è */
export async function encryptBytes(key: CryptoKey, plain: ArrayBuffer) {
  const iv = randomBytes(12)
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain))
  const out = new Uint8Array(iv.length + sealed.length)
  out.set(iv)
  out.set(sealed, iv.length)
  return out
}

export async function decryptBytes(key: CryptoKey, data: ArrayBuffer) {
  const bytes = new Uint8Array(data)
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12))
  } catch {
    throw new Error('Non riesco ad aprire l’allegato: forse è stato rovinato.')
  }
}

/** oggetto → (gzip) → AES-GCM → base64. Il risultato contiene anche il vettore iniziale */
export async function encryptJson(key: CryptoKey, value: unknown, zip = true) {
  const plain = enc.encode(JSON.stringify(value))
  const data = zip ? await streamBytes(plain, new CompressionStream('gzip')) : plain
  const iv = randomBytes(12)
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data))
  const out = new Uint8Array(iv.length + sealed.length)
  out.set(iv)
  out.set(sealed, iv.length)
  return toBase64(out)
}

export async function decryptJson<T>(key: CryptoKey, data: string, zip = true, wrongKeyMessage = 'Non riesco a leggere i dati: il codice non è quello giusto.'): Promise<T> {
  const bytes = fromBase64(data)
  let plain: ArrayBuffer
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12))
  } catch {
    throw new Error(wrongKeyMessage)
  }
  const raw = zip ? await streamBytes(plain, new DecompressionStream('gzip')) : new Uint8Array(plain)
  return JSON.parse(new TextDecoder().decode(raw)) as T
}

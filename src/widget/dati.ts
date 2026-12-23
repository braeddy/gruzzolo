import { gcm } from '@noble/ciphers/aes.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { gunzipSync, strFromU8, strToU8 } from 'fflate'
import { codeBytes } from '../lib/crypto'
import { defaultProfile, defaultSettings, type Account, type Budget, type Category, type GroupRow, type Recurring, type Settings, type Transaction } from '../lib/db'
import { newestFirst, type Data } from '../lib/finance'

// Il widget gira dentro Scriptable, che non ha la cifratura del browser (WebCrypto) né il database dell'app:
// legge la copia cifrata della sincronizzazione e la apre qui, con le stesse chiavi di `lib/crypto.ts`.

export interface WidgetKeys {
  id: string
  auth: string
  key: Uint8Array
}

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

/** come `deriveKeys` in lib/crypto.ts (una prova controlla che escano uguali) */
export function widgetKeys(code: string): WidgetKeys {
  const raw = codeBytes(code)
  const derive = (info: string) => hkdf(sha256, raw, strToU8('gruzzolo'), strToU8(info), 32)
  return { id: hex(derive('id')), auth: hex(derive('auth')), key: derive('key') }
}

const base64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function fromBase64(text: string) {
  const s = text.replace(/=+$/, '')
  const out = new Uint8Array(Math.floor((s.length * 3) / 4))
  let bits = 0
  let have = 0
  let n = 0
  for (let i = 0; i < s.length; i++) {
    bits = ((bits << 6) | base64.indexOf(s[i])) & 0xffffff
    have += 6
    if (have >= 8) {
      have -= 8
      out[n++] = (bits >> have) & 255
    }
  }
  return out
}

interface Row {
  [k: string]: unknown
}

/** la copia cifrata del server → gli stessi dati che `loadData` legge dal telefono */
export function openVault(key: Uint8Array, sealed: string): Data {
  const bytes = fromBase64(sealed)
  const plain = gcm(key, bytes.subarray(0, 12)).decrypt(bytes.subarray(12))
  const { tables } = JSON.parse(strFromU8(gunzipSync(plain))) as { tables: Record<string, Row[] | undefined> }
  const rows = <T>(name: string) => (tables[name] ?? []) as unknown as T[]
  const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order
  const saved = Object.fromEntries(rows<{ key: string; value: unknown }>('settings').map((r) => [r.key, r.value])) as Partial<Settings>
  return {
    accounts: rows<Account>('accounts').sort(byOrder),
    transactions: rows<Transaction>('transactions').sort(newestFirst),
    categories: rows<Category>('categories').sort(byOrder),
    budgets: rows<Budget>('budgets'),
    recurring: rows<Recurring>('recurring'),
    groups: rows<GroupRow>('groups'),
    settings: { ...defaultSettings, ...saved, profile: { ...defaultProfile, ...saved.profile } },
  }
}

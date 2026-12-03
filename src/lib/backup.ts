import { db, nowIso, setSetting, tableNames } from './db'
import { getSyncState, syncNow } from './sync'
import { today } from './dates'
import { decryptJson, encryptJson, fromBase64, passwordKey, randomBytes, toBase64 } from './crypto'

// Copia di sicurezza: un file .json che puoi salvare in File/iCloud e ricaricare su un altro telefono.
// Con la password il contenuto è cifrato (AES): chi trova il file senza password non può leggerlo.
// La chiave dell'AI e il blocco Face ID restano fuori: sono legati a questo telefono.

const privateKeys = new Set(['ai', 'lockCredential'])

interface Plain {
  app: 'gruzzolo'
  version: 1
  exportedAt: string
  tables: Record<string, unknown[]>
}

interface Sealed {
  app: 'gruzzolo'
  version: 2
  encrypted: true
  salt: string
  data: string
}

export class PasswordNeeded extends Error {
  constructor() {
    super('Questo backup è protetto: scrivi la password.')
  }
}

export async function exportBackup(password = '') {
  const tables: Record<string, unknown[]> = {}
  for (const name of tableNames) {
    const rows = await db.table(name).toArray()
    tables[name] = name === 'settings' ? rows.filter((r: { key: string }) => !privateKeys.has(r.key)) : rows
  }
  const plain: Plain = { app: 'gruzzolo', version: 1, exportedAt: nowIso(), tables }
  let json: string
  if (password) {
    const salt = randomBytes(16)
    const sealed: Sealed = { app: 'gruzzolo', version: 2, encrypted: true, salt: toBase64(salt), data: await encryptJson(await passwordKey(password, salt), plain) }
    json = JSON.stringify(sealed)
  } else json = JSON.stringify(plain)
  const file = new File([json], `gruzzolo-backup-${today()}.json`, { type: 'application/json' })

  // su iPhone il foglio "Condividi" permette di salvarlo in File o mandarlo dove vuoi
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Backup AuraGruzzolo' })
      await setSetting('lastBackup', nowIso())
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  await setSetting('lastBackup', nowIso())
}

/** manda il file al telefono o al computer: su iPhone passa dal foglio "Condividi" */
async function saveFile(file: File, title: string) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/**
 * Tutti i movimenti in un foglio di calcolo (CSV): si apre con Excel, Numbers o Fogli Google.
 * Punto e virgola e virgola decimale, come vuole l'italiano; il BOM fa leggere bene gli accenti a Excel.
 */
export async function exportCsv() {
  const [transactions, categories, accounts] = await Promise.all([
    db.transactions.orderBy('date').toArray(),
    db.categories.toArray(),
    db.accounts.toArray(),
  ])
  const name = (list: { id: string; name: string }[], id?: string) => (id ? (list.find((x) => x.id === id)?.name ?? '') : '')
  const cell = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const rows = [
    ['Data', 'Tipo', 'Importo', 'Categoria', 'Conto', 'Verso', 'Nota'],
    ...transactions.map((t) => [
      t.date,
      t.kind,
      (t.amount / 100).toFixed(2).replace('.', ','),
      name(categories, t.categoryId),
      name(accounts, t.accountId),
      name(accounts, t.toAccountId),
      t.note,
    ]),
  ]
  const csv = '\ufeff' + rows.map((r) => r.map((x) => cell(String(x))).join(';')).join('\r\n')
  await saveFile(new File([csv], `gruzzolo-movimenti-${today()}.csv`, { type: 'text/csv' }), 'Movimenti AuraGruzzolo')
}

/** true se il file è un backup protetto da password */
export async function backupNeedsPassword(file: File) {
  try {
    return !!(JSON.parse(await file.text()) as Partial<Sealed>).encrypted
  } catch {
    return false
  }
}

/** un file qualunque letto come backup: i campi vanno controllati */
type AnyBackup = { app?: string; encrypted?: boolean; salt?: string; data?: string; tables?: Record<string, unknown[]> }

export async function importBackup(file: File, password = '') {
  let data: AnyBackup
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('Questo file non è un backup di AuraGruzzolo.')
  }
  if (data.app !== 'gruzzolo') throw new Error('Questo file non è un backup di AuraGruzzolo.')
  if (data.encrypted) {
    if (!password) throw new PasswordNeeded()
    const key = await passwordKey(password, fromBase64(data.salt ?? ''))
    data = await decryptJson<Plain>(key, data.data ?? '', true, 'Password sbagliata: riprova.')
  }
  const tables = data.tables
  if (!tables) throw new Error('Questo file non è un backup di AuraGruzzolo.')
  await db.transaction('rw', [...tableNames.map((n) => db.table(n)), db.groupRecords, db.local], async () => {
    for (const name of tableNames) {
      const rows = tables[name] ?? []
      const table = db.table(name)
      if (name === 'settings') {
        // tieni chiave AI e blocco di questo telefono
        const keep = (await table.toArray()).filter((r: { key: string }) => privateKeys.has(r.key))
        await table.clear()
        await table.bulkPut([...(rows as { key: string }[]).filter((r) => !privateKeys.has(r.key)), ...keep])
      } else {
        await table.clear()
        await table.bulkPut(rows)
      }
    }
    // le spese dei gruppi si riscaricano dal server
    await db.groupRecords.clear()
    await db.local.where('key').startsWith('gseq:').delete()
  })
  // con la sincronizzazione attiva il backup diventa la versione buona anche per gli altri dispositivi
  if (await getSyncState()) await syncNow({ replaceRemote: true })
}

export async function wipeAll() {
  await db.delete()
  location.reload()
}

import { db, nowIso, setSetting, tableNames } from './db'
import { getSyncState, syncNow } from './sync'
import { today } from './dates'

// Copia di sicurezza: un file .json che puoi salvare in File/iCloud e ricaricare su un altro telefono.
// La chiave dell'AI e il blocco Face ID restano fuori: sono legati a questo telefono.

const privateKeys = new Set(['ai', 'lockCredential'])

export async function exportBackup() {
  const tables: Record<string, unknown[]> = {}
  for (const name of tableNames) {
    const rows = await db.table(name).toArray()
    tables[name] = name === 'settings' ? rows.filter((r: { key: string }) => !privateKeys.has(r.key)) : rows
  }
  const json = JSON.stringify({ app: 'gruzzolo', version: 1, exportedAt: nowIso(), tables })
  const file = new File([json], `gruzzolo-backup-${today()}.json`, { type: 'application/json' })

  // su iPhone il foglio "Condividi" permette di salvarlo in File o mandarlo dove vuoi
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Backup Gruzzolo' })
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

export async function importBackup(file: File) {
  const data = JSON.parse(await file.text()) as { app?: string; tables?: Record<string, unknown[]> }
  if (data.app !== 'gruzzolo' || !data.tables) throw new Error('Questo file non è un backup di Gruzzolo.')
  await db.transaction('rw', tableNames.map((n) => db.table(n)), async () => {
    for (const name of tableNames) {
      const rows = data.tables![name] ?? []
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
  })
  // con la sincronizzazione attiva il backup diventa la versione buona anche per gli altri dispositivi
  if (await getSyncState()) await syncNow({ replaceRemote: true })
}

export async function wipeAll() {
  await db.delete()
  location.reload()
}

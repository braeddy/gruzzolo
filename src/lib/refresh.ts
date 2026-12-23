import { db } from './db'
import { pullGroup } from './groups'
import { refreshPrices } from './markets'
import { runRecurring } from './ops'
import { syncNow } from './sync'

/** "tira giù per aggiornare": dati degli altri dispositivi, gruppi, movimenti programmati e prezzi degli investimenti (che se non arrivano lo dicono nella loro pagina) */
export async function refreshAll() {
  if (!navigator.onLine) throw new Error('Sei offline: aggiorno appena torna internet.')
  const groups = await db.groups.toArray()
  const results = await Promise.allSettled([syncNow(), runRecurring(), refreshPrices(), ...groups.map((g) => pullGroup(g.id))])
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
  if (failed) throw failed.reason instanceof Error ? failed.reason : new Error('Qualcosa non si è aggiornato. Riprova tra poco.')
}

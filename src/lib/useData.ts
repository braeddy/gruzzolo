import { useLiveQuery } from 'dexie-react-hooks'
import { loadData } from './finance'

/** tutti i dati, aggiornati da soli a ogni modifica del database (undefined mentre carica) */
export function useData() {
  return useLiveQuery(loadData)
}

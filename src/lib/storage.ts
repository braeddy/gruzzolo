// localStorage può essere bloccato (es. navigazione privata): l'app non deve mai rompersi per questo.
// Qui vanno solo comodità (ultima scheda aperta, avvisi già visti): i dati veri stanno nel database (db.ts).
export function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // impostazione non salvata: pazienza, resta valida fino alla chiusura
  }
}

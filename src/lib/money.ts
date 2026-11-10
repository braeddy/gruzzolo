// Importi: nel database sempre centesimi interi; qui la conversione da e verso il testo in italiano.

// in italiano Intl non mette il punto delle migliaia sotto 10.000 ("2117 €"): lo forziamo
const always = { useGrouping: 'always' as unknown as boolean }

const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', ...always })
const euroRound = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, ...always })
const plain = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, ...always })

/** 123456 → "1.234,56 €" */
export function eur(cents: number, opts: { round?: boolean; sign?: boolean; exact?: boolean } = {}) {
  const value = cents / 100
  // sopra i 10.000 € i centesimi non si mostrano, tranne dove le cifre si devono poter sommare a occhio (exact)
  const text = (!opts.exact && (opts.round || Math.abs(value) >= 10000) ? euroRound : euro).format(Math.abs(value))
  if (value < 0) return `−${text}`
  if (opts.sign && value > 0) return `+${text}`
  return text
}

/** importo compatto per gli assi dei grafici: 1.200 → "1,2k" */
export function eurShort(cents: number) {
  const v = cents / 100
  const abs = Math.abs(v)
  const sign = v < 0 ? '−' : ''
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toLocaleString('it-IT', { maximumFractionDigits: 1 })}M`
  if (abs >= 1000) return `${sign}${(abs / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })}k`
  return `${sign}${Math.round(abs)}`
}

/** per riempire un campo di testo: 1250 → "12,50" */
export function centsToInput(cents: number) {
  return cents ? plain.format(cents / 100).replace(/\./g, '') : ''
}

/** "1.234,5" / "1234.50" / "12" → centesimi; null se non è un numero valido */
export function parseAmount(text: string): number | null {
  let t = text.replace(/[€\s]/g, '').replace(/^[+-]/, '')
  if (!t) return null
  // con sia punto che virgola: l'ultimo è il separatore dei decimali
  if (t.includes(',') && t.includes('.')) {
    t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  } else if (t.includes(',')) {
    t = t.replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    // "1.250" all'italiana = milleduecentocinquanta
    t = t.replace(/\./g, '')
  }
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n * 100)
}

export function pct(value: number, digits = 0) {
  return `${(value * 100).toLocaleString('it-IT', { maximumFractionDigits: digits })}%`
}

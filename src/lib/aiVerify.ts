// Il controllo delle cifre: ogni importo in euro scritto dall'AI deve risultare dai dati, dagli strumenti
// o dalle parole dell'utente. Un consulente che inventa un numero è peggio di uno che dice "non lo so".

/** "1.200,50" o "1200.5" → centesimi. Accetta il formato italiano e quello dei numeri JSON */
export function toCents(raw: string): number | null {
  const s = raw.replace(/[.,]+$/, '').replace(/\s/g, '')
  if (!s) return null
  let n: number
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) n = Number(s.replace(/\./g, '').replace(',', '.'))
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) n = Number(s.replace(/,/g, ''))
  else n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n * 100) : null
}

const moneyPattern = /€\s*(\d[\d.,\s]*\d|\d)|(\d[\d.,]*)\s*(mila\s*)?(?:€|euro\b|eur\b)/gi

/** gli importi scritti in un testo, così come appaiono */
export function moneyMentions(text: string): { label: string; cents: number }[] {
  const out: { label: string; cents: number }[] = []
  for (const m of text.matchAll(moneyPattern)) {
    const cents = toCents(m[1] ?? m[2] ?? '')
    if (cents === null) continue
    out.push({ label: m[0].trim(), cents: m[3] ? cents * 1000 : cents })
  }
  return out
}

/** tutti i numeri presenti nelle fonti: cifre dei dati, risultati degli strumenti, parole dell'utente */
export function knownAmounts(sources: string[]): number[] {
  const out = new Set<number>()
  for (const text of sources)
    for (const m of text.matchAll(/\d[\d.,]*\d|\d/g)) {
      const c = toCents(m[0])
      if (c !== null && c > 0) out.add(c)
    }
  return [...out]
}

/** è la stessa cifra, o la stessa arrotondata come farebbe una persona (1.557 → 1.550 o 1.600) */
function sameFigure(k: number, cents: number) {
  if (Math.abs(k - cents) <= Math.max(100, k * 0.005)) return true
  return [500, 1000, 5000, 10000, 50000, 100000].some((step) => step <= k * 0.15 && Math.round(k / step) * step === cents)
}

/** una cifra nota. Riportata su un anno o su un mese vale solo se la frase parla di quello */
function isKnown(cents: number, known: number[], reply: string) {
  const yearly = /\banno\b|\bannu|12 mesi|dodici mesi/i.test(reply)
  const monthly = /\bmese\b|\bmensil/i.test(reply)
  return known.some((k) => sameFigure(k, cents) || (yearly && sameFigure(k * 12, cents)) || (monthly && sameFigure(k / 12, cents)))
}

/** gli importi della risposta che non risultano da nessuna parte. Sotto i 5 € non vale la pena di fermarsi */
export function unknownFigures(reply: string, sources: string[]): string[] {
  const known = knownAmounts(sources)
  const seen = new Set<string>()
  const out: string[] = []
  for (const m of moneyMentions(reply)) {
    if (m.cents < 500 || isKnown(m.cents, known, reply) || seen.has(m.label)) continue
    seen.add(m.label)
    out.push(m.label)
  }
  return out
}

/** quanti "token" pesa un testo: stima prudente, in italiano un token vale circa 3-4 caratteri */
export function estimateTokens(text: string) {
  return Math.ceil(text.length / 3.2)
}

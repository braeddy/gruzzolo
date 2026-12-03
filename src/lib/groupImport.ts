import { euroNumber } from './receipt'

// Un gruppo che esiste già in un'altra app, portato in AuraGruzzolo quando lo si crea:
//  - Splid: il PDF «Riepilogo» (l'esportazione gratuita). Una riga per spesa con titolo, importo, chi ha pagato, data e
//    poi due colonne per persona: in verde quanto ha pagato, in rosso la sua parte. Le righe «Pagamento» sono rimborsi.
//  - Splitwise: il CSV esportato. Una riga per spesa con data, descrizione, categoria, costo, valuta e una colonna per
//    persona con il saldo di quella spesa (quanto ci ha guadagnato o perso). «Payment» = rimborso, «Total balance» = totali.
// Qui solo la lettura, senza rete né database: ne esce l'elenco di persone, spese e rimborsi con i nomi, che la pagina
// mostra in anteprima prima di creare il gruppo. Le righe che non tornano si saltano e si dice quali.

export interface ImportedExpense {
  title: string
  amount: number
  paidBy: string
  /** quanto tocca a ciascuno, per nome (centesimi): la somma è sempre uguale ad amount */
  shares: Record<string, number>
  date: string
}

export interface ImportedPayment {
  from: string
  to: string
  amount: number
  date: string
  /** rimborso di pochi centesimi aggiunto per avere gli stessi saldi dell'altra app */
  rounding?: boolean
}

export interface ImportedGroup {
  source: 'Splid' | 'Splitwise'
  name: string
  people: string[]
  expenses: ImportedExpense[]
  payments: ImportedPayment[]
  /** righe lasciate fuori, con il motivo: si mostrano nell'anteprima */
  skipped: string[]
  /** avvisi che non bloccano (per esempio una valuta diversa dall'euro) */
  notes: string[]
}

const cents = (v: unknown) => Math.round(euroNumber(v) * 100)
const isMoney = (s: string) => /^-?\d{1,3}(\.\d{3})*,\d{2}$|^-?\d+,\d{2}$/.test(s)

/**
 * le parti, sistemate perché facciano l'importo al centesimo: le app arrotondano ogni parte (10 € fra 3 = 3,33 × 3 = 9,99)
 * e il centesimo che manca va alle parti più grandi. Se mancano più centesimi delle persone, la riga non torna.
 */
function fixShares(amount: number, shares: Record<string, number>): Record<string, number> | null {
  const out = Object.fromEntries(Object.entries(shares).filter(([, v]) => v > 0))
  const names = Object.keys(out).sort((a, b) => out[b] - out[a] || a.localeCompare(b))
  if (!names.length) return null
  let gap = amount - names.reduce((s, n) => s + out[n], 0)
  if (Math.abs(gap) > names.length) return null
  for (let i = 0; gap !== 0; i = (i + 1) % names.length) {
    const step = gap > 0 ? 1 : -1
    out[names[i]] += step
    gap -= step
  }
  return out
}

/**
 * una spesa pagata da più persone diventa una spesa per ciascuna di loro, con le parti divise in proporzione a quanto
 * ha pagato: l'ultima prende quello che resta, così i saldi di tutti tornano al centesimo
 */
function splitByPayer(title: string, date: string, paid: Record<string, number>, shares: Record<string, number>): ImportedExpense[] {
  const payers = Object.keys(paid)
  const total = payers.reduce((s, p) => s + paid[p], 0)
  const left = { ...shares }
  return payers.map((p, i) => {
    const part: Record<string, number> = {}
    if (i === payers.length - 1) Object.assign(part, left)
    else {
      for (const n of Object.keys(shares)) part[n] = Math.round((shares[n] * paid[p]) / total)
      const fixed = fixShares(paid[p], part) ?? part
      for (const n of Object.keys(fixed)) left[n] = (left[n] ?? 0) - fixed[n]
      Object.assign(part, fixed)
    }
    return { title, amount: paid[p], paidBy: p, shares: Object.fromEntries(Object.entries(part).filter(([, v]) => v > 0)), date }
  })
}

const payment = /^(pagamento|rimborso|payment|transfer|zahlung|paiement)\b/i

/** «21/09/23» o «21/09/2023» → 2023-09-21 */
function dayFrom(s: string) {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s.trim())
  if (!m) return null
  const y = m[3].length === 2 ? `20${m[3]}` : m[3]
  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

// ---------- Splid (PDF) ----------

/** un pezzo di testo del PDF: dove comincia, quanto è largo, su che riga */
export interface PdfPiece {
  x: number
  y: number
  w: number
  s: string
}

function rowsOf(pieces: PdfPiece[]) {
  const rows: { y: number; parts: PdfPiece[] }[] = []
  for (const p of pieces) {
    if (!p.s.trim()) continue
    const row = rows.find((r) => Math.abs(r.y - p.y) < 4)
    if (row) row.parts.push(p)
    else rows.push({ y: p.y, parts: [p] })
  }
  // nei PDF la y cresce verso l'alto
  return rows.sort((a, b) => b.y - a.y).map((r) => r.parts.sort((a, b) => a.x - b.x))
}

const mid = (p: PdfPiece) => p.x + p.w / 2

/** legge il «Riepilogo» di Splid, pagina per pagina (le intestazioni ci sono solo sulla prima) */
export function parseSplid(pages: PdfPiece[][]): ImportedGroup {
  const out: ImportedGroup = { source: 'Splid', name: '', people: [], expenses: [], payments: [], skipped: [], notes: [] }
  const all = pages.map(rowsOf)
  const first = all[0] ?? []
  const head = first.findIndex((r) => r.some((p) => /^(titolo|title)$/i.test(p.s.trim())) && r.some((p) => /^(importo|amount|betrag|montant)$/i.test(p.s.trim())))
  if (head < 0) throw new Error('Non sembra un riepilogo di Splid: non trovo le colonne «Titolo» e «Importo».')
  const header = first[head]
  // il titolo del documento è «Casa Pisa — 18 novembre 2026»: il nome del gruppo è la parte prima della data
  const titleRow = first.slice(0, head).find((r) => r.length && !/splid/i.test(r[0].s))
  out.name = (titleRow?.map((p) => p.s).join(' ') ?? '').split(/\s+[—–-]\s+/)[0].trim()

  const amountX = header[1].x
  const byCol = header[2]
  const dateCol = header[3]
  const createdCol = header[4]
  const people = header.slice(5)
  out.people = people.map((p) => p.s.trim())
  if (out.people.length < 2) throw new Error('Nel riepilogo non trovo le persone del gruppo.')
  const personAt = (x: number) => people.reduce((best, p) => (Math.abs(mid(p) - x) < Math.abs(mid(best) - x) ? p : best)).s.trim()

  const rows = [...first.slice(head + 1), ...all.slice(1).flat()]
  /** i saldi finali scritti da Splid, sotto l'ultima spesa: servono a controllare i nostri */
  let totals: Record<string, number> | null = null
  for (const r of rows) {
    const amountPiece = r.find((p) => isMoney(p.s.trim()) && p.x >= amountX - 60 && p.x < byCol.x)
    if (!amountPiece) {
      // la riga dei totali: solo cifre, sotto le persone. Dopo c'è «chi deve a chi», che non sono spese
      const sums = r.filter((p) => isMoney(p.s.trim()) && mid(p) > mid(createdCol) + createdCol.w)
      if (sums.length >= 2 && r.every((p) => isMoney(p.s.trim()) || p.s.trim() === '€')) {
        totals = {}
        for (const p of sums) totals[personAt(mid(p))] = cents(p.s)
        break
      }
      continue
    }
    const title = r.filter((p) => p.x < amountPiece.x - 10).map((p) => p.s.trim()).join(' ') || 'Spesa'
    const amount = cents(amountPiece.s)
    const near = (col: PdfPiece) => r.find((p) => Math.abs(mid(p) - mid(col)) < Math.max(40, col.w))?.s.trim() ?? ''
    const date = dayFrom(near(dateCol)) ?? dayFrom(near(createdCol))
    if (!date) {
      out.skipped.push(`«${title}»: manca la data`)
      continue
    }
    const paid: Record<string, number> = {}
    const shares: Record<string, number> = {}
    for (const p of r) {
      if (mid(p) <= mid(createdCol) + createdCol.w || !isMoney(p.s.trim())) continue
      const v = cents(p.s)
      const who = personAt(mid(p))
      if (v > 0) paid[who] = (paid[who] ?? 0) + v
      else if (v < 0) shares[who] = (shares[who] ?? 0) - v
    }
    const paidTotal = Object.values(paid).reduce((s, v) => s + v, 0)
    if (Math.abs(paidTotal - amount) > 1 || !paidTotal) {
      out.skipped.push(`«${title}» del ${date}: chi ha pagato non fa ${(amount / 100).toFixed(2).replace('.', ',')} €`)
      continue
    }
    const payers = Object.keys(paid)
    const owers = Object.keys(shares)
    if (payment.test(title) && payers.length === 1 && owers.length === 1 && payers[0] !== owers[0] && Math.abs(shares[owers[0]] - amount) <= 1) {
      out.payments.push({ from: payers[0], to: owers[0], amount, date })
      continue
    }
    const fixed = fixShares(amount, shares)
    if (!fixed) {
      out.skipped.push(`«${title}» del ${date}: le parti non fanno l’importo`)
      continue
    }
    if (payers.length === 1) out.expenses.push({ title, amount, paidBy: payers[0], shares: fixed, date })
    else out.expenses.push(...splitByPayer(title, date, paid, fixed))
  }
  if (totals) alignToTotals(out, totals)
  return out
}

/**
 * Splid tiene i decimali che nel PDF non si vedono (10 € fra 3 fa 3,333…): sommando le cifre arrotondate i saldi
 * finali vengono diversi di qualche centesimo. Con piccoli rimborsi di arrotondamento tornano uguali a quelli di Splid.
 * Se la differenza è grande non si tocca niente: vuol dire che qualcosa non è stato letto bene, e si dice.
 */
function alignToTotals(g: ImportedGroup, totals: Record<string, number>) {
  const ours = importedBalances(g)
  const diff = Object.fromEntries(g.people.map((p) => [p, (totals[p] ?? 0) - (ours[p] ?? 0)]))
  const off = Object.values(diff).reduce((s, v) => s + Math.abs(v), 0)
  if (!off) return
  if (Object.values(diff).some((v) => Math.abs(v) > 100) || Object.values(diff).reduce((s, v) => s + v, 0) !== 0) {
    g.notes.push(`I saldi letti non tornano con quelli di Splid (differenza di ${(off / 200).toFixed(2).replace('.', ',')} €): controlla l’anteprima.`)
    return
  }
  const date = [...g.expenses.map((e) => e.date), ...g.payments.map((p) => p.date)].sort().at(-1) ?? ''
  const up = g.people.filter((p) => diff[p] > 0)
  const down = g.people.filter((p) => diff[p] < 0)
  let added = 0
  // chi deve salire dà i centesimi a chi deve scendere: un rimborso da X a Y alza il saldo di X e abbassa quello di Y
  for (const from of up)
    for (const to of down) {
      const amount = Math.min(diff[from], -diff[to])
      if (amount <= 0) continue
      g.payments.push({ from, to, amount, date, rounding: true })
      diff[from] -= amount
      diff[to] += amount
      added += amount
    }
  g.notes.push(`Ho aggiunto ${added === 1 ? 'un centesimo' : `${added} centesimi`} di arrotondamento, così i saldi sono gli stessi di Splid.`)
}

// ---------- Splitwise (CSV) ----------

/** una riga CSV, con i campi tra virgolette che possono contenere virgole */
function csvRow(line: string, sep: string) {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

/** il CSV di Splitwise: le cifre sono con il punto (12.50) e ogni persona ha il saldo di quella riga */
export function parseSplitwise(text: string, fileName = ''): ImportedGroup {
  const out: ImportedGroup = { source: 'Splitwise', name: fileName.replace(/\.csv$/i, '').replace(/[_ -]*(\d{4}-\d{2}-\d{2})?[_ -]*export.*$/i, '').replace(/[_-]+/g, ' ').trim(), people: [], expenses: [], payments: [], skipped: [], notes: [] }
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  const sep = (lines[0]?.match(/;/g)?.length ?? 0) > (lines[0]?.match(/,/g)?.length ?? 0) ? ';' : ','
  const header = csvRow(lines[0] ?? '', sep)
  const col = (re: RegExp) => header.findIndex((h) => re.test(h))
  const iDate = col(/^(date|data)$/i)
  const iDesc = col(/^(description|descrizione)$/i)
  const iCat = col(/^(category|categoria)$/i)
  const iCost = col(/^(cost|costo|importo)$/i)
  const iCur = col(/^(currency|valuta)$/i)
  if (iDate < 0 || iDesc < 0 || iCost < 0) throw new Error('Non sembra un’esportazione di Splitwise: non trovo le colonne Date, Description e Cost.')
  const start = Math.max(iDate, iDesc, iCat, iCost, iCur) + 1
  out.people = header.slice(start).filter(Boolean)
  if (out.people.length < 2) throw new Error('Nel file non trovo le persone del gruppo.')
  const money = (s: string) => Math.round(Number(s.replace(',', '.')) * 100)
  const currencies = new Set<string>()

  for (const line of lines.slice(1)) {
    const f = csvRow(line, sep)
    const title = f[iDesc] || 'Spesa'
    const date = /^\d{4}-\d{2}-\d{2}/.test(f[iDate] ?? '') ? f[iDate].slice(0, 10) : dayFrom(f[iDate] ?? '')
    // la riga «Total balance» in fondo e le righe vuote non sono spese
    if (!date || /total balance|saldo totale/i.test(title)) continue
    const amount = money(f[iCost] ?? '')
    if (!(amount > 0)) continue
    if (iCur >= 0 && f[iCur]) currencies.add(f[iCur].toUpperCase())
    const net: Record<string, number> = {}
    out.people.forEach((p, i) => {
      const v = money(f[start + i] ?? '0')
      if (v) net[p] = v
    })
    const up = Object.keys(net).filter((p) => net[p] > 0)
    const down = Object.keys(net).filter((p) => net[p] < 0)
    if (/^payment$/i.test(f[iCat] ?? '') || (payment.test(title) && up.length === 1 && down.length === 1)) {
      if (up.length === 1 && down.length === 1) out.payments.push({ from: up[0], to: down[0], amount: Math.abs(net[down[0]]), date })
      else out.skipped.push(`«${title}» del ${date}: rimborso tra più persone`)
      continue
    }
    if (up.length !== 1) {
      out.skipped.push(`«${title}» del ${date}: ${up.length ? 'pagata da più persone' : 'non si capisce chi ha pagato'}`)
      continue
    }
    // chi ha pagato ha come saldo il costo meno la sua parte; per gli altri il saldo è la loro parte, con il segno meno
    const payer = up[0]
    const shares: Record<string, number> = { [payer]: amount - net[payer] }
    for (const p of down) shares[p] = -net[p]
    const fixed = fixShares(amount, shares)
    if (!fixed || shares[payer] < 0) {
      out.skipped.push(`«${title}» del ${date}: le parti non fanno il costo`)
      continue
    }
    out.expenses.push({ title, amount, paidBy: payer, shares: fixed, date })
  }
  const other = [...currencies].filter((c) => c !== 'EUR')
  if (other.length) out.notes.push(`Ci sono spese in ${other.join(', ')}: le cifre restano quelle, senza cambio in euro.`)
  return out
}

// ---------- saldi, per l'anteprima ----------

/** quanto deve avere (+) o dare (−) ciascuno alla fine: da confrontare con l'altra app prima di importare */
export function importedBalances(g: ImportedGroup) {
  const b: Record<string, number> = Object.fromEntries(g.people.map((p) => [p, 0]))
  for (const e of g.expenses) {
    b[e.paidBy] = (b[e.paidBy] ?? 0) + e.amount
    for (const [p, v] of Object.entries(e.shares)) b[p] = (b[p] ?? 0) - v
  }
  for (const p of g.payments) {
    b[p.from] = (b[p.from] ?? 0) + p.amount
    b[p.to] = (b[p.to] ?? 0) - p.amount
  }
  return b
}

// ---------- lettura del file ----------

/** il file scelto: un PDF di Splid o un CSV di Splitwise (pdf.js si scarica solo qui, come per gli scontrini) */
export async function readImportFile(file: File): Promise<ImportedGroup> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!isPdf) return parseSplitwise(await file.text(), file.name)
  const [pdfjs, { default: workerUrl }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const doc = await task.promise
    const pages: PdfPiece[][] = []
    for (let n = 1; n <= Math.min(doc.numPages, 200); n++) {
      const content = await (await doc.getPage(n)).getTextContent()
      pages.push(
        (content.items as { str?: string; transform?: number[]; width?: number }[]).map((it) => ({ x: it.transform?.[4] ?? 0, y: it.transform?.[5] ?? 0, w: it.width ?? 0, s: it.str ?? '' })),
      )
    }
    return parseSplid(pages)
  } catch (e) {
    if ((e as Error)?.name === 'PasswordException') throw new Error('Questo PDF è protetto da password.')
    throw e
  } finally {
    void task.destroy()
  }
}

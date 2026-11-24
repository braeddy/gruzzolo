// Scontrini da far leggere all'AI: una foto, un'immagine dalla galleria (anche uno screenshot) o un PDF.
// Un PDF digitale ha già il testo dentro: si legge quello, che è molto più affidabile di una foto, e va
// anche ai modelli che non guardano le immagini. Un PDF fatto di sole immagini (uno scontrino scansionato)
// si trasforma in immagine come una foto.

/** quello che va all'AI: un'immagine pronta (data URL) oppure il testo dello scontrino */
export type ReceiptSource = { image: string; text?: undefined } | { text: string; image?: undefined }

/** i file che il pulsante dello scontrino accetta */
export const receiptAccept = 'image/*,application/pdf,.pdf'

/** lato lungo dell'immagine: Qwen su Groq conta 2.048 token a foto qualunque sia la grandezza, quindi conviene
 *  mandarla abbastanza grande da leggere le righe piccole (1.280 rendeva illeggibili gli scontrini lunghi) */
const maxSide = 1800
/** oltre questo il testo di un PDF non serve (e Groq gratis ha 8.000 token al minuto) */
const maxText = 6000

export class ReceiptFileError extends Error {}

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)

export async function receiptFromFile(file: File): Promise<ReceiptSource> {
  if (isPdf(file)) return fromPdf(file)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ReceiptFileError('Non riesco ad aprire questo file: prova con una foto (JPG o PNG) o un PDF.')
  }
  try {
    return { image: toImage(bitmap, bitmap.width, bitmap.height) }
  } finally {
    bitmap.close()
  }
}

/** ridimensiona, porta in bianco e nero e alza il contrasto: gli scontrini termici sbiaditi tornano leggibili */
function toImage(source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  enhance(img.data)
  ctx.putImageData(img, 0, 0)
  // 0,8: in bianco e nero le scritte restano nitide e la foto pesa meno da mandare con la rete del telefono
  return canvas.toDataURL('image/jpeg', 0.8)
}

/**
 * grigi + contrasto: il grigio più chiaro (la carta) diventa bianco e il più scuro (l'inchiostro) nero.
 * Si ignorano l'1% più scuro e l'1% più chiaro, così un'ombra o un riflesso non rovinano il resto.
 * Esportata per le prove.
 */
export function enhance(px: Uint8ClampedArray) {
  const n = px.length / 4
  if (!n) return
  const hist = new Uint32Array(256)
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.round(px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114)
    px[i] = g
    hist[g]++
  }
  const cut = n * 0.01
  let lo = 0
  for (let s = 0; lo < 255 && s + hist[lo] <= cut; lo++) s += hist[lo]
  let hi = 255
  for (let s = 0; hi > 0 && s + hist[hi] <= cut; hi--) s += hist[hi]
  // immagine quasi tutta di un colore (o già perfetta): si lasciano i grigi come sono
  const stretch = hi - lo >= 40 && hi - lo < 250
  for (let i = 0; i < px.length; i += 4) {
    const g = stretch ? Math.min(255, Math.max(0, Math.round(((px[i] - lo) * 255) / (hi - lo)))) : px[i]
    px[i] = px[i + 1] = px[i + 2] = g
  }
}

/** il testo di un PDF, riga per riga come appare (pdf.js si scarica solo qui: è grande e serve di rado) */
async function fromPdf(file: File): Promise<ReceiptSource> {
  const [pdfjs, { default: workerUrl }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  let doc: Awaited<typeof task.promise>
  try {
    doc = await task.promise
  } catch (e) {
    throw new ReceiptFileError((e as Error)?.name === 'PasswordException' ? 'Questo PDF è protetto da password: aprilo e salvalo senza, oppure fai uno screenshot.' : 'Non riesco ad aprire questo PDF.')
  }
  try {
    const pages = Math.min(doc.numPages, 3)
    const lines: string[] = []
    for (let p = 1; p <= pages; p++) {
      const page = await doc.getPage(p)
      const content = await page.getTextContent()
      lines.push(...textLines(content.items as PdfTextItem[]))
    }
    const text = lines.join('\n').trim()
    // c'è del testo vero con delle cifre: basta quello
    if (text.length >= 20 && /\d/.test(text)) return { text: text.slice(0, maxText) }

    // PDF fatto di immagini: si disegna la prima pagina e si legge come una foto
    const page = await doc.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: Math.min(4, maxSide / Math.max(base.width, base.height)) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await page.render({ canvas, viewport }).promise
    return { image: toImage(canvas, canvas.width, canvas.height) }
  } finally {
    void task.destroy()
  }
}

export interface PdfTextItem {
  str?: string
  transform?: number[]
  hasEOL?: boolean
}

/**
 * rimette insieme le righe: pdf.js dà i pezzi di testo con la loro posizione, e su uno scontrino
 * il nome di una voce e il suo prezzo sono pezzi diversi sulla stessa riga. Esportata per le prove.
 */
export function textLines(items: PdfTextItem[]): string[] {
  const rows: { y: number; parts: { x: number; s: string }[] }[] = []
  for (const it of items) {
    const s = (it.str ?? '').trim()
    if (!s) continue
    const x = it.transform?.[4] ?? 0
    const y = it.transform?.[5] ?? 0
    const row = rows.find((r) => Math.abs(r.y - y) < 3)
    if (row) row.parts.push({ x, s })
    else rows.push({ y, parts: [{ x, s }] })
  }
  // nei PDF la y cresce verso l'alto: la prima riga è quella con la y più grande
  return rows.sort((a, b) => b.y - a.y).map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join('  '))
}

/** «12,50», «€ 1.234,50», 12.5: una cifra in euro come la scrivono gli scontrini e come a volte la restituisce l'AI */
export function euroNumber(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  if (typeof v !== 'string') return NaN
  let s = v.replace(/[€\s ]|eur(o)?/gi, '')
  const negative = /^[-−–]|[-−–]$/.test(s)
  s = s.replace(/[-−–+]/g, '')
  const comma = s.lastIndexOf(',')
  const dot = s.lastIndexOf('.')
  if (comma > dot) s = s.replace(/\./g, '').replace(',', '.')
  else if (dot > comma && comma >= 0) s = s.replace(/,/g, '')
  else if (dot >= 0 && /\.\d{3}$/.test(s) && s.indexOf('.') === dot) s = s.replace('.', '') // «1.250» = milleduecentocinquanta
  const n = Number(s)
  return s && Number.isFinite(n) ? (negative ? -n : n) : NaN
}

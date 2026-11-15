// Foto profilo e foto del gruppo: diventano un quadratino JPEG piccolo, scritto come testo (data URL) dentro la
// scheda della persona o del gruppo. Così viaggia cifrata con il resto del gruppo, senza un posto a parte sul server.
// Il server accetta schede fino a 16.000 caratteri (MAX_RECORD in worker/index.ts) e la cifratura le allunga di un
// terzo: per questo la foto non supera photoMaxChars (una prova lo controlla).

export const photoMaxChars = 10_500

export class PhotoError extends Error {}

/** prova prima più grande e più nitida, poi scende finché la foto ci sta */
const steps: [number, number][] = [
  [192, 0.82],
  [192, 0.7],
  [160, 0.7],
  [160, 0.6],
  [128, 0.6],
  [112, 0.5],
]

/** apre una foto scelta dal telefono o dal computer (la usano anche gli allegati) */
export async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new PhotoError('Non riesco ad aprire questa foto: prova con un’altra.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** ritaglia il quadrato centrale e lo rimpicciolisce finché sta in photoMaxChars */
export async function photoFromFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new PhotoError('Scegli una foto (non un altro tipo di file).')
  const img = await loadImage(file)
  const side = Math.min(img.naturalWidth, img.naturalHeight)
  if (!side) throw new PhotoError('Non riesco ad aprire questa foto: prova con un’altra.')
  const sx = (img.naturalWidth - side) / 2
  const sy = (img.naturalHeight - side) / 2
  for (const [size, quality] of steps) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) break
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.startsWith('data:image/jpeg') && url.length <= photoMaxChars) return url
  }
  throw new PhotoError('Questa foto è troppo complicata da rimpicciolire: prova con un’altra.')
}

/** una foto arrivata da un altro telefono si mostra solo se è davvero una piccola immagine */
export function safePhoto(v: unknown): string | undefined {
  return typeof v === 'string' && v.length <= photoMaxChars && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined
}

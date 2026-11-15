// Allegati delle spese dei gruppi: la foto dello scontrino o la bolletta che giustificano una spesa.
// Il file si cifra qui con il codice del gruppo e va sul server (Workers KV, /api/group/<id>/file/<file>), che ne
// conosce solo il peso; nella spesa resta solo come si chiama (GroupExpense.files). Chi apre l'allegato lo scarica
// la prima volta, poi lo tiene in db.groupFiles (non sincronizzata: si riscarica se manca).
// Le foto si rimpiccioliscono come una pagina leggibile (1.600 px), i PDF restano com'erano fino a 2 MB.

import { db, newId, type GroupFile } from './db'
import { decryptBytes, encryptBytes } from './crypto'
import { groupKeys } from './groups'
import { loadImage } from './photo'

/** quanti allegati per spesa */
export const maxFiles = 5
/** il PDF più grande (byte): cifrato pesa 28 byte in più e deve stare in MAX_FILE del worker (una prova lo controlla) */
export const maxPdf = 2_000_000
const maxSide = 1600

export const attachmentAccept = 'image/*,application/pdf,.pdf'

export class AttachmentError extends Error {}

/** il messaggio giusto per ogni risposta del server */
export function attachmentProblem(status: number, error?: string) {
  if (status === 0) return 'Per allegare o aprire un file serve internet: riprova appena torna la connessione.'
  if (status === 404) return 'Questo allegato non c’è più: forse è stato tolto dalla spesa.'
  if (error === 'group_full') return 'Lo spazio per gli allegati di questo gruppo è pieno (100 MB): togline qualcuno dalle spese vecchie.'
  if (status === 507) return 'Lo spazio gratuito per gli allegati è finito: per ora non se ne possono aggiungere altri.'
  if (status === 413) return 'Il file è troppo grande (al massimo 2 MB).'
  return 'Il server non risponde: riprova tra poco.'
}

/** foto → JPEG a colori, al massimo 1.600 px di lato (lo scontrino si legge ancora bene); PDF così com'è */
export async function prepareAttachment(file: File): Promise<{ blob: Blob; meta: GroupFile }> {
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (pdf) {
    if (file.size > maxPdf) throw new AttachmentError('Il PDF è troppo grande (al massimo 2 MB): prova a fare una foto della pagina che serve.')
    const name = file.name.replace(/\.pdf$/i, '').trim().slice(0, 60) || 'Documento'
    return { blob: file, meta: { id: newId(), name, type: 'application/pdf', size: file.size } }
  }
  if (!file.type.startsWith('image/')) throw new AttachmentError('Si possono allegare solo foto e PDF.')
  let img: HTMLImageElement
  try {
    img = await loadImage(file)
  } catch {
    throw new AttachmentError('Non riesco ad aprire questa foto: prova con un’altra.')
  }
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new AttachmentError('Non riesco ad aprire questa foto: prova con un’altra.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  for (const quality of [0.78, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', quality))
    if (blob && blob.size <= maxPdf) return { blob, meta: { id: newId(), name: 'Foto', type: 'image/jpeg', size: blob.size } }
  }
  throw new AttachmentError('Questa foto è troppo pesante: prova con un’altra.')
}

async function call(groupId: string, fileId: string, method: 'GET' | 'PUT' | 'DELETE', body?: Uint8Array) {
  const g = await db.groups.get(groupId)
  if (!g) throw new AttachmentError('Gruppo non trovato.')
  const keys = await groupKeys(g.code)
  let res: Response
  try {
    res = await fetch(`/api/group/${keys.id}/file/${fileId}`, { method, headers: { Authorization: `Bearer ${keys.auth}` }, body: body as BodyInit | undefined })
  } catch {
    throw new AttachmentError(attachmentProblem(0))
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    throw new AttachmentError(attachmentProblem(res.status, data.error))
  }
  return { res, key: keys.key }
}

/** prepara il file, lo cifra e lo manda: torna quello che va scritto nella spesa */
export async function uploadAttachment(groupId: string, file: File): Promise<GroupFile> {
  const { blob, meta } = await prepareAttachment(file)
  const g = await db.groups.get(groupId)
  if (!g) throw new AttachmentError('Gruppo non trovato.')
  const sealed = await encryptBytes((await groupKeys(g.code)).key, await blob.arrayBuffer())
  await call(groupId, meta.id, 'PUT', sealed)
  await db.groupFiles.put({ groupId, id: meta.id, blob })
  return meta
}

/** il contenuto di un allegato: da questo dispositivo se c'è già, altrimenti dal server */
export async function attachmentBlob(groupId: string, meta: GroupFile): Promise<Blob> {
  const cached = await db.groupFiles.get([groupId, meta.id])
  if (cached) return cached.blob
  const { res, key } = await call(groupId, meta.id, 'GET')
  const blob = new Blob([await decryptBytes(key, await res.arrayBuffer())], { type: meta.type })
  await db.groupFiles.put({ groupId, id: meta.id, blob })
  return blob
}

/** toglie un allegato dal server e da qui; se non c'è internet resta sul server, ma nessuno lo vede più */
export async function deleteAttachment(groupId: string, id: string) {
  await db.groupFiles.delete([groupId, id])
  await call(groupId, id, 'DELETE').catch(() => {})
}

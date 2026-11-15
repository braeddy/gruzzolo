import { useEffect, useRef, useState } from 'react'
import { FileText, LoaderCircle, Share2, X } from 'lucide-react'
import { icons } from './icons'
import type { GroupFile } from '../lib/db'
import { attachmentAccept, attachmentBlob, maxFiles, uploadAttachment } from '../lib/attachments'

/** il contenuto di un allegato come indirizzo da mostrare (si libera da solo quando non serve più) */
function useFileUrl(groupId: string, file: GroupFile, enabled = true) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!enabled) return
    let alive = true
    let made = ''
    attachmentBlob(groupId, file)
      .then((blob) => {
        made = URL.createObjectURL(blob)
        if (alive) setUrl(made)
        else URL.revokeObjectURL(made)
      })
      .catch((e: Error) => alive && setError(e.message))
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, file.id, enabled])
  return { url, error }
}

/** un quadratino: l'anteprima della foto o il foglio del PDF con il nome */
function Tile({ groupId, file, onOpen }: { groupId: string; file: GroupFile; onOpen: () => void }) {
  const image = file.type === 'image/jpeg'
  const { url, error } = useFileUrl(groupId, file, image)
  return (
    <button type="button" onClick={onOpen} aria-label={`Apri ${image ? 'la foto' : file.name}`} className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-fill text-muted">
      {image && url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : image && !error ? (
        <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
      ) : (
        <span className="flex flex-col items-center gap-1 px-1.5">
          <FileText className="size-6" aria-hidden="true" />
          <span className="line-clamp-2 text-center text-sm leading-tight break-all">{image ? 'Foto' : file.name}</span>
        </span>
      )}
    </button>
  )
}

/** l'allegato a tutto schermo: la foto si guarda qui, il PDF si apre o si salva con il telefono */
function Viewer({ groupId, file, onClose }: { groupId: string; file: GroupFile; onClose: () => void }) {
  const { url, error } = useFileUrl(groupId, file)
  const close = useRef<HTMLButtonElement>(null)
  const image = file.type === 'image/jpeg'
  const filename = image ? 'scontrino.jpg' : `${file.name}.pdf`

  useEffect(() => {
    close.current?.focus()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  async function share() {
    const blob = await attachmentBlob(groupId, file)
    const f = new File([blob], filename, { type: file.type })
    if (navigator.canShare?.({ files: [f] })) {
      await navigator.share({ files: [f] }).catch(() => {})
      return
    }
    // sul computer: si apre in una scheda nuova, da lì si stampa o si salva
    if (url) window.open(url, '_blank', 'noopener')
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={image ? 'Foto allegata' : file.name} className="fixed inset-0 z-50 flex flex-col bg-black pt-safe pb-safe text-white">
      <div className="flex items-center justify-between gap-2 p-2">
        <button ref={close} type="button" onClick={onClose} aria-label="Chiudi" className="grid size-11 place-items-center rounded-full hover:bg-white/10">
          <X className="size-6" />
        </button>
        <button type="button" onClick={share} disabled={!url} className="flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-semibold hover:bg-white/10 disabled:opacity-50">
          <Share2 className="size-5" aria-hidden="true" />
          {image ? 'Condividi o salva' : 'Apri o salva'}
        </button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center p-3">
        {error ? (
          <p className="max-w-sm text-center text-base">{error}</p>
        ) : !url ? (
          <LoaderCircle className="size-8 animate-spin" aria-label="Sto aprendo l’allegato" />
        ) : image ? (
          <img src={url} alt="Foto allegata alla spesa" className="max-h-full max-w-full object-contain" />
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <FileText className="size-16" aria-hidden="true" />
            <p className="text-lg font-semibold break-all">{file.name}</p>
            <p className="text-base text-white/75">Tocca «Apri o salva» per leggerlo.</p>
          </div>
        )}
      </div>
    </div>
  )
}

/** gli allegati di una spesa, da guardare */
export function FileList({ groupId, files }: { groupId: string; files: GroupFile[] }) {
  const [open, setOpen] = useState<GroupFile | null>(null)
  if (!files.length) return null
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {files.map((f) => (
          <Tile key={f.id} groupId={groupId} file={f} onOpen={() => setOpen(f)} />
        ))}
      </div>
      {open && <Viewer groupId={groupId} file={open} onClose={() => setOpen(null)} />}
    </>
  )
}

/**
 * gli allegati nel modulo della spesa: si aggiungono subito (il file parte appena scelto, cifrato) e si tolgono con la ×.
 * `onUpload` riceve ogni allegato appena caricato, così il modulo sa cosa cancellare se poi non salvi.
 */
export function FileEditor({ groupId, files, onChange, onUpload, busyExternal = false }: { groupId: string; files: GroupFile[]; onChange: (files: GroupFile[]) => void; onUpload: (file: GroupFile) => void; busyExternal?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<GroupFile | null>(null)
  const latest = useRef(files)
  latest.current = files
  const Icon = icons.allegato

  async function add(list: File[]) {
    setError('')
    setBusy(true)
    try {
      for (const file of list.slice(0, maxFiles - latest.current.length)) {
        const meta = await uploadAttachment(groupId, file)
        onUpload(meta)
        onChange([...latest.current, meta])
        latest.current = [...latest.current, meta]
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div>
      {files.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {files.map((f) => (
            <span key={f.id} className="relative">
              <Tile groupId={groupId} file={f} onOpen={() => setOpen(f)} />
              <button
                type="button"
                onClick={() => onChange(files.filter((x) => x.id !== f.id))}
                aria-label={`Togli ${f.type === 'image/jpeg' ? 'la foto' : f.name}`}
                className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-ink text-canvas ring-2 ring-canvas"
              >
                <X className="size-4" strokeWidth={2.5} />
              </button>
            </span>
          ))}
        </div>
      )}
      {files.length < maxFiles && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy || busyExternal}
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-card px-4 text-left text-base font-medium active:bg-fill disabled:opacity-60"
        >
          {busy || busyExternal ? <LoaderCircle className="size-5 shrink-0 animate-spin text-muted" aria-hidden="true" /> : <Icon className="size-5 shrink-0 text-muted" aria-hidden="true" />}
          {busy || busyExternal ? 'Allego…' : files.length ? 'Allega un altro file' : 'Allega scontrino o bolletta'}
        </button>
      )}
      <input ref={input} type="file" accept={attachmentAccept} multiple hidden onChange={(e) => add([...(e.target.files ?? [])])} aria-label="Scegli il file da allegare" />
      {error && <p className="mt-2 px-1 text-sm text-bad-ink">{error}</p>}
      {open && <Viewer groupId={groupId} file={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

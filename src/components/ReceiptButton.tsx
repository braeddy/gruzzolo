import { useEffect, useRef } from 'react'
import { LoaderCircle } from 'lucide-react'
import { icons } from './icons'
import { receiptAccept } from '../lib/receipt'

/**
 * Il pulsante dello scontrino: un tocco e il telefono propone «Scatta foto», «Libreria foto» e «Scegli file»,
 * così si può usare anche uno scontrino digitale (PDF o screenshot) senza fotografarlo.
 * Sul computer si può anche incollare un'immagine o un PDF copiato (Ctrl+V) mentre il modulo è aperto.
 */
export function ReceiptButton({ busy, onFile, className = '' }: { busy: boolean; onFile: (file: File) => void; className?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const latest = useRef(onFile)
  latest.current = onFile
  const Icon = icons.scontrino

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/') || f.type === 'application/pdf')
      if (!file || busy) return
      e.preventDefault()
      latest.current(file)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [busy])

  return (
    <>
      <button type="button" onClick={() => ref.current?.click()} disabled={busy} aria-label={busy ? 'Sto leggendo lo scontrino' : 'Scontrino: foto o file'} className={className}>
        {busy ? <LoaderCircle className="size-5 animate-spin text-muted" aria-hidden="true" /> : <Icon className="size-5" aria-hidden="true" />}
      </button>
      <input
        ref={ref}
        type="file"
        accept={receiptAccept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
    </>
  )
}

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ScanFace } from 'lucide-react'
import { unlock } from '../lib/lock'
import { Button, ErrorMessage } from './ui'
import { AppIcon } from './Logo'

// Dopo un minuto fuori dall'app, al rientro chiede di nuovo Face ID
const relockAfterMs = 60_000

export function LockGate({ credential, children }: { credential: string | null; children: ReactNode }) {
  const [locked, setLocked] = useState(!!credential)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    if (!credential) {
      setLocked(false)
      return
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else if (hiddenAt.current && Date.now() - hiddenAt.current > relockAfterMs) setLocked(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [credential])

  async function tryUnlock() {
    if (!credential) return
    setBusy(true)
    setError('')
    try {
      if (await unlock(credential)) setLocked(false)
    } catch {
      setError('Sblocco non riuscito. Riprova.')
    } finally {
      setBusy(false)
    }
  }

  if (!credential || !locked) return <>{children}</>
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-8 pt-safe pb-safe text-center">
      <AppIcon className="size-20" />
      <div>
        <h1 className="text-2xl font-bold">AuraGruzzolo è bloccato</h1>
        <p className="mt-1 text-muted">Usa Face ID per vedere i tuoi soldi.</p>
      </div>
      <Button onClick={tryUnlock} busy={busy} className="w-full max-w-xs">
        <ScanFace className="size-5" aria-hidden="true" />
        Sblocca
      </Button>
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </div>
  )
}

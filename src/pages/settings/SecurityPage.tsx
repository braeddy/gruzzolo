import { useEffect, useState } from 'react'
import { ScanFace } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, ErrorMessage, Notice } from '../../components/ui'
import { setSetting } from '../../lib/db'
import { createLock, lockSupported, unlock } from '../../lib/lock'
import { useData } from '../../lib/useData'

export function SecurityPage() {
  const data = useData()
  const [supported, setSupported] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    lockSupported().then(setSupported)
  }, [])

  if (!data || supported === null) return <Splash />
  const on = !!data.settings.lockCredential

  async function enable() {
    setBusy(true)
    setError('')
    try {
      const id = await createLock(data!.settings.profile.name)
      await setSetting('lockCredential', id)
    } catch {
      setError('Non sono riuscito ad attivare il blocco. Riprova.')
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    setBusy(true)
    setError('')
    try {
      // per togliere il blocco serve di nuovo Face ID
      if (await unlock(data!.settings.lockCredential!)) await setSetting('lockCredential', null)
    } catch {
      setError('Serve Face ID per disattivare il blocco.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title="Blocco con Face ID" back="/impostazioni">
      <div className="flex flex-col items-center py-6 text-center">
        <ScanFace className="size-16" strokeWidth={1.4} aria-hidden="true" />
        <p className="mt-3 text-xl font-bold">{on ? 'Blocco attivo' : 'Proteggi i tuoi numeri'}</p>
        <p className="mt-1 max-w-xs text-muted">
          {on ? 'All’apertura, e dopo un minuto fuori dall’app, AuraGruzzolo chiede Face ID.' : 'Chi prende il tuo telefono sbloccato non vedrà i tuoi soldi.'}
        </p>
      </div>
      {!supported ? (
        <Notice tone="warn">Questo dispositivo o browser non supporta Face ID per le app web. Installa AuraGruzzolo sulla schermata Home dell’iPhone e riprova.</Notice>
      ) : on ? (
        <Button variant="danger" onClick={disable} busy={busy} className="w-full">
          Disattiva blocco
        </Button>
      ) : (
        <>
          <Button onClick={enable} busy={busy} className="w-full">
            Attiva Face ID
          </Button>
          <p className="mt-3 text-sm text-muted">iPhone ti chiederà di salvare una «passkey» per AuraGruzzolo: è il modo in cui le app web usano Face ID.</p>
        </>
      )}
      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </Screen>
  )
}

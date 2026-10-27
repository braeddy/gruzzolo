import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, ErrorMessage, Notice, SectionTitle } from '../../components/ui'
import { exportBackup, importBackup, wipeAll } from '../../lib/backup'
import { fullDate } from '../../lib/dates'
import { useData } from '../../lib/useData'

export function BackupPage() {
  const data = useData()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  if (!data) return <Splash />

  async function doExport() {
    setBusy(true)
    setError('')
    try {
      await exportBackup()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function doImport(file: File) {
    if (!confirm('Il backup sostituirà tutti i dati di questo telefono. Continuare?')) return
    setError('')
    try {
      await importBackup(file)
      setMessage('Backup caricato!')
    } catch (e) {
      setError((e as Error).message || 'File non valido.')
    }
  }

  return (
    <Screen title="Backup ed esportazione" back="/impostazioni">
      <Notice>
        Senza sincronizzazione i dati sono solo su questo dispositivo: se lo perdi, o cancelli l’app, spariscono. Attiva la sincronizzazione o fai un backup ogni
        tanto e salvalo in <strong>File → iCloud Drive</strong>.
      </Notice>
      <p className="mt-3 text-sm text-muted">
        Ultimo backup: {data.settings.lastBackup ? fullDate(data.settings.lastBackup.slice(0, 10)) : 'mai'}
      </p>
      <div className="mt-4 space-y-2">
        <Button onClick={doExport} busy={busy} className="w-full">
          <Download className="size-5" aria-hidden="true" />
          Crea backup
        </Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()} className="w-full">
          <Upload className="size-5" aria-hidden="true" />
          Carica un backup
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) doImport(f)
          }}
        />
      </div>
      {message && <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm text-good-ink">{message}</p>}
      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
      <p className="mt-3 text-[13px] text-muted">Per sicurezza la chiave dell’AI e il blocco Face ID non finiscono nel backup.</p>

      <SectionTitle>Zona pericolosa</SectionTitle>
      <Button
        variant="danger"
        onClick={async () => {
          if (confirm('Cancellare TUTTI i dati di Gruzzolo da questo telefono? Non si può annullare.') && confirm('Sicuro sicuro? Hai fatto un backup?')) await wipeAll()
        }}
        className="w-full"
      >
        Cancella tutto e ricomincia
      </Button>
    </Screen>
  )
}

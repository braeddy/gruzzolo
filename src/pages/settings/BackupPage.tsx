import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, Lock, Upload } from 'lucide-react'
import { Screen } from '../../components/Screen'
import { Splash } from '../../components/Splash'
import { Button, ErrorMessage, Notice, SectionTitle, TextField } from '../../components/ui'
import { backupNeedsPassword, exportBackup, exportCsv, importBackup, wipeAll } from '../../lib/backup'
import { fullDate } from '../../lib/dates'
import { useData } from '../../lib/useData'

export function BackupPage() {
  const data = useData()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [pending, setPending] = useState<File | null>(null)
  const [openPassword, setOpenPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  if (!data) return <Splash />

  async function doExport() {
    setError('')
    setMessage('')
    if (password !== repeat) return setError('Le due password non sono uguali.')
    if (password && password.length < 6) return setError('Usa una password di almeno 6 caratteri.')
    if (!password && !confirm('Senza password chi trova il file può leggere i tuoi conti. Creare il backup lo stesso?')) return
    setBusy(true)
    try {
      await exportBackup(password)
      if (password) setMessage('Backup protetto creato. Ricordati la password: senza non si può aprire.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function chooseFile(file: File) {
    setError('')
    setMessage('')
    if (!confirm('Il backup sostituirà tutti i dati di questo dispositivo. Continuare?')) return
    if (await backupNeedsPassword(file)) {
      setPending(file)
      return
    }
    await doImport(file, '')
  }

  async function doImport(file: File, pw: string) {
    setBusy(true)
    setError('')
    try {
      await importBackup(file, pw)
      setPending(null)
      setOpenPassword('')
      setMessage('Backup caricato!')
    } catch (e) {
      setError((e as Error).message || 'File non valido.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title="Backup" back="/impostazioni">
      <Notice>
        Senza sincronizzazione i dati sono solo su questo dispositivo: se lo perdi, o cancelli l’app, spariscono. Fai un backup ogni tanto e salvalo in{' '}
        <strong>File → iCloud Drive</strong>.
      </Notice>
      <p className="mt-3 text-base text-muted">Ultimo backup: {data.settings.lastBackup ? fullDate(data.settings.lastBackup.slice(0, 10)) : 'mai'}</p>

      <SectionTitle>Crea un backup</SectionTitle>
      <div className="space-y-3 rounded-2xl border border-line bg-card p-4 shadow-card">
        <TextField
          label="Password del backup (consigliata)"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Protegge il file: senza password nessuno può aprirlo. Se la dimentichi, il backup non si recupera."
        />
        {password && <TextField label="Ripeti la password" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />}
        <Button onClick={doExport} busy={busy && !pending} className="w-full">
          {password ? <Lock className="size-5" aria-hidden="true" /> : <Download className="size-5" aria-hidden="true" />}
          {password ? 'Crea backup protetto' : 'Crea backup'}
        </Button>
      </div>

      <SectionTitle>Porta i movimenti in un foglio di calcolo</SectionTitle>
      <div className="space-y-3 rounded-2xl border border-line bg-card p-4 shadow-card">
        <p className="text-base text-muted">
          Un file CSV con tutti i movimenti: lo apri con Excel, Numbers o Fogli Google, per esempio per darlo al commercialista. Non è un backup: per
          rimettere i dati nell’app serve il file qui sopra.
        </p>
        <Button variant="secondary" onClick={() => exportCsv()} className="w-full">
          <FileSpreadsheet className="size-5" aria-hidden="true" />
          Esporta i movimenti (CSV)
        </Button>
      </div>

      <SectionTitle>Ripristina un backup</SectionTitle>
      {pending ? (
        <div className="space-y-3 rounded-2xl border border-line bg-card p-4 shadow-card">
          <p className="text-base">
            <strong>{pending.name}</strong> è protetto da password.
          </p>
          <TextField label="Password del backup" type="password" autoComplete="current-password" value={openPassword} onChange={(e) => setOpenPassword(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setPending(null)}>
              Annulla
            </Button>
            <Button onClick={() => doImport(pending, openPassword)} busy={busy} disabled={!openPassword}>
              Apri backup
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => fileRef.current?.click()} className="w-full">
          <Upload className="size-5" aria-hidden="true" />
          Carica un backup
        </Button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) chooseFile(f)
        }}
      />

      {message && <p className="mt-3 rounded-xl bg-good-soft p-3 text-base text-good-ink">{message}</p>}
      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
      <p className="mt-3 text-sm text-muted">Per sicurezza la chiave dell’AI e il blocco Face ID non finiscono nel backup.</p>

      <SectionTitle>Zona pericolosa</SectionTitle>
      <Button
        variant="danger"
        onClick={async () => {
          if (confirm('Cancellare TUTTI i dati di Gruzzolo da questo dispositivo? Non si può annullare.') && confirm('Sicuro sicuro? Hai fatto un backup?')) await wipeAll()
        }}
        className="w-full"
      >
        Cancella tutto e ricomincia
      </Button>
    </Screen>
  )
}

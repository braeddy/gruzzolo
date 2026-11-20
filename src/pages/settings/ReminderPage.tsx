import { useState } from 'react'
import { Screen } from '../../components/Screen'
import { Button, ErrorMessage, Notice, SelectField } from '../../components/ui'
import { disableReminder, enableReminder, pushSupport, reminderHour, testReminder } from '../../lib/push'

const hours = Array.from({ length: 24 }, (_, h) => h)

/** il promemoria la sera: una notifica al giorno, all'ora scelta, per segnare le spese di oggi */
export function ReminderPage() {
  const support = pushSupport()
  const [hour, setHour] = useState(reminderHour())
  const [choice, setChoice] = useState(hour ?? 21)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  async function turnOn(h: number) {
    setError('')
    setDone('')
    setBusy(true)
    try {
      await enableReminder(h)
      setHour(h)
      setDone(`Fatto: ogni giorno alle ${h}:00 ti arriva il promemoria.`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  /** la prova arriva subito: se non compare, il problema è nelle impostazioni del telefono */
  async function test() {
    setError('')
    setDone('')
    setBusy(true)
    try {
      await testReminder()
      setDone('Mandata: deve comparire tra pochi secondi. Se non arriva, guarda «Non arriva?» qui sotto.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    setBusy(true)
    setError('')
    try {
      await disableReminder()
      setHour(null)
      setDone('Promemoria spento.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title="Promemoria la sera" back="/impostazioni">
      <div className="space-y-4">
        <p className="text-base">Ogni giorno, all’ora che scegli, una notifica ti ricorda di segnare le spese della giornata. Toccandola si apre «Aggiungi».</p>

        {support === 'installa' ? (
          <Notice>
            Sull’iPhone le notifiche arrivano solo all’app aggiunta alla schermata Home: in Safari tocca <strong>Condividi</strong> e poi{' '}
            <strong>Aggiungi alla schermata Home</strong>, apri Gruzzolo da lì e torna in questa pagina.
          </Notice>
        ) : support === 'no' ? (
          <Notice>Questo browser non permette le notifiche. Prova dall’app installata sul telefono.</Notice>
        ) : (
          <div className="space-y-3 rounded-2xl bg-card p-4">
            <SelectField label="A che ora" value={choice} onChange={(e) => setChoice(Number(e.target.value))}>
              {hours.map((h) => (
                <option key={h} value={h}>
                  {h}:00
                </option>
              ))}
            </SelectField>
            {hour === null ? (
              <Button onClick={() => turnOn(choice)} busy={busy} className="w-full">
                Attiva il promemoria
              </Button>
            ) : (
              <>
                {choice !== hour && (
                  <Button onClick={() => turnOn(choice)} busy={busy} className="w-full">
                    Sposta alle {choice}:00
                  </Button>
                )}
                <Button variant="secondary" onClick={test} busy={busy} className="w-full">
                  Mandami una notifica di prova
                </Button>
                <Button variant="secondary" onClick={turnOff} busy={busy} className="w-full">
                  Spegni
                </Button>
              </>
            )}
            {done && <p className="text-base text-good-ink">{done}</p>}
            {error && <ErrorMessage>{error}</ErrorMessage>}
          </div>
        )}

        {support === 'ok' && hour !== null && (
          <section className="rounded-2xl bg-card p-4 text-base">
            <h2 className="text-lg font-bold">Non arriva?</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                In <strong>Impostazioni → Notifiche → Gruzzolo</strong> le notifiche devono essere consentite, con «Blocco schermo» e «Banner» accesi.
              </li>
              <li>
                Se Gruzzolo è nel <strong>Riepilogo programmato</strong>, la notifica arriva solo all’ora del riepilogo: toglila da lì.
              </li>
              <li>
                Una <strong>Full immersion</strong> (Non disturbare, Sonno…) accesa a quell’ora la nasconde.
              </li>
              <li>Se hai tolto e rimesso Gruzzolo sulla schermata Home, apri l’app una volta: il promemoria si sistema da solo.</li>
            </ul>
          </section>
        )}

        <p className="text-sm text-muted">
          Il server di Gruzzolo conosce solo l’indirizzo per le notifiche di questo telefono e l’ora scelta, non i tuoi conti. Vale solo per questo dispositivo.
        </p>
      </div>
    </Screen>
  )
}

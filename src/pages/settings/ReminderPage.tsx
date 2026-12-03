import { useState } from 'react'
import { Screen } from '../../components/Screen'
import { Button, ErrorMessage, Notice, SelectField, Toggle } from '../../components/ui'
import { shortDate, today } from '../../lib/dates'
import { beforeOptions, fixedName, fixedNotices, fixedReminderPrefs, remindable, saveFixedReminderPrefs, type FixedReminderPrefs } from '../../lib/fixedReminders'
import { eur } from '../../lib/money'
import { disableReminder, enableReminder, pushSupport, reminderHour, testReminder } from '../../lib/push'
import { useData } from '../../lib/useData'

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
    <Screen title="Promemoria" back="/impostazioni">
      <div className="space-y-4">
        <p className="text-base">Ogni giorno, all’ora che scegli, una notifica ti ricorda di segnare le spese della giornata. Toccandola si apre «Aggiungi».</p>

        {support === 'installa' ? (
          <Notice>
            Sull’iPhone le notifiche arrivano solo all’app aggiunta alla schermata Home: in Safari tocca <strong>Condividi</strong> e poi{' '}
            <strong>Aggiungi alla schermata Home</strong>, apri AuraGruzzolo da lì e torna in questa pagina.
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

        {support === 'ok' && hour !== null && <FixedReminders hour={hour} />}

        {support === 'ok' && hour !== null && (
          <section className="rounded-2xl bg-card p-4 text-base">
            <h2 className="text-lg font-bold">Non arriva?</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                In <strong>Impostazioni → Notifiche → AuraGruzzolo</strong> le notifiche devono essere consentite, con «Blocco schermo» e «Banner» accesi.
              </li>
              <li>
                Se AuraGruzzolo è nel <strong>Riepilogo programmato</strong>, la notifica arriva solo all’ora del riepilogo: toglila da lì.
              </li>
              <li>
                Una <strong>Full immersion</strong> (Non disturbare, Sonno…) accesa a quell’ora la nasconde.
              </li>
              <li>Se hai tolto e rimesso AuraGruzzolo sulla schermata Home, apri l’app una volta: il promemoria si sistema da solo.</li>
            </ul>
          </section>
        )}

        <p className="text-sm text-muted">
          Il server di AuraGruzzolo conosce solo l’indirizzo per le notifiche di questo telefono e l’ora scelta, non i tuoi conti né le tue spese fisse: l’avviso lo scrive
          il telefono quando arriva il promemoria. Vale solo per questo dispositivo.
        </p>
      </div>
    </Screen>
  )
}

/**
 * gli avvisi delle spese fisse, nello stile di Profilo → Categorie: arrivano con il promemoria la sera, quanti giorni
 * prima si sceglie qui, e ogni spesa fissa si può togliere dagli avvisi
 */
function FixedReminders({ hour }: { hour: number }) {
  const data = useData()
  const [prefs, setPrefs] = useState<FixedReminderPrefs>(fixedReminderPrefs)
  if (!data) return null
  const list = remindable(data.recurring).sort((a, b) => a.nextDate.localeCompare(b.nextDate))

  function change(next: FixedReminderPrefs) {
    setPrefs(next)
    saveFixedReminderPrefs(next)
  }

  const next = fixedNotices(data.recurring, data.categories, prefs, today())[0]

  return (
    <section>
      <h2 className="mb-2 px-1 text-lg font-bold">Spese fisse</h2>
      <div className="divide-y divide-line rounded-2xl bg-card">
        <div className="px-4 py-2">
          <Toggle checked={prefs.on} onChange={(on) => change({ ...prefs, on })} label="Avvisami delle spese fisse" hint={`Con il promemoria delle ${hour}:00`} />
        </div>
        {prefs.on && (
          <div className="p-4">
            <SelectField label="Quando" value={prefs.before} onChange={(e) => change({ ...prefs, before: Number(e.target.value) })}>
              {beforeOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </SelectField>
          </div>
        )}
        {prefs.on &&
          list.map((r) => {
            const name = fixedName(r, data.categories)
            const cat = data.categories.find((c) => c.id === r.categoryId)
            return (
              <div key={r.id} className="flex min-h-14 items-center gap-3 py-2 pr-4 pl-4">
                <span className="shrink-0 text-[1.375rem] leading-none" aria-hidden="true">
                  {cat?.emoji ?? '🔁'}
                </span>
                <div className="min-w-0 flex-1">
                  <Toggle
                    checked={!prefs.skip.includes(r.id)}
                    onChange={(on) => change({ ...prefs, skip: on ? prefs.skip.filter((id) => id !== r.id) : [...prefs.skip, r.id] })}
                    label={name}
                    hint={`${eur(r.amount)} · prossima il ${shortDate(r.nextDate)}`}
                  />
                </div>
              </div>
            )
          })}
      </div>
      {prefs.on && (
        <p className="mt-2 px-1 text-sm text-muted">
          {list.length === 0
            ? 'Non hai ancora spese fisse: le aggiungi da Spese fisse, nel riquadro del mese.'
            : next
              ? `Prossimo avviso il ${shortDate(next.day)} alle ${hour}:00: ${next.title}.`
              : 'Nei prossimi due mesi non c’è niente da avvisare.'}
        </p>
      )}
    </section>
  )
}

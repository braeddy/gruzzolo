import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { ensureCategories, migrateHome, migrateMonthlyBudget, runRecurring } from './lib/ops'
import { loadData, typical } from './lib/finance'
import { startAutoSync } from './lib/sync'
import { startGroupSync } from './lib/groups'
import { applyTextSize } from './lib/textSize'
import { applyTheme, watchTheme } from './lib/theme'
import { applyGlass } from './lib/glass'
import { saveStatsKeyFromLink, startUsageCount } from './lib/analytics'
import { refreshReminder } from './lib/push'
import { startFixedReminders } from './lib/fixedReminders'

// testo, tema e vetro scelti nel Profilo → Aspetto (prima di disegnare, così non "saltano")
applyTextSize()
applyTheme()
applyGlass()
watchTheme()

// Chiede al telefono di non cancellare mai i dati dell'app per fare spazio
navigator.storage?.persist?.().catch(() => {})

// Un'app installata su iPhone resta "sospesa" e non cerca da sola la versione nuova: si cerca ogni volta che si rientra e,
// appena è pronta, si ricarica la pagina. Altrimenti resterebbe in vista quella vecchia almeno fino all'apertura successiva.
function watchUpdates() {
  const sw = navigator.serviceWorker
  if (!sw) return
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sw.getRegistration().then((r) => r?.update()).catch(() => {})
  })
  // senza un service worker già attivo è la prima installazione, non un aggiornamento
  if (!sw.controller) return
  let reloading = false
  sw.addEventListener('controllerchange', () => {
    if (reloading) return
    reloading = true
    window.location.reload()
  })
}
watchUpdates()

// il link della dashboard del proprietario: la chiave si salva prima che l'app decida quale pagina aprire
saveStatsKeyFromLink()

// quante persone usano l'app: una volta al giorno un conteggio anonimo sul server di Gruzzolo (analytics.ts)
startUsageCount()

// promemoria la sera: il telefono riconferma al server il suo indirizzo per le notifiche (push.ts)
void refreshReminder()
// avvisi delle spese fisse: l'app prepara i testi che il telefono mostra con il promemoria (fixedReminders.ts)
startFixedReminders()

async function start() {
  await ensureCategories()
  await runRecurring()
  await migrateMonthlyBudget(typical(await loadData()).expense)
  await migrateHome()
  // al ritorno nell'app (anche giorni dopo) registra stipendio, affitto... arrivati a scadenza
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') runRecurring().catch(() => {})
  })
  // dati uguali su telefono e PC
  startAutoSync()
  startGroupSync()
}

start()
  .catch((e) => console.error(e))
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })

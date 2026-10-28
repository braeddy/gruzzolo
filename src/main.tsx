import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { ensureCategories, migrateMonthlyBudget, runRecurring } from './lib/ops'
import { loadData, typical } from './lib/finance'
import { startAutoSync } from './lib/sync'
import { startPriceUpdates } from './lib/markets'
import { startGroupSync } from './lib/groups'
import { applyTextSize } from './lib/textSize'
import { applyTheme, watchTheme } from './lib/theme'

// testo e tema scelti in Impostazioni (prima di disegnare, così non "saltano")
applyTextSize()
applyTheme()
watchTheme()

// Chiede al telefono di non cancellare mai i dati dell'app per fare spazio
navigator.storage?.persist?.().catch(() => {})

async function start() {
  await ensureCategories()
  await runRecurring()
  await migrateMonthlyBudget(typical(await loadData()).expense)
  // al ritorno nell'app (anche giorni dopo) registra stipendio, affitto, PAC... arrivati a scadenza
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') runRecurring().catch(() => {})
  })
  // dati uguali su telefono e PC; prezzi degli investimenti aggiornati
  startAutoSync()
  startPriceUpdates()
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

// Quante persone usano AuraGruzzolo: Cloudflare Web Analytics (gratis). Ogni apertura dell'app manda a Cloudflare solo
// la pagina aperta, il Paese, il tipo di dispositivo e il browser: niente cookie, niente dati salvati sul telefono,
// niente nomi né cifre. I numeri si guardano nel pannello di Cloudflare: Web Analytics → gruzzolo.tappa.workers.dev.

/**
 * il «token» del sito in Cloudflare → Web Analytics → Manage site (non è un segreto: sta nella pagina).
 * Vuoto = statistiche spente. Cambiando account Cloudflare va rifatto (vedi README).
 */
export const webAnalyticsToken = 'e8bad3699fc64f429448be0660b0c8cf'

/**
 * Si conta solo l'apertura dell'app (spa: false), non ogni pagina. E mai quando l'indirizzo ha qualcosa dopo il «#»
 * (i codici segreti degli inviti e della sincronizzazione) o dopo il «?» (la scorciatoia di Siri apre
 * /movimenti/nuovo?importo=12,50&nota=pizza): niente di tutto questo deve uscire dal telefono.
 */
export function startAnalytics(token = webAnalyticsToken) {
  if (!token || !import.meta.env.PROD || location.hash || location.search) return
  const s = document.createElement('script')
  s.type = 'module'
  s.defer = true
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  s.dataset.cfBeacon = JSON.stringify({ token, spa: false })
  document.head.appendChild(s)
}

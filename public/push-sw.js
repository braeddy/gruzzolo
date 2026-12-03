// Promemoria la sera: il server manda ogni giorno lo stesso messaggio (cifrato per questo telefono), qui si mostra.
// Si carica dentro il service worker dell'app (vite.config.ts, workbox.importScripts).
//
// Con il promemoria arriva anche l'avviso delle spese fisse, se quel giorno ce n'è uno: i testi li ha preparati l'app
// (src/lib/fixedReminders.ts) in un piccolo database sul telefono, così il server non sa niente delle spese fisse.

/** gli avvisi delle spese fisse preparati dall'app: [{ day, due, title, body }] */
function fixedNotices() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('gruzzolo-promemoria', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('kv')
      req.onerror = () => resolve([])
      req.onsuccess = () => {
        try {
          const get = req.result.transaction('kv', 'readonly').objectStore('kv').get('fisse')
          get.onsuccess = () => resolve(Array.isArray(get.result) ? get.result : [])
          get.onerror = () => resolve([])
        } catch {
          resolve([])
        }
      }
    } catch {
      resolve([])
    }
  })
}

/** oggi sul telefono, AAAA-MM-GG */
function localDay() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

self.addEventListener('push', (event) => {
  let data = { title: 'AuraGruzzolo', body: 'Hai segnato le spese di oggi? Tocca qui per aggiungerle.', url: '/nuovo' }
  try {
    if (event.data) data = { ...data, ...event.data.json() }
  } catch {
    // messaggio non leggibile: si mostra quello di sempre
  }
  const show = (title, body, tag, url) => self.registration.showNotification(title, { body, icon: '/pwa-192x192.png', badge: '/pwa-64x64.png', tag, data: { url } })
  event.waitUntil(
    (async () => {
      await show(data.title, data.body, 'promemoria', data.url)
      // la notifica di prova non porta con sé gli avvisi delle spese fisse
      if (data.kind === 'prova') return
      const today = localDay()
      const fixed = (await fixedNotices()).find((n) => n && n.day === today)
      if (fixed) await show(fixed.title, fixed.body, 'fisse', '/impostazioni/ricorrenti')
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate(url)
          return c.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})

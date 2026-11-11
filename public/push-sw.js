// Promemoria la sera: il server manda ogni giorno lo stesso messaggio (cifrato per questo telefono), qui si mostra.
// Si carica dentro il service worker dell'app (vite.config.ts, workbox.importScripts).
self.addEventListener('push', (event) => {
  let data = { title: 'Gruzzolo', body: 'Hai segnato le spese di oggi? Tocca qui per aggiungerle.', url: '/nuovo' }
  try {
    if (event.data) data = { ...data, ...event.data.json() }
  } catch {
    // messaggio non leggibile: si mostra quello di sempre
  }
  event.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: '/pwa-192x192.png', badge: '/pwa-64x64.png', tag: 'promemoria', data: { url: data.url } }))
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

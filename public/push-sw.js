// Loaded into the app's service worker: shows notifications and opens what they point to.
/* global self, clients */
self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    // not ours: still show something, browsers require it
  }
  event.waitUntil(
    self.registration.showNotification(d.title || 'Company OS', {
      body: d.body || '',
      tag: d.tag || undefined,
      renotify: !!d.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { link: d.link || '/notifications' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // only ever open pages of this app
  let url = new URL(event.notification.data?.link || '/notifications', self.location.origin)
  if (url.origin !== self.location.origin) url = new URL('/notifications', self.location.origin)
  event.waitUntil(
    (async () => {
      const open = await clients.matchAll({ type: 'window', includeUncontrolled: true })
      const win = open.find((c) => c.visibilityState === 'visible') || open[0]
      if (!win) return clients.openWindow(url.href)
      win.postMessage({ type: 'open', link: url.pathname + url.search + url.hash })
      return win.focus()
    })(),
  )
})

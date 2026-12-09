// Minimal service worker: shows reminders on Android (which forbids
// `new Notification()`), receives push reminders while the app is closed, and
// focuses the app when a reminder is clicked.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) =>
    tabs.length ? tabs[0].focus() : self.clients.openWindow('/')))
})

// Push from the send-reminders edge function: { tag, title, body }.
self.addEventListener('push', (e) => {
  let r = {}
  try { r = e.data ? e.data.json() : {} } catch { r = { body: e.data?.text() } }
  e.waitUntil(self.registration.showNotification(r.title || 'What-TO-DO', { body: r.body || '', tag: r.tag }))
})

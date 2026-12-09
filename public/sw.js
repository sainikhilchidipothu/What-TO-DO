// Minimal service worker: lets reminders show on Android (which forbids
// `new Notification()`) and focuses the app when a reminder is clicked.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) =>
    tabs.length ? tabs[0].focus() : self.clients.openWindow('/')))
})

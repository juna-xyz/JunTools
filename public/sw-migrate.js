// v3.0 pages have no update banner, so a waiting release would never reach them. Take over from any
// worker that did not leave this marker; later releases wait for the user again (src/core/app-update.ts).
const MARKER = 'juntools-update-banner'
self.addEventListener('install', (event) => {
  if (self.registration.active) {
    event.waitUntil(caches.has(MARKER).then((known) => known || self.skipWaiting()))
  }
})
self.addEventListener('activate', (event) => event.waitUntil(caches.open(MARKER)))

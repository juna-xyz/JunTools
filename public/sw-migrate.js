// Keeps tabs of an earlier release working after a new worker has taken over (docs/ARSITEKTUR.md).
//
// Workbox deletes the old release's files on activation, but an open tab still imports them by their
// hashed names. Safari reports that as "Importing a module script failed." for every tool. Pages up to
// v3.0 have no update banner and never reload themselves, so the rescue has to come from here.

const MARKER = 'juntools-update-banner'
const PREVIOUS_RELEASE = 'juntools-previous-release'
const SCRIPT = /^\/assets\/.+\.js$/
const TOOL_PAGE = /^\/assets\/[A-Z]\w*Page-[\w-]{8}\.js$/

// Runs in the page instead of a tool that no longer exists: loads that tool from the current release.
// The module never finishes, so the page shows its loading state until the reload happens. Within the
// pause (shared with src/core/app-update.ts) it throws instead, on purpose: a second stale load means the
// reload did not help, and ErrorBoundary shows its reload button for this message instead of looping.
const RELOAD_PAGE = `
const key = 'juntools.staleReload'
if (Date.now() - Number(sessionStorage.getItem(key)) < 300000) {
  throw new Error('Importing a module script failed.')
}
sessionStorage.setItem(key, String(Date.now()))
location.reload()
await new Promise(() => {})
`

/** Copies the workers and libraries of the running release, so work in open tabs can be finished. */
async function keepPreviousRelease() {
  await caches.delete(PREVIOUS_RELEASE)
  const kept = await caches.open(PREVIOUS_RELEASE)
  for (const name of await caches.keys()) {
    if (!name.includes('-precache-')) continue
    const precache = await caches.open(name)
    for (const request of await precache.keys()) {
      const { pathname } = new URL(request.url)
      if (!SCRIPT.test(pathname) || TOOL_PAGE.test(pathname)) continue
      const response = await precache.match(request)
      if (response) await kept.put(request, response)
    }
  }
}

/** Answers for scripts that are not part of this release (last route in vite.config.ts). */
self.serveOldScript = async (request) => {
  const isToolPage = TOOL_PAGE.test(new URL(request.url).pathname)
  if (!isToolPage) {
    const kept = await caches.open(PREVIOUS_RELEASE).then((cache) => cache.match(request))
    if (kept) return kept
  }
  // Not stored: a cached 404 would outlive the release that brings the same file back
  const response = await fetch(request, { cache: 'no-store' }).catch((error) => {
    if (isToolPage) return null
    throw error
  })
  if (response?.ok || !isToolPage) return response
  return new Response(RELOAD_PAGE, { headers: { 'Content-Type': 'text/javascript' } })
}

self.addEventListener('install', (event) => {
  if (!self.registration.active) return
  event.waitUntil(
    keepPreviousRelease()
      // Storage may be full. The update matters more than the copy.
      .catch(() => {})
      // Pages without the marker have no update banner, so a waiting release would never reach them.
      // Every later release waits for the user (src/core/app-update.ts).
      .then(() => caches.has(MARKER))
      .then((hasBanner) => hasBanner || self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => event.waitUntil(caches.open(MARKER)))

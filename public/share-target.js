// Imported by the generated service worker (vite.config.ts → workbox.importScripts).
// Receives files from the Share menu of Android. The request ends here: it never reaches the network.

// Both names are repeated in src/core/shared-files.ts, which empties the cache again
const SHARED_FILES = 'juntools-shared-files'
const NAME_HEADER = 'X-File-Name'

async function keepSharedFiles(request) {
  // Files of an earlier share that no page picked up
  await caches.delete(SHARED_FILES)
  const files = (await request.formData()).getAll('files').filter((entry) => entry instanceof File && entry.size > 0)
  if (files.length === 0) throw new Error('nothing was shared')
  const cache = await caches.open(SHARED_FILES)
  for (const [index, file] of files.entries()) {
    const headers = { 'Content-Type': file.type, [NAME_HEADER]: encodeURIComponent(file.name) }
    await cache.put(`/shared-files/${index}`, new Response(file, { headers }))
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/share-target') return
  event.respondWith(
    keepSharedFiles(request)
      .then(() => 'files')
      // Storage may be full. Half of the files would be worse than none.
      .catch(() => caches.delete(SHARED_FILES).then(() => 'failed'))
      .then((result) => Response.redirect(`/?shared=${result}`, 303)),
  )
})

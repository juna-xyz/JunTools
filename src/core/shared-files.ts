/**
 * Files from the Share menu of Android. `public/share-target.js` puts them in this cache, because a
 * service worker cannot hand them to a page that is still loading. They are deleted as soon as they are read.
 */
const SHARED_FILES = 'juntools-shared-files'
const NAME_HEADER = 'X-File-Name'

export async function takeSharedFiles(): Promise<File[]> {
  const cache = await caches.open(SHARED_FILES)
  const files: File[] = []
  for (const request of await cache.keys()) {
    const response = await cache.match(request)
    if (!response) continue
    const blob = await response.blob()
    const name = decodeURIComponent(response.headers.get(NAME_HEADER) ?? '')
    files.push(new File([blob], name || 'file', { type: blob.type }))
  }
  await discardSharedFiles()
  return files
}

/** Also called when the home page opens normally, for files that no page came to pick up. */
export async function discardSharedFiles(): Promise<void> {
  await caches.delete(SHARED_FILES)
}

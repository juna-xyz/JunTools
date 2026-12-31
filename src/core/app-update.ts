import { useSyncExternalStore } from 'react'

/**
 * Service worker registration with a user-controlled update.
 *
 * A new release is downloaded in the background and then waits. It never replaces the files of a
 * running page on its own: tool pages are lazy chunks with hashed names, so swapping versions
 * underneath an open tab would break the next tool the user opens and lose unsaved results.
 */

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
const ACTIVATION_TIMEOUT_MS = 4000
// Precaching every lazy chunk can take this long on a slow phone connection
const UPDATE_DOWNLOAD_TIMEOUT_MS = 45_000

/** After one automatic reload, a second failure is not an outdated tab. Shared with public/sw-migrate.js. */
const AUTO_RELOAD_KEY = 'juntools.staleReload'
const AUTO_RELOAD_PAUSE_MS = 5 * 60 * 1000

let registration: ServiceWorkerRegistration | null = null
let updateReady = false
let reloadRequested = false
let autoReloading = false
let openTools = 0
const listeners = new Set<() => void>()

function markUpdateReady(): void {
  if (updateReady) return
  updateReady = true
  listeners.forEach((notify) => notify())
}

function watchInstallingWorker(worker: ServiceWorker | null): void {
  worker?.addEventListener('statechange', () => {
    // Without a controller this is the very first install, not an update
    if (worker.state === 'installed' && navigator.serviceWorker.controller) markUpdateReady()
  })
}

async function register(): Promise<void> {
  let current: ServiceWorkerRegistration
  try {
    current = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
  } catch {
    // Private mode or blocked storage: everything still works, only without offline support
    return
  }
  registration = current
  if (current.waiting && navigator.serviceWorker.controller) markUpdateReady()
  watchInstallingWorker(current.installing)
  current.addEventListener('updatefound', () => watchInstallingWorker(current.installing))

  // Installed apps and phone tabs can stay open for days, so look again when they come back
  let lastCheck = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (Date.now() - lastCheck < UPDATE_CHECK_INTERVAL_MS) return
    lastCheck = Date.now()
    current.update().catch(() => {
      // Offline: the next check will find it
    })
  })
}

/** Call once at startup. Does nothing in development, where no service worker is built. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  let hasController = navigator.serviceWorker.controller !== null
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadRequested) {
      window.location.reload()
      return
    }
    // The update was accepted in another tab. Keep this tab's work and offer the reload here too.
    if (hasController) markUpdateReady()
    hasController = true
  })

  if (document.readyState === 'complete') void register()
  else window.addEventListener('load', () => void register(), { once: true })
}

/** Switches to the downloaded release and reloads this tab. */
export function applyUpdate(): void {
  const waiting = registration?.waiting
  if (!waiting) {
    window.location.reload()
    return
  }
  reloadRequested = true
  waiting.postMessage({ type: 'SKIP_WAITING' })
  window.setTimeout(() => window.location.reload(), ACTIVATION_TIMEOUT_MS)
}

async function downloadUpdate(current: ServiceWorkerRegistration): Promise<void> {
  await current.update()
  const worker = current.installing
  // The install may already be over by the time update() settles; no statechange would follow
  if (!worker || worker.state !== 'installing') return
  await new Promise<void>((resolve) => {
    const onChange = () => {
      if (worker.state === 'installing') return
      worker.removeEventListener('statechange', onChange)
      resolve()
    }
    worker.addEventListener('statechange', onChange)
  })
}

/**
 * For a page whose files are gone. A plain reload can bring back the same outdated page, so this looks
 * for a newer release first and switches to it.
 */
export async function reloadToLatest(): Promise<void> {
  let timer: number | undefined
  try {
    if ('serviceWorker' in navigator) {
      registration ??= (await navigator.serviceWorker.getRegistration()) ?? null
    }
    if (registration && !registration.waiting) {
      const timeout = new Promise<void>((resolve) => {
        timer = window.setTimeout(resolve, UPDATE_DOWNLOAD_TIMEOUT_MS)
      })
      await Promise.race([downloadUpdate(registration), timeout])
    }
  } catch {
    // Offline: reloading is all that is left to try
  } finally {
    window.clearTimeout(timer)
  }
  applyUpdate()
}

/** Call while a tool is on screen: it may hold files and results that a reload would throw away. */
export function holdAutoReload(): () => void {
  openTools += 1
  return () => {
    openTools -= 1
  }
}

/** Handles `vite:preloadError`: a script or stylesheet of this page could not be fetched. */
export function recoverMissingFiles(): void {
  if (openTools > 0) {
    // The tool reports the failure itself; a newer release then shows up in the update banner
    registration?.update().catch(() => {})
    return
  }
  if (!navigator.onLine) return
  try {
    if (Date.now() - Number(sessionStorage.getItem(AUTO_RELOAD_KEY)) < AUTO_RELOAD_PAUSE_MS) return
    sessionStorage.setItem(AUTO_RELOAD_KEY, String(Date.now()))
  } catch {
    // Without storage a reload loop could not be stopped
    return
  }
  autoReloading = true
  window.location.reload()
}

export function isAutoReloading(): boolean {
  return autoReloading
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(subscribe, () => updateReady, () => false)
}

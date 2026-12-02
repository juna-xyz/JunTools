import { FFmpeg } from '@ffmpeg/ffmpeg'
import coreJsUrl from '@ffmpeg/core?url'
import coreWasmUrl from '@ffmpeg/core/wasm?url'

let cachedInstance: FFmpeg | null = null
let inFlightInstance: FFmpeg | null = null
let pendingLoad: Promise<FFmpeg> | null = null
let loadGeneration = 0

/**
 * Loads the single-threaded `@ffmpeg/core` WebAssembly runtime without requiring
 * `SharedArrayBuffer` or `COOP`/`COEP` headers — 100% compatible with GitHub Pages.
 * Core JS & WASM assets are self-hosted via Vite `?url` and cached natively by the browser.
 */
export async function getFfmpegInstance(): Promise<FFmpeg> {
  if (cachedInstance && cachedInstance.loaded) {
    return cachedInstance
  }

  if (pendingLoad) {
    return pendingLoad
  }

  const generation = loadGeneration
  const loadPromise = (async () => {
    const ffmpeg = new FFmpeg()
    inFlightInstance = ffmpeg
    const coreURL = new URL(coreJsUrl, window.location.href).href
    const wasmURL = new URL(coreWasmUrl, window.location.href).href

    await ffmpeg.load({ coreURL, wasmURL })

    if (generation !== loadGeneration) {
      try {
        ffmpeg.terminate()
      } catch {
        // Ignore already-terminated worker
      }
      throw new Error('Pemuatan FFmpeg dibatalkan.')
    }

    inFlightInstance = null
    cachedInstance = ffmpeg
    return ffmpeg
  })()

  pendingLoad = loadPromise

  try {
    return await loadPromise
  } catch (err) {
    if (generation === loadGeneration) {
      cachedInstance = null
      inFlightInstance = null
    }
    throw err
  } finally {
    if (pendingLoad === loadPromise) {
      pendingLoad = null
    }
  }
}

export function isFfmpegLoaded(): boolean {
  return Boolean(cachedInstance && cachedInstance.loaded)
}

/**
 * Immediately terminates any active or in-flight FFmpeg worker (e.g. when user clicks Cancel
 * or navigates away mid-compression) and clears the cached instance cleanly.
 */
export function terminateFfmpegInstance(): void {
  loadGeneration += 1
  pendingLoad = null
  if (inFlightInstance) {
    try {
      inFlightInstance.terminate()
    } catch {
      // Ignore already-terminated worker
    }
    inFlightInstance = null
  }
  if (cachedInstance) {
    try {
      cachedInstance.terminate()
    } catch {
      // Ignore already-terminated worker
    }
    cachedInstance = null
  }
}

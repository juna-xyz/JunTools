import { FFmpeg } from '@ffmpeg/ffmpeg'
import coreJsUrl from '@ffmpeg/core?url'
import coreWasmUrl from '@ffmpeg/core/wasm?url'

let cachedInstance: FFmpeg | null = null
let pendingLoad: Promise<FFmpeg> | null = null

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

  pendingLoad = (async () => {
    const ffmpeg = new FFmpeg()
    const coreURL = new URL(coreJsUrl, window.location.href).href
    const wasmURL = new URL(coreWasmUrl, window.location.href).href

    await ffmpeg.load({ coreURL, wasmURL })
    cachedInstance = ffmpeg
    return ffmpeg
  })()

  try {
    return await pendingLoad
  } catch (err) {
    cachedInstance = null
    throw err
  } finally {
    pendingLoad = null
  }
}

export function isFfmpegLoaded(): boolean {
  return Boolean(cachedInstance && cachedInstance.loaded)
}

/**
 * Immediately terminates an active FFmpeg worker (e.g. when user clicks Cancel)
 * and clears the cached instance so the next run initializes cleanly.
 */
export function terminateFfmpegInstance(): void {
  pendingLoad = null
  if (cachedInstance) {
    try {
      cachedInstance.terminate()
    } catch {
      // Ignore already-terminated worker
    }
    cachedInstance = null
  }
}

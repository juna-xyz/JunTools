import { FFmpeg } from '@ffmpeg/ffmpeg'
import stCoreJsUrl from '@ffmpeg/core?url'
import stCoreWasmUrl from '@ffmpeg/core/wasm?url'
import mtCoreJsUrl from '@ffmpeg/core-mt?url'
import mtCoreWasmUrl from '@ffmpeg/core-mt/wasm?url'
import mtCoreWorkerUrl from '@ffmpeg/core-mt/worker?url'

export type FfmpegThreadingMode = 'multi-thread' | 'single-thread'

export interface FfmpegRuntimeInfo {
  mode: FfmpegThreadingMode
  crossOriginIsolated: boolean
  hasSharedArrayBuffer: boolean
  fallbackReason: string | null
}

let cachedInstance: FFmpeg | null = null
let inFlightInstance: FFmpeg | null = null
let pendingLoad: Promise<FFmpeg> | null = null
let loadGeneration = 0

function detectCapabilities(): {
  crossOriginIsolated: boolean
  hasSharedArrayBuffer: boolean
  canMultiThread: boolean
} {
  const crossOriginIsolated =
    typeof self !== 'undefined' && self.crossOriginIsolated === true
  const hasSharedArrayBuffer =
    typeof SharedArrayBuffer !== 'undefined' && typeof Atomics !== 'undefined'
  return {
    crossOriginIsolated,
    hasSharedArrayBuffer,
    canMultiThread: crossOriginIsolated && hasSharedArrayBuffer,
  }
}

let currentRuntimeInfo: FfmpegRuntimeInfo = (() => {
  const caps = detectCapabilities()
  return {
    mode: caps.canMultiThread ? 'multi-thread' : 'single-thread',
    crossOriginIsolated: caps.crossOriginIsolated,
    hasSharedArrayBuffer: caps.hasSharedArrayBuffer,
    fallbackReason: caps.canMultiThread
      ? null
      : 'Browser tidak berada dalam mode crossOriginIsolated / SharedArrayBuffer; memakai single-thread fallback.',
  }
})()

export function canUseMultiThreadedFfmpeg(): boolean {
  return detectCapabilities().canMultiThread
}

export function getFfmpegRuntimeInfo(): FfmpegRuntimeInfo {
  return currentRuntimeInfo
}

export function isFfmpegLoaded(): boolean {
  return Boolean(cachedInstance && cachedInstance.loaded)
}

/**
 * Adds explicit thread caps to an FFmpeg command for `@ffmpeg/core-mt`.
 *
 * The multi-thread core pre-spawns a fixed pool of 32 pthread workers and cannot grow it while
 * `exec()` blocks its worker. FFmpeg 5.1's "auto" counts (decoder: cores + 1, every filter graph:
 * cores + 1, x264: 1.5 × cores) exhaust that pool from about 8 logical cores, so the encode hangs
 * at 0% on most phones and PCs. x264's lookahead thread pool also traps with
 * "function signature mismatch" in this wasm build (veryfast and slower presets), so it is kept
 * at one thread. Worst case with these caps is about 19 threads, leaving headroom in the pool.
 * Single-thread mode returns the arguments unchanged.
 */
export function withThreadBudget(args: readonly string[]): string[] {
  if (currentRuntimeInfo.mode !== 'multi-thread') return [...args]
  const cores = Math.max(1, Math.floor(globalThis.navigator?.hardwareConcurrency || 4))
  const decode = String(Math.min(4, cores))
  const encode = String(Math.min(6, cores))
  const usesX264 = args.includes('libx264')
  const budgeted = ['-filter_threads', String(Math.min(4, cores))]
  args.forEach((arg, index) => {
    if (arg === '-i') budgeted.push('-threads', decode)
    // The output path is always last: encoder options must precede it
    if (index === args.length - 1) {
      budgeted.push('-threads', encode)
      if (usesX264) budgeted.push('-x264-params', 'lookahead-threads=1')
    }
    budgeted.push(arg)
  })
  return budgeted
}

function safeTerminate(instance: FFmpeg | null): void {
  if (!instance) return
  try {
    instance.terminate()
  } catch {
    // Ignore already-terminated worker
  }
}

function resolveAssetUrl(assetPath: string): string {
  if (typeof window !== 'undefined') {
    return new URL(assetPath, window.location.href).href
  }
  return assetPath
}

async function loadCore(multiThread: boolean): Promise<FFmpeg> {
  const ffmpeg = new FFmpeg()
  inFlightInstance = ffmpeg

  try {
    if (multiThread) {
      await ffmpeg.load({
        coreURL: resolveAssetUrl(mtCoreJsUrl),
        wasmURL: resolveAssetUrl(mtCoreWasmUrl),
        workerURL: resolveAssetUrl(mtCoreWorkerUrl),
      })
    } else {
      await ffmpeg.load({
        coreURL: resolveAssetUrl(stCoreJsUrl),
        wasmURL: resolveAssetUrl(stCoreWasmUrl),
      })
    }
    return ffmpeg
  } catch (err) {
    safeTerminate(ffmpeg)
    if (inFlightInstance === ffmpeg) {
      inFlightInstance = null
    }
    throw err
  }
}

/**
 * Loads `@ffmpeg/core-mt` (multi-threaded WebAssembly) whenever `self.crossOriginIsolated`
 * and `SharedArrayBuffer` are available (enabled by Vercel COOP/COEP headers).
 * Automatically falls back to single-threaded `@ffmpeg/core` if isolation is unavailable
 * or if pthread initialization fails on the current browser/device.
 */
export async function getFfmpegInstance(): Promise<FFmpeg> {
  if (cachedInstance && cachedInstance.loaded) {
    return cachedInstance
  }

  if (pendingLoad) {
    return pendingLoad
  }

  const generation = loadGeneration
  const caps = detectCapabilities()

  const loadPromise = (async () => {
    let ffmpeg: FFmpeg
    let activeMode: FfmpegThreadingMode = 'single-thread'
    let fallbackReason: string | null = null

    if (caps.canMultiThread) {
      try {
        ffmpeg = await loadCore(true)
        activeMode = 'multi-thread'
      } catch (mtErr) {
        if (generation !== loadGeneration) {
          throw new Error('Pemuatan FFmpeg dibatalkan.')
        }
        const detail = mtErr instanceof Error && mtErr.message ? ` (${mtErr.message})` : ''
        fallbackReason = `Multi-thread worker gagal dimuat${detail}; beralih ke single-thread fallback.`
        ffmpeg = await loadCore(false)
        activeMode = 'single-thread'
      }
    } else {
      fallbackReason = !caps.crossOriginIsolated
        ? 'Header COOP/COEP tidak aktif (crossOriginIsolated = false); memakai mode single-thread.'
        : 'SharedArrayBuffer / Atomics tidak tersedia di browser ini; memakai mode single-thread.'
      ffmpeg = await loadCore(false)
      activeMode = 'single-thread'
    }

    if (generation !== loadGeneration) {
      safeTerminate(ffmpeg)
      throw new Error('Pemuatan FFmpeg dibatalkan.')
    }

    inFlightInstance = null
    cachedInstance = ffmpeg
    currentRuntimeInfo = {
      mode: activeMode,
      crossOriginIsolated: caps.crossOriginIsolated,
      hasSharedArrayBuffer: caps.hasSharedArrayBuffer,
      fallbackReason,
    }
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

/**
 * Immediately terminates any active or in-flight FFmpeg worker (e.g. when user clicks Cancel
 * or navigates away mid-process) and clears the cached instance cleanly.
 */
export function terminateFfmpegInstance(): void {
  loadGeneration += 1
  pendingLoad = null
  safeTerminate(inFlightInstance)
  inFlightInstance = null
  safeTerminate(cachedInstance)
  cachedInstance = null
}

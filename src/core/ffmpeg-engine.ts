import { FFFSType, FFmpeg } from '@ffmpeg/ffmpeg'
import stCoreJsUrl from '@ffmpeg/core?url'
import stCoreWasmUrl from '@ffmpeg/core/wasm?url'
import mtCoreJsUrl from '@ffmpeg/core-mt?url'
import mtCoreWasmUrl from '@ffmpeg/core-mt/wasm?url'
import { tr } from './locale'

export type FfmpegThreadingMode = 'multi-thread' | 'single-thread'

export interface FfmpegRuntimeInfo {
  mode: FfmpegThreadingMode
  crossOriginIsolated: boolean
  hasSharedArrayBuffer: boolean
  fallbackReason: string | null
}

/** Thrown to whoever is still waiting for the engine when a cancel stops the download. */
export class FfmpegLoadCancelledError extends Error {
  constructor() {
    super('FFmpeg load cancelled')
    this.name = 'FfmpegLoadCancelledError'
  }
}

/** Text for a failed engine load; the browser's own message only helps as a detail. */
export function describeFfmpegLoadError(err: unknown): string {
  const detail = err instanceof Error && err.message ? ` (${err.message})` : ''
  return tr(
    `Engine FFmpeg gagal dimuat${detail}. Periksa koneksi internet lalu coba lagi.`,
    `The FFmpeg engine could not be loaded${detail}. Check your internet connection and try again.`,
  )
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
      : tr(
          'Browser tidak berada dalam mode crossOriginIsolated / SharedArrayBuffer; memakai mode single-thread.',
          'The browser is not in crossOriginIsolated / SharedArrayBuffer mode; using single-thread mode.',
        ),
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
 * Drops title, GPS position, camera model and recording time, which phones write into every clip and
 * FFmpeg would copy. Rotation is unaffected: FFmpeg turns the picture itself before encoding.
 */
export const STRIP_METADATA_ARGS: readonly string[] = ['-map_metadata', '-1', '-map_chapters', '-1']

const INPUT_DIR = '/input'

/** Lets FFmpeg read the chosen file piece by piece, instead of holding the whole video in memory. */
export async function mountInputFile(ffmpeg: FFmpeg, file: File, name: string): Promise<string> {
  await ffmpeg.createDir(INPUT_DIR)
  await ffmpeg.mount(FFFSType.WORKERFS, { blobs: [{ name, data: file }] }, INPUT_DIR)
  return `${INPUT_DIR}/${name}`
}

export async function unmountInputFile(ffmpeg: FFmpeg): Promise<void> {
  await ffmpeg.unmount(INPUT_DIR).catch(() => {})
  await ffmpeg.deleteDir(INPUT_DIR).catch(() => {})
}

export interface VideoProbe {
  /** Display size, after rotation. */
  width: number | null
  height: number | null
  duration: number | null
}

/** Reads size and length with FFmpeg, for files whose codec the browser itself cannot open. */
export async function probeVideo(ffmpeg: FFmpeg, inputPath: string): Promise<VideoProbe> {
  const lines: string[] = []
  const onLog = ({ message }: { message: string }) => lines.push(message)
  ffmpeg.on('log', onLog)
  try {
    const args = ['-i', inputPath, '-map', '0:v:0', '-frames:v', '1', '-f', 'null', '-']
    await ffmpeg.exec(args)
  } finally {
    ffmpeg.off('log', onLog)
  }
  const time = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(lines.join('\n'))
  const duration = time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : 0
  // The stream line of the output comes after FFmpeg has applied the rotation
  const output = lines.slice(lines.findIndex((line) => line.startsWith('Output #0')))
  const size = /Video: .*?\b(\d{2,5})x(\d{2,5})\b/.exec(output.find((line) => line.includes('Video:')) ?? '')
  return {
    width: size ? Number(size[1]) : null,
    height: size ? Number(size[2]) : null,
    duration: duration > 0 ? duration : null,
  }
}

export interface AudioProbe {
  /** FFmpeg's name for the codec of the first audio track; null when the file has no sound. */
  codec: string | null
  channels: number
  sampleRate: number
  duration: number | null
}

/** Reads the first audio track, so a silent video is recognised before anything is converted. */
export async function probeAudio(ffmpeg: FFmpeg, inputPath: string): Promise<AudioProbe> {
  const reportPath = 'probe.json'
  const entries = 'stream=codec_name,channels,sample_rate:format=duration'
  const exitCode = await ffmpeg.ffprobe([
    '-v', 'error', '-select_streams', 'a:0', '-show_entries', entries, '-of', 'json', inputPath, '-o', reportPath,
  ])
  if (exitCode !== 0) throw new Error(`ffprobe: ${exitCode}`)
  const report = JSON.parse(String(await ffmpeg.readFile(reportPath, 'utf8'))) as {
    streams?: { codec_name?: string; channels?: number; sample_rate?: string }[]
    format?: { duration?: string }
  }
  await ffmpeg.deleteFile(reportPath)
  const track = report.streams?.[0]
  const duration = Number(report.format?.duration)
  return {
    codec: track ? (track.codec_name ?? 'unknown') : null,
    channels: track?.channels ?? 0,
    sampleRate: Number(track?.sample_rate) || 0,
    duration: duration > 0 ? duration : null,
  }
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
    await ffmpeg.load({
      coreURL: resolveAssetUrl(multiThread ? mtCoreJsUrl : stCoreJsUrl),
      wasmURL: resolveAssetUrl(multiThread ? mtCoreWasmUrl : stCoreWasmUrl),
    })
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
          throw new FfmpegLoadCancelledError()
        }
        const detail = mtErr instanceof Error && mtErr.message ? ` (${mtErr.message})` : ''
        fallbackReason = tr(
          `Worker multi-thread gagal dimuat${detail}; memakai mode single-thread.`,
          `The multi-thread worker failed to load${detail}; using single-thread mode.`,
        )
        ffmpeg = await loadCore(false)
        activeMode = 'single-thread'
      }
    } else {
      fallbackReason = !caps.crossOriginIsolated
        ? tr(
            'Header COOP/COEP tidak aktif (crossOriginIsolated = false); memakai mode single-thread.',
            'COOP/COEP headers are not active (crossOriginIsolated = false); using single-thread mode.',
          )
        : tr(
            'SharedArrayBuffer / Atomics tidak tersedia di browser ini; memakai mode single-thread.',
            'SharedArrayBuffer / Atomics are not available in this browser; using single-thread mode.',
          )
      ffmpeg = await loadCore(false)
      activeMode = 'single-thread'
    }

    if (generation !== loadGeneration) {
      safeTerminate(ffmpeg)
      throw new FfmpegLoadCancelledError()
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

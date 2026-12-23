import {
  applyEdgeAwareMicroDetailInPlace,
  applyFrequencySeparatedDetailInPlace,
  bilateralDenoise3x3,
  resizeRgbaLanczos3,
} from './image-sr-dsp'
import { SR_NATIVE_MAX_PIXELS_DESKTOP, SR_NATIVE_MAX_PIXELS_MOBILE } from './image-sr-types'
import { matchesSha256 } from '../integrity'
import { tr } from '../locale'
import { canRequestWebGpu, hasHardwareWebGpuAdapter, withTimeout } from '../ort-guard'
import { detectWasmThreadCount, loadOrt } from '../ort-runtime'

export type AiSrModelId = 'espcn-x3' | 'realesr-general-x4v3'
export type AiExecutionBackend = 'webgpu' | 'wasm-mt' | 'wasm-st'
export type AiDetailBoostMode =
  | 'auto'
  | 'none'
  | 'balanced'
  | 'natural-ultra'
  | 'subtle'
  | 'crisp'

export interface AiSrModelSpec {
  id: AiSrModelId
  url: string
  nativeScale: 3 | 4
  sizeBytes: number
  /** Pinned SHA-256 of the served `.onnx`; update together with the model file. */
  sha256: string
  label: string
  inputName: string
  outputName: string
  tileDesktop: number
  tileMobile: number
  pad: number
  overlap: number
  overlapMobile?: number
}

export const AI_SR_MODELS: Record<AiSrModelId, AiSrModelSpec> = {
  'espcn-x3': {
    id: 'espcn-x3',
    url: '/models/espcn-x3.onnx',
    nativeScale: 3,
    sizeBytes: 248_159,
    sha256: '89f290988cf0fc0cba8153f3fa8b4ef153d42e4855f8338573ee5bc074d96dec',
    label: 'ESPCN 3× (Neural SR)',
    inputName: 'image',
    outputName: 'upscaled',
    tileDesktop: 256,
    tileMobile: 192,
    pad: 12,
    overlap: 14,
    overlapMobile: 14,
  },
  'realesr-general-x4v3': {
    id: 'realesr-general-x4v3',
    url: '/models/realesr-general-x4v3.onnx',
    nativeScale: 4,
    sizeBytes: 4_866_417,
    sha256: '1940a93ee08283a0a7286183186357b1688fe9fa8ede74604b424586aaddf112',
    label: 'Real-ESRGAN Compact v3 (AI + Deblur)',
    inputName: 'input',
    outputName: 'output',
    tileDesktop: 144,
    tileMobile: 96,
    pad: 16,
    overlap: 20,
    overlapMobile: 16,
  },
}

const MODEL_CACHE_NAME = 'juntools-sr-models-v1'

export class AiSrAbortedError extends Error {
  constructor() {
    super('AI Super Resolution cancelled')
    this.name = 'AbortError'
  }
}

export interface AiSrProgressInfo {
  phase: 'download' | 'session' | 'inference' | 'resize'
  percent: number
  loadedBytes?: number
  totalBytes?: number
  tileIndex?: number
  totalTiles?: number
  backend?: AiExecutionBackend
  fromCache?: boolean
}

export interface RunAiSrOptions {
  rgba: Uint8ClampedArray
  srcWidth: number
  srcHeight: number
  modelId: AiSrModelId
  targetWidth: number
  targetHeight: number
  isMobile: boolean
  signal?: AbortSignal
  onProgress?: (info: AiSrProgressInfo) => void
  /** Base progress offset / span when called inside a multi-frame pipeline like video SR. */
  suppressModelProgress?: boolean
  /** Edge-aware deblur & micro-detail strength after SR reconstruction (`auto` scales by model). */
  detailBoost?: AiDetailBoostMode
}

export interface RunAiSrResult {
  rgba: Uint8ClampedArray
  width: number
  height: number
  backend: AiExecutionBackend
  modelId: AiSrModelId
  fromCache: boolean
}

type OrtSession = import('onnxruntime-web').InferenceSession

interface CachedSessionEntry {
  session: OrtSession
  backend: AiExecutionBackend
  /** Settles when the last run on this session does, also after that job was cancelled. */
  idle: Promise<unknown>
}

const sessionCache = new Map<AiSrModelId, Promise<CachedSessionEntry>>()
/** Latched after any WebGPU init/run failure or timeout: later sessions go straight to WASM. */
let webgpuDisabled = false

const WEBGPU_SESSION_TIMEOUT_MS = 10_000
/** Generous: the first WebGPU run also compiles shaders; a hung adapter never returns at all. */
const WEBGPU_RUN_TIMEOUT_MS = 15_000

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new AiSrAbortedError()
  }
}

function hasAlphaTransparency(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 255) return true
  }
  return false
}

/**
 * Opaque copy in which see-through pixels take the colour of a visible neighbour. Canvas stores them
 * as black, which the model would otherwise blend into the edge as a dark outline.
 */
function fillTransparentPixels(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba)
  const colors = new Uint32Array(out.buffer)
  const filled = new Uint8Array(width * height)
  // Below this alpha the stored colour is too coarse to trust
  for (let i = 0; i < filled.length; i += 1) filled[i] = rgba[i * 4 + 3] >= 16 ? 1 : 0
  const take = (to: number, from: number) => {
    if (!filled[from]) return false
    colors[to] = colors[from]
    filled[to] = 1
    return true
  }
  for (let y = 0, i = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, i += 1) {
      if (!filled[i]) void ((x > 0 && take(i, i - 1)) || (y > 0 && take(i, i - width)))
    }
  }
  for (let y = height - 1, i = filled.length - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1, i -= 1) {
      if (!filled[i]) void ((x < width - 1 && take(i, i + 1)) || (y < height - 1 && take(i, i + width)))
    }
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255
  return out
}

/** Lets the page repaint and a Cancel click arrive between two long synchronous steps. */
async function breathe(signal?: AbortSignal): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  assertNotAborted(signal)
}

export async function getAiModelCacheStatus(): Promise<Record<AiSrModelId, boolean>> {
  const result: Record<AiSrModelId, boolean> = {
    'espcn-x3': false,
    'realesr-general-x4v3': false,
  }
  if (typeof caches === 'undefined') return result
  try {
    const cache = await caches.open(MODEL_CACHE_NAME)
    const keys = Object.keys(AI_SR_MODELS) as AiSrModelId[]
    await Promise.all(
      keys.map(async (id) => {
        const hit = await cache.match(AI_SR_MODELS[id].url)
        result[id] = Boolean(hit)
      }),
    )
  } catch {
    // Ignore restricted Cache API environments
  }
  return result
}

export async function clearAiModelCache(): Promise<void> {
  const pendingEntries = Array.from(sessionCache.values())
  sessionCache.clear()
  for (const entryPromise of pendingEntries) {
    try {
      const entry = await entryPromise
      const releasable = entry.session as OrtSession & { release?: () => Promise<void> }
      await releasable.release?.()
    } catch {
      // Ignore already released session
    }
  }
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(MODEL_CACHE_NAME)
    } catch {
      // Ignore restricted Cache API environments
    }
  }
}

async function loadModelBytesWithProgress(
  spec: AiSrModelSpec,
  signal?: AbortSignal,
  onProgress?: (info: AiSrProgressInfo) => void,
): Promise<{ bytes: Uint8Array; fromCache: boolean }> {
  assertNotAborted(signal)

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME)
      const cached = await cache.match(spec.url)
      if (cached) {
        const buf = await cached.arrayBuffer()
        assertNotAborted(signal)
        // Stale/corrupt cache entries fall through to a fresh download (overwritten below)
        if (buf.byteLength > 1024 && (await matchesSha256(new Uint8Array(buf), spec.sha256))) {
          onProgress?.({
            phase: 'download',
            percent: 100,
            loadedBytes: buf.byteLength,
            totalBytes: buf.byteLength,
            fromCache: true,
          })
          return { bytes: new Uint8Array(buf), fromCache: true }
        }
      }
    } catch {
      // Cache unavailable; fall through to network fetch
    }
  }

  const response = await fetch(spec.url, {
    method: 'GET',
    cache: 'default',
    credentials: 'same-origin',
    signal,
  })
  assertNotAborted(signal)

  if (!response.ok) {
    throw new Error(
      tr(
        `Model AI ${spec.label} gagal diunduh (HTTP ${response.status}). Coba lagi sebentar lagi.`,
        `The AI model ${spec.label} could not be downloaded (HTTP ${response.status}). Try again in a moment.`,
      ),
    )
  }

  const headerLength = Number(response.headers.get('content-length') ?? 0)
  const totalBytes = headerLength > 0 ? headerLength : spec.sizeBytes

  let bytes: Uint8Array
  if (response.body) {
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let received = 0
    try {
      while (true) {
        assertNotAborted(signal)
        const { done, value } = await reader.read()
        if (done) break
        if (value && value.byteLength > 0) {
          chunks.push(value)
          received += value.byteLength
          const pct = Math.min(99, Math.round((received / Math.max(1, totalBytes)) * 100))
          onProgress?.({
            phase: 'download',
            percent: pct,
            loadedBytes: received,
            totalBytes: Math.max(totalBytes, received),
            fromCache: false,
          })
        }
      }
    } catch (err) {
      try {
        await reader.cancel()
      } catch {
        // Ignore reader cancel cleanup error
      }
      if (signal?.aborted) {
        throw new AiSrAbortedError()
      }
      throw err
    }

    bytes = new Uint8Array(received)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
  } else {
    const buf = await response.arrayBuffer()
    assertNotAborted(signal)
    bytes = new Uint8Array(buf)
  }

  if (!(await matchesSha256(bytes, spec.sha256))) {
    throw new Error(
      tr(
        `Unduhan model AI ${spec.label} tidak utuh. Muat ulang halaman lalu coba lagi.`,
        `The download of the AI model ${spec.label} is damaged. Reload the page and try again.`,
      ),
    )
  }

  onProgress?.({
    phase: 'download',
    percent: 100,
    loadedBytes: bytes.byteLength,
    totalBytes: bytes.byteLength,
    fromCache: false,
  })

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME)
      const cacheCopy = new Uint8Array(bytes.byteLength)
      cacheCopy.set(bytes)
      await cache.put(
        spec.url,
        new Response(cacheCopy.buffer, {
          status: 200,
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(cacheCopy.byteLength),
          },
        }),
      )
    } catch {
      // Ignore quota errors (incognito/strict mobile storage)
    }
  }

  return { bytes, fromCache: false }
}

async function releaseOrtSession(session: OrtSession | null | undefined): Promise<void> {
  if (!session) return
  try {
    const releasable = session as OrtSession & { release?: () => Promise<void> }
    await releasable.release?.()
  } catch {
    // Ignore already released session
  }
}

async function getOrCreateSession(
  spec: AiSrModelSpec,
  signal?: AbortSignal,
  onProgress?: (info: AiSrProgressInfo) => void,
): Promise<{ entry: CachedSessionEntry; fromCache: boolean }> {
  const cached = sessionCache.get(spec.id)
  if (cached) {
    onProgress?.({
      phase: 'session',
      percent: 100,
      fromCache: true,
    })
    try {
      const entry = await cached
      assertNotAborted(signal)
      return { entry, fromCache: true }
    } catch (err) {
      // The job that was building this session was cancelled, not this one: build it again
      if (!(err instanceof AiSrAbortedError) || signal?.aborted) throw err
      if (sessionCache.get(spec.id) === cached) sessionCache.delete(spec.id)
      return getOrCreateSession(spec, signal, onProgress)
    }
  }

  const { bytes, fromCache } = await loadModelBytesWithProgress(spec, signal, onProgress)
  assertNotAborted(signal)

  onProgress?.({
    phase: 'session',
    percent: 30,
    fromCache,
  })

  const createPromise = (async (): Promise<CachedSessionEntry> => {
    const ort = await loadOrt()
    assertNotAborted(signal)

    const wasmThreads = detectWasmThreadCount()
    const wasmBackend: AiExecutionBackend = wasmThreads > 1 ? 'wasm-mt' : 'wasm-st'
    const canTryWebGpu = !webgpuDisabled && canRequestWebGpu() && (await hasHardwareWebGpuAdapter())
    if (!canTryWebGpu) webgpuDisabled = true
    assertNotAborted(signal)

    if (canTryWebGpu) {
      let gpuSession: OrtSession | null = null
      const gpuCreate = ort.InferenceSession.create(bytes, {
        executionProviders: ['webgpu'],
        graphOptimizationLevel: 'all',
      })
      try {
        gpuSession = await withTimeout(gpuCreate, WEBGPU_SESSION_TIMEOUT_MS, 'WebGPU session init timeout')
      } catch {
        // Unsupported op, lost device or a hung adapter: fall back to multi-threaded / SIMD WASM
        webgpuDisabled = true
        void gpuCreate.then(releaseOrtSession, () => undefined)
      }
      if (gpuSession) {
        if (signal?.aborted) {
          await releaseOrtSession(gpuSession)
          throw new AiSrAbortedError()
        }
        return { session: gpuSession, backend: 'webgpu', idle: Promise.resolve() }
      }
    }

    assertNotAborted(signal)
    const wasmSession = await ort.InferenceSession.create(bytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    })
    if (signal?.aborted) {
      await releaseOrtSession(wasmSession)
      throw new AiSrAbortedError()
    }
    return { session: wasmSession, backend: wasmBackend, idle: Promise.resolve() }
  })()

  sessionCache.set(spec.id, createPromise)
  let createdEntry: CachedSessionEntry | null = null
  try {
    createdEntry = await createPromise
    assertNotAborted(signal)
    onProgress?.({
      phase: 'session',
      percent: 100,
      backend: createdEntry.backend,
      fromCache,
    })
    return { entry: createdEntry, fromCache }
  } catch (err) {
    if (sessionCache.get(spec.id) === createPromise) {
      sessionCache.delete(spec.id)
      await releaseOrtSession(createdEntry?.session)
    }
    throw err
  }
}

/** ONNX Runtime refuses a second run on a busy session, so a new job waits for a cancelled tile. */
async function runWhenIdle(
  entry: CachedSessionEntry,
  feeds: Record<string, import('onnxruntime-web').Tensor>,
): Promise<import('onnxruntime-web').InferenceSession.ReturnType> {
  await entry.idle
  const run = entry.session.run(feeds)
  entry.idle = run.catch(() => undefined)
  return run
}

/** Evicts a WebGPU session that failed or hung mid-run so the next lookup builds a WASM one. */
async function dropFailedGpuSession(modelId: AiSrModelId, failed: CachedSessionEntry): Promise<void> {
  const cached = sessionCache.get(modelId)
  if (cached && (await cached.catch(() => null)) === failed) {
    sessionCache.delete(modelId)
  }
  // Fire-and-forget: a hung WebGPU device may never settle release()
  void releaseOrtSession(failed.session)
}

interface OverlapTileRange {
  start: number
  end: number
}

/**
 * Splits `length` into tiles overlapping adjacent neighbors by exact `overlap` source pixels
 * (never triple-overlapping), merging any tiny remaining tail sliver into the preceding tile.
 */
function buildOverlapTileRanges(
  length: number,
  tileSize: number,
  overlap: number,
): OverlapTileRange[] {
  if (length <= tileSize) {
    return [{ start: 0, end: length }]
  }

  const ranges: OverlapTileRange[] = []
  const step = Math.max(24, tileSize - overlap)
  let start = 0

  while (start < length) {
    let end = Math.min(length, start + tileSize)
    if (end < length && length - end <= overlap) {
      end = length
    }
    ranges.push({ start, end })
    if (end >= length) break
    start += step
  }

  return ranges
}

function buildFeatherRamp(len: number, ovOut: number, fadeStart: boolean, fadeEnd: boolean): Float32Array {
  const weights = new Float32Array(len)
  weights.fill(1)

  if (fadeStart && ovOut > 0) {
    const span = Math.min(len, ovOut)
    for (let i = 0; i < span; i += 1) {
      const t = (i + 0.5) / ovOut
      weights[i] *= 0.5 - 0.5 * Math.cos(Math.PI * t)
    }
  }

  if (fadeEnd && ovOut > 0) {
    const span = Math.min(len, ovOut)
    for (let i = 0; i < span; i += 1) {
      const t = (i + 0.5) / ovOut
      weights[len - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * t)
    }
  }

  return weights
}

export async function runAiSrOnRgba(options: RunAiSrOptions): Promise<RunAiSrResult> {
  const {
    rgba,
    srcWidth,
    srcHeight,
    modelId,
    targetWidth,
    targetHeight,
    isMobile,
    signal,
    onProgress,
    suppressModelProgress,
    detailBoost = 'auto',
  } = options

  const spec = AI_SR_MODELS[modelId]
  assertNotAborted(signal)

  const initial = await getOrCreateSession(
    spec,
    signal,
    suppressModelProgress ? undefined : onProgress,
  )
  let entry = initial.entry
  const fromCache = initial.fromCache
  const ort = await loadOrt()
  assertNotAborted(signal)

  const normalizedBoost: 'none' | 'balanced' | 'natural-ultra' =
    detailBoost === 'none'
      ? 'none'
      : detailBoost === 'auto'
        ? modelId === 'realesr-general-x4v3'
          ? 'natural-ultra'
          : 'balanced'
        : detailBoost === 'subtle' || detailBoost === 'balanced'
          ? 'balanced'
          : 'natural-ultra'

  // The full 3×/4× image exists in memory before it is fitted to the target: a 12 MP photo would need
  // 108 MP. Shrinking the input first keeps at least twice the detail of the largest target.
  const scale = spec.nativeScale
  const maxNativePixels = isMobile ? SR_NATIVE_MAX_PIXELS_MOBILE : SR_NATIVE_MAX_PIXELS_DESKTOP
  const shrink = Math.min(1, Math.sqrt(maxNativePixels / (srcWidth * srcHeight)) / scale)
  const inW = Math.max(1, Math.round(srcWidth * shrink))
  const inH = Math.max(1, Math.round(srcHeight * shrink))
  const isTransparent = hasAlphaTransparency(rgba)
  const opaqueSource = isTransparent ? fillTransparentPixels(rgba, srcWidth, srcHeight) : rgba
  const input =
    shrink < 1 ? resizeRgbaLanczos3(opaqueSource, srcWidth, srcHeight, inW, inH) : opaqueSource
  await breathe(signal)

  // Level 2 (`espcn-x3`): apply subtle fast edge-preserving pre-denoise at 1x input before 3x inference
  let workingRgba: Uint8ClampedArray = input
  if (modelId === 'espcn-x3' && normalizedBoost === 'balanced') {
    const denoised = bilateralDenoise3x3(
      input,
      inW,
      inH,
      10,
      undefined,
      () => Boolean(signal?.aborted),
    )
    if (!denoised) {
      throw new AiSrAbortedError()
    }
    workingRgba = denoised
  }

  const nativeW = inW * scale
  const nativeH = inH * scale
  let nativeRgba: Uint8ClampedArray | null = new Uint8ClampedArray(nativeW * nativeH * 4)

  const tileBaseSize = isMobile ? spec.tileMobile : spec.tileDesktop
  const pad = spec.pad
  const overlap = isMobile ? (spec.overlapMobile ?? spec.overlap) : spec.overlap
  const ovOut = overlap * scale

  const rowRanges = buildOverlapTileRanges(inH, tileBaseSize, overlap)
  const colRanges = buildOverlapTileRanges(inW, tileBaseSize, overlap)
  const rows = rowRanges.length
  const cols = colRanges.length
  const totalTiles = rows * cols
  const isSingleTile = totalTiles === 1

  let maxRowOutH = 0
  for (const rr of rowRanges) {
    maxRowOutH = Math.max(maxRowOutH, (rr.end - rr.start) * scale)
  }
  const bandStride = nativeW * 4
  // Row-band RGBA weight accumulator used only when merging multiple overlapping tiles
  const bandRgbW = isSingleTile ? null : new Float32Array(maxRowOutH * bandStride)

  const inputName = entry.session.inputNames[0] || spec.inputName
  const outputName = entry.session.outputNames[0] || spec.outputName

  // One tile; a WebGPU error/timeout latches WASM (multi-thread when isolated) and retries the tile there
  const runTile = async (
    feeds: Record<string, import('onnxruntime-web').Tensor>,
  ): Promise<import('onnxruntime-web').InferenceSession.ReturnType> => {
    if (entry.backend !== 'webgpu') return runWhenIdle(entry, feeds)
    try {
      return await withTimeout(runWhenIdle(entry, feeds), WEBGPU_RUN_TIMEOUT_MS, 'WebGPU inference timeout')
    } catch {
      assertNotAborted(signal)
      webgpuDisabled = true
      await dropFailedGpuSession(spec.id, entry)
      entry = (await getOrCreateSession(spec, signal)).entry
      return runWhenIdle(entry, feeds)
    }
  }

  let completedTiles = 0

  for (let row = 0; row < rows; row += 1) {
    const y0 = rowRanges[row].start
    const y1 = rowRanges[row].end
    const coreH = y1 - y0
    const bandOriginY = y0 * scale

    const padTop = pad
    // Ensure small images have >= 16px spatial size so conv + reflection kernels never underflow
    const minExtraH = Math.max(0, 16 - (coreH + padTop))
    const padBottom = Math.max(pad, minExtraH)
    const cropH = coreH + padTop + padBottom

    const writeH = coreH * scale
    const wyTable = isSingleTile
      ? null
      : buildFeatherRamp(writeH, ovOut, row > 0, row < rows - 1)

    for (let col = 0; col < cols; col += 1) {
      assertNotAborted(signal)

      const x0 = colRanges[col].start
      const x1 = colRanges[col].end
      const coreW = x1 - x0

      const padLeft = pad
      const minExtraW = Math.max(0, 16 - (coreW + padLeft))
      const padRight = Math.max(pad, minExtraW)
      const cropW = coreW + padLeft + padRight

      const planeSize = cropW * cropH
      const nchw = new Float32Array(3 * planeSize)

      for (let ly = 0; ly < cropH; ly += 1) {
        const sy = Math.min(inH - 1, Math.max(0, y0 - padTop + ly))
        const srcRowOffset = sy * inW * 4
        const dstRowOffset = ly * cropW
        for (let lx = 0; lx < cropW; lx += 1) {
          const sx = Math.min(inW - 1, Math.max(0, x0 - padLeft + lx))
          const rgbaIdx = srcRowOffset + sx * 4
          const pIdx = dstRowOffset + lx
          nchw[pIdx] = workingRgba[rgbaIdx] / 255
          nchw[planeSize + pIdx] = workingRgba[rgbaIdx + 1] / 255
          nchw[2 * planeSize + pIdx] = workingRgba[rgbaIdx + 2] / 255
        }
      }

      const inputTensor = new ort.Tensor('float32', nchw, [1, 3, cropH, cropW])
      let outputTensor: import('onnxruntime-web').Tensor | null = null

      try {
        const outputs = await runTile({ [inputName]: inputTensor })
        outputTensor = outputs[outputName] ?? Object.values(outputs)[0] ?? null
        assertNotAborted(signal)

        if (!outputTensor) {
          throw new Error(
            tr(`Model ${spec.label} tidak memberi hasil.`, `The model ${spec.label} returned no result.`),
          )
        }

        const outData = outputTensor.data as Float32Array
        const outDims = outputTensor.dims
        const outH = Number(outDims[outDims.length - 2] ?? cropH * scale)
        const outW = Number(outDims[outDims.length - 1] ?? cropW * scale)
        const outPlane = outW * outH

        const srcOffsetY = padTop * scale
        const srcOffsetX = padLeft * scale
        const destBaseY = y0 * scale
        const destBaseX = x0 * scale
        const writeW = coreW * scale

        if (isSingleTile || !bandRgbW || !wyTable) {
          for (let oy = 0; oy < writeH; oy += 1) {
            const ty = srcOffsetY + oy
            const dy = destBaseY + oy
            if (ty >= outH || dy >= nativeH) continue
            const modelRowOffset = ty * outW
            const dstRowOffset = dy * nativeW * 4
            for (let ox = 0; ox < writeW; ox += 1) {
              const tx = srcOffsetX + ox
              const dx = destBaseX + ox
              if (tx >= outW || dx >= nativeW) continue
              const pIdx = modelRowOffset + tx
              const dstIdx = dstRowOffset + dx * 4

              const r = outData[pIdx]
              const g = outData[outPlane + pIdx]
              const b = outData[2 * outPlane + pIdx]

              nativeRgba[dstIdx] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255)
              nativeRgba[dstIdx + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255)
              nativeRgba[dstIdx + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255)
              nativeRgba[dstIdx + 3] = 255
            }
          }
        } else {
          const wxTable = buildFeatherRamp(writeW, ovOut, col > 0, col < cols - 1)
          for (let oy = 0; oy < writeH; oy += 1) {
            const ty = srcOffsetY + oy
            const dy = destBaseY + oy
            if (ty >= outH || dy >= nativeH) continue
            const wy = wyTable[oy]
            const modelRowOffset = ty * outW
            const localBandY = dy - bandOriginY
            const bandRowOffset = localBandY * nativeW * 4

            for (let ox = 0; ox < writeW; ox += 1) {
              const tx = srcOffsetX + ox
              const dx = destBaseX + ox
              if (tx >= outW || dx >= nativeW) continue
              const w = wy * wxTable[ox]
              if (w <= 0) continue

              const pIdx = modelRowOffset + tx
              const r = outData[pIdx]
              const g = outData[outPlane + pIdx]
              const b = outData[2 * outPlane + pIdx]

              const rc = r <= 0 ? 0 : r >= 1 ? 255 : r * 255
              const gc = g <= 0 ? 0 : g >= 1 ? 255 : g * 255
              const bc = b <= 0 ? 0 : b >= 1 ? 255 : b * 255

              const bIdx = bandRowOffset + dx * 4
              bandRgbW[bIdx] += rc * w
              bandRgbW[bIdx + 1] += gc * w
              bandRgbW[bIdx + 2] += bc * w
              bandRgbW[bIdx + 3] += w
            }
          }
        }
      } finally {
        inputTensor.dispose()
        outputTensor?.dispose()
      }

      completedTiles += 1
      onProgress?.({
        phase: 'inference',
        percent: Math.round((completedTiles / totalTiles) * 100),
        tileIndex: completedTiles,
        totalTiles,
        backend: entry.backend,
        fromCache,
      })

      // Yield cleanly between tiles so UI repaints and Cancel triggers immediately on mobile
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0)
      })
    }

    if (!isSingleTile && bandRgbW) {
      const rowEndY = Math.min(nativeH, y1 * scale)
      const flushEndY =
        row < rows - 1 ? Math.min(nativeH, rowRanges[row + 1].start * scale) : rowEndY
      const flushCount = Math.max(0, flushEndY - bandOriginY)

      for (let ly = 0; ly < flushCount; ly += 1) {
        const dy = bandOriginY + ly
        const bandRowOffset = ly * bandStride
        const dstRowOffset = dy * nativeW * 4
        for (let x = 0; x < nativeW; x += 1) {
          const idx = x * 4
          const bIdx = bandRowOffset + idx
          const dstIdx = dstRowOffset + idx
          const invW = 1 / Math.max(1e-4, bandRgbW[bIdx + 3])
          nativeRgba[dstIdx] = Math.round(bandRgbW[bIdx] * invW)
          nativeRgba[dstIdx + 1] = Math.round(bandRgbW[bIdx + 1] * invW)
          nativeRgba[dstIdx + 2] = Math.round(bandRgbW[bIdx + 2] * invW)
          nativeRgba[dstIdx + 3] = 255
        }
      }

      if (row < rows - 1) {
        const carryRows = Math.max(0, rowEndY - flushEndY)
        const carrySrcOffset = flushCount * bandStride
        const carryByteLen = carryRows * bandStride
        bandRgbW.copyWithin(0, carrySrcOffset, carrySrcOffset + carryByteLen)
        bandRgbW.fill(0, carryByteLen)
      }
    }
  }

  // Release temporary pre-denoised input reference before target resize allocations
  workingRgba = rgba
  await breathe(signal)

  let finalRgba: Uint8ClampedArray = nativeRgba
  if (nativeW !== targetWidth || nativeH !== targetHeight) {
    onProgress?.({
      phase: 'resize',
      percent: 94,
      backend: entry.backend,
      fromCache,
    })
    finalRgba = resizeRgbaLanczos3(nativeRgba, nativeW, nativeH, targetWidth, targetHeight)
    nativeRgba = null
  }

  let refRgba: Uint8ClampedArray | null = null

  if (normalizedBoost === 'balanced') {
    await breathe(signal)
    onProgress?.({
      phase: 'resize',
      percent: 96,
      backend: entry.backend,
      fromCache,
    })
    const ok = applyEdgeAwareMicroDetailInPlace(
      finalRgba,
      targetWidth,
      targetHeight,
      {
        casStrength: 0.40,
        deblurAmount: 0.22,
        noiseFloor: 0.011,
        maxOvershoot: 0.020,
      },
      undefined,
      () => Boolean(signal?.aborted),
    )
    if (!ok) {
      throw new AiSrAbortedError()
    }
  } else if (normalizedBoost === 'natural-ultra') {
    await breathe(signal)
    onProgress?.({
      phase: 'resize',
      percent: 95,
      backend: entry.backend,
      fromCache,
    })
    refRgba = resizeRgbaLanczos3(opaqueSource, srcWidth, srcHeight, targetWidth, targetHeight)
    await breathe(signal)
    onProgress?.({
      phase: 'resize',
      percent: 97,
      backend: entry.backend,
      fromCache,
    })
    const ok = applyFrequencySeparatedDetailInPlace(
      finalRgba,
      refRgba,
      targetWidth,
      targetHeight,
      {
        lowBandAnchor: 0.15,
        fineBoost: 0.34,
        midBoost: 0.22,
        edgeDamping: 7,
        noiseFloor: 0.009,
        maxOvershoot: 0.016,
      },
      undefined,
      () => Boolean(signal?.aborted),
    )
    if (!ok) {
      throw new AiSrAbortedError()
    }
  }

  // Reapply source alpha cleanly if the input image had transparency
  if (isTransparent) {
    refRgba = resizeRgbaLanczos3(rgba, srcWidth, srcHeight, targetWidth, targetHeight)
    for (let i = 3; i < finalRgba.length; i += 4) {
      finalRgba[i] = refRgba[i]
    }
  }
  refRgba = null

  return {
    rgba: finalRgba,
    width: targetWidth,
    height: targetHeight,
    backend: entry.backend,
    modelId,
    fromCache,
  }
}

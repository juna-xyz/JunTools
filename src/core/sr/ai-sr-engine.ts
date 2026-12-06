import { resizeRgbaLanczos3 } from './image-sr-dsp'

export type AiSrModelId = 'espcn-x3' | 'realesr-general-x4v3'
export type AiExecutionBackend = 'webgpu' | 'wasm-mt' | 'wasm-st'

export interface AiSrModelSpec {
  id: AiSrModelId
  url: string
  nativeScale: 3 | 4
  sizeBytes: number
  label: string
  inputName: string
  outputName: string
  tileDesktop: number
  tileMobile: number
  pad: number
}

export const AI_SR_MODELS: Record<AiSrModelId, AiSrModelSpec> = {
  'espcn-x3': {
    id: 'espcn-x3',
    url: '/models/espcn-x3.onnx',
    nativeScale: 3,
    sizeBytes: 248_159,
    label: 'ESPCN 3× (Neural SR)',
    inputName: 'image',
    outputName: 'upscaled',
    tileDesktop: 256,
    tileMobile: 192,
    pad: 12,
  },
  'realesr-general-x4v3': {
    id: 'realesr-general-x4v3',
    url: '/models/realesr-general-x4v3.onnx',
    nativeScale: 4,
    sizeBytes: 4_866_417,
    label: 'Real-ESRGAN Compact v3 (AI + Deblur)',
    inputName: 'input',
    outputName: 'output',
    tileDesktop: 144,
    tileMobile: 96,
    pad: 12,
  },
}

const MODEL_CACHE_NAME = 'juntools-sr-models-v1'

export class AiSrAbortedError extends Error {
  constructor(message = 'Proses AI Super Resolution dibatalkan.') {
    super(message)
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
}

export interface RunAiSrResult {
  rgba: Uint8ClampedArray
  width: number
  height: number
  backend: AiExecutionBackend
  modelId: AiSrModelId
  fromCache: boolean
}

type OrtModule = typeof import('onnxruntime-web')
type OrtSession = import('onnxruntime-web').InferenceSession

interface CachedSessionEntry {
  session: OrtSession
  backend: AiExecutionBackend
}

let ortModulePromise: Promise<OrtModule> | null = null
const sessionCache = new Map<AiSrModelId, Promise<CachedSessionEntry>>()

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

function detectWasmThreadCount(): number {
  const isolated = typeof self !== 'undefined' && self.crossOriginIsolated === true
  const hasSab = typeof SharedArrayBuffer !== 'undefined' && typeof Atomics !== 'undefined'
  if (!isolated || !hasSab) return 1
  const hw =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 2
  return Math.min(4, Math.max(2, hw))
}

async function hasUsableWebGpuAdapter(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false
  const navWithGpu = navigator as Navigator & {
    gpu?: { requestAdapter?: () => Promise<unknown> }
  }
  if (!navWithGpu.gpu || typeof navWithGpu.gpu.requestAdapter !== 'function') {
    return false
  }
  try {
    const adapter = await navWithGpu.gpu.requestAdapter()
    return Boolean(adapter)
  } catch {
    return false
  }
}

async function getOrtModule(): Promise<OrtModule> {
  if (!ortModulePromise) {
    ortModulePromise = import('onnxruntime-web').then((ort) => {
      ort.env.wasm.wasmPaths = '/ort/'
      ort.env.wasm.proxy = false
      ort.env.wasm.simd = true
      ort.env.wasm.numThreads = detectWasmThreadCount()
      ort.env.logLevel = 'error'
      return ort
    })
  }
  return ortModulePromise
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
        if (buf.byteLength > 1024) {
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
    throw new Error(`Gagal mengunduh model AI ${spec.label} (HTTP ${response.status}).`)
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

  onProgress?.({
    phase: 'download',
    percent: 100,
    loadedBytes: bytes.byteLength,
    totalBytes: bytes.byteLength,
    fromCache: false,
  })

  if (typeof caches !== 'undefined' && bytes.byteLength > 1024) {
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
    const entry = await cached
    assertNotAborted(signal)
    return { entry, fromCache: true }
  }

  const { bytes, fromCache } = await loadModelBytesWithProgress(spec, signal, onProgress)
  assertNotAborted(signal)

  onProgress?.({
    phase: 'session',
    percent: 30,
    fromCache,
  })

  const createPromise = (async (): Promise<CachedSessionEntry> => {
    const ort = await getOrtModule()
    assertNotAborted(signal)

    const wasmThreads = detectWasmThreadCount()
    const wasmBackend: AiExecutionBackend = wasmThreads > 1 ? 'wasm-mt' : 'wasm-st'
    const canTryWebGpu = await hasUsableWebGpuAdapter()

    if (canTryWebGpu) {
      try {
        const gpuSession = await ort.InferenceSession.create(bytes, {
          executionProviders: ['webgpu'],
          graphOptimizationLevel: 'all',
        })
        return { session: gpuSession, backend: 'webgpu' }
      } catch {
        // Gracefully fall back to multi-threaded / SIMD WASM if WebGPU op coverage rejects a node
      }
    }

    const wasmSession = await ort.InferenceSession.create(bytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    })
    return { session: wasmSession, backend: wasmBackend }
  })()

  sessionCache.set(spec.id, createPromise)
  try {
    const entry = await createPromise
    assertNotAborted(signal)
    onProgress?.({
      phase: 'session',
      percent: 100,
      backend: entry.backend,
      fromCache,
    })
    return { entry, fromCache }
  } catch (err) {
    if (sessionCache.get(spec.id) === createPromise) {
      sessionCache.delete(spec.id)
    }
    throw err
  }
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
  } = options

  const spec = AI_SR_MODELS[modelId]
  assertNotAborted(signal)

  const { entry, fromCache } = await getOrCreateSession(
    spec,
    signal,
    suppressModelProgress ? undefined : onProgress,
  )
  const ort = await getOrtModule()
  assertNotAborted(signal)

  const scale = spec.nativeScale
  const nativeW = srcWidth * scale
  const nativeH = srcHeight * scale
  const nativeRgba = new Uint8ClampedArray(nativeW * nativeH * 4)

  const tileBaseSize = isMobile ? spec.tileMobile : spec.tileDesktop
  const pad = spec.pad

  const cols = Math.max(1, Math.ceil(srcWidth / tileBaseSize))
  const rows = Math.max(1, Math.ceil(srcHeight / tileBaseSize))
  const totalTiles = cols * rows

  const inputName = entry.session.inputNames[0] || spec.inputName
  const outputName = entry.session.outputNames[0] || spec.outputName

  let completedTiles = 0

  for (let row = 0; row < rows; row += 1) {
    const y0 = row * tileBaseSize
    const y1 = Math.min(srcHeight, y0 + tileBaseSize)
    const coreH = y1 - y0

    const padTop = pad
    // Ensure small images have >= 16px spatial size so conv + reflection kernels never underflow
    const minExtraH = Math.max(0, 16 - (coreH + padTop))
    const padBottom = Math.max(pad, minExtraH)
    const cropH = coreH + padTop + padBottom

    for (let col = 0; col < cols; col += 1) {
      assertNotAborted(signal)

      const x0 = col * tileBaseSize
      const x1 = Math.min(srcWidth, x0 + tileBaseSize)
      const coreW = x1 - x0

      const padLeft = pad
      const minExtraW = Math.max(0, 16 - (coreW + padLeft))
      const padRight = Math.max(pad, minExtraW)
      const cropW = coreW + padLeft + padRight

      const planeSize = cropW * cropH
      const nchw = new Float32Array(3 * planeSize)

      for (let ly = 0; ly < cropH; ly += 1) {
        const sy = Math.min(srcHeight - 1, Math.max(0, y0 - padTop + ly))
        const srcRowOffset = sy * srcWidth * 4
        const dstRowOffset = ly * cropW
        for (let lx = 0; lx < cropW; lx += 1) {
          const sx = Math.min(srcWidth - 1, Math.max(0, x0 - padLeft + lx))
          const rgbaIdx = srcRowOffset + sx * 4
          const pIdx = dstRowOffset + lx
          nchw[pIdx] = rgba[rgbaIdx] / 255
          nchw[planeSize + pIdx] = rgba[rgbaIdx + 1] / 255
          nchw[2 * planeSize + pIdx] = rgba[rgbaIdx + 2] / 255
        }
      }

      const inputTensor = new ort.Tensor('float32', nchw, [1, 3, cropH, cropW])
      let outputTensor: import('onnxruntime-web').Tensor | null = null

      try {
        const outputs = await entry.session.run({ [inputName]: inputTensor })
        outputTensor = outputs[outputName] ?? Object.values(outputs)[0] ?? null
        assertNotAborted(signal)

        if (!outputTensor) {
          throw new Error(`Model ${spec.label} tidak mengembalikan tensor output.`)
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
        const writeH = coreH * scale
        const writeW = coreW * scale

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
  }

  assertNotAborted(signal)

  let finalRgba: Uint8ClampedArray = nativeRgba
  if (nativeW !== targetWidth || nativeH !== targetHeight) {
    onProgress?.({
      phase: 'resize',
      percent: 96,
      backend: entry.backend,
      fromCache,
    })
    finalRgba = resizeRgbaLanczos3(nativeRgba, nativeW, nativeH, targetWidth, targetHeight)
  }

  // Reapply source alpha cleanly if the input image had transparency
  if (hasAlphaTransparency(rgba)) {
    const resizedAlphaSource = resizeRgbaLanczos3(rgba, srcWidth, srcHeight, targetWidth, targetHeight)
    for (let i = 3; i < finalRgba.length; i += 4) {
      finalRgba[i] = resizedAlphaSource[i]
    }
  }

  return {
    rgba: finalRgba,
    width: targetWidth,
    height: targetHeight,
    backend: entry.backend,
    modelId,
    fromCache,
  }
}

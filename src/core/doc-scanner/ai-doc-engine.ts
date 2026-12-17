import type * as ortTypes from 'onnxruntime-web'
import {
  estimateProjectiveAspectRatio,
  orderQuadPoints,
  snapAiQuadToEdges,
  validateQuadGeometry,
  type DocQuad,
  type Point2D,
} from './vision'
import { matchesSha256 } from '../integrity'

export const DOC_AI_MODEL_URL = '/models/docaligner-lcnet100.onnx'
export const DOC_AI_CACHE_NAME = 'juntools-doc-models-v1'
export const DOC_AI_MODEL_SIZE_BYTES = 4_767_987
/** Pinned SHA-256 of the served model; update together with the `.onnx` file. */
const DOC_AI_MODEL_SHA256 = 'f4117b786e3a18470f3865c93f3c2bd69d9b998edd60f385574a5c665e79594e'

export type DocAiBackend = 'webgpu' | 'wasm' | 'none'

export interface DocAiDetectionResult {
  quad: DocQuad
  confidence: number
  aspectRatio: number
  backend: DocAiBackend
  inferenceMs: number
  cornerConfidences: [number, number, number, number]
}

const INPUT_SIZE = 256
const HEATMAP_SIZE = 128
const HEATMAP_PLANE = HEATMAP_SIZE * HEATMAP_SIZE
const MIN_CORNER_HEAT = 0.25

let ortPromise: Promise<typeof import('onnxruntime-web')> | null = null
let activeOrt: typeof import('onnxruntime-web') | null = null
let docSession: ortTypes.InferenceSession | null = null
let sessionLoadPromise: Promise<DocAiBackend> | null = null
let activeBackend: DocAiBackend = 'none'
let webgpuDisabled = false
let inferenceQueue: Promise<void> = Promise.resolve()

let workCanvas: HTMLCanvasElement | null = null
let workCtx: CanvasRenderingContext2D | null = null
let inputBuffer: Float32Array | null = null

const hmVisited = new Uint8Array(HEATMAP_PLANE)
const hmQueue = new Int32Array(HEATMAP_PLANE)

interface WebGpuAdapterLike {
  isFallbackAdapter?: boolean
  info?: {
    isFallbackAdapter?: boolean
    vendor?: string
    architecture?: string
    description?: string
    device?: string
  }
}

function isSoftwareWebGpuAdapter(adapter: unknown): boolean {
  if (!adapter || typeof adapter !== 'object') return true
  const a = adapter as WebGpuAdapterLike
  if (a.isFallbackAdapter === true || a.info?.isFallbackAdapter === true) {
    return true
  }
  const desc = [a.info?.vendor, a.info?.architecture, a.info?.description, a.info?.device]
    .filter(Boolean)
    .join(' ')
  return /swiftshader|llvmpipe|softpipe|lavapipe|basic render|warp|cpu/i.test(desc)
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(label))
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

function detectWasmThreadCount(): number {
  if (typeof self === 'undefined' || !self.crossOriginIsolated) {
    return 1
  }
  const hw = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2
  return Math.max(1, Math.min(4, hw))
}

async function getOrtModule(): Promise<typeof import('onnxruntime-web')> {
  if (activeOrt) return activeOrt
  if (!ortPromise) {
    ortPromise = import('onnxruntime-web').then((mod) => {
      mod.env.wasm.wasmPaths = '/ort/'
      mod.env.wasm.proxy = false
      mod.env.wasm.simd = true
      mod.env.wasm.numThreads = detectWasmThreadCount()
      activeOrt = mod
      return mod
    })
  }
  return ortPromise
}

export async function getDocAiCacheStatus(): Promise<boolean> {
  if (typeof caches === 'undefined') return false
  try {
    const cache = await caches.open(DOC_AI_CACHE_NAME)
    const match = await cache.match(DOC_AI_MODEL_URL)
    return Boolean(match && match.ok)
  } catch {
    return false
  }
}

export function isDocAiSessionReady(): boolean {
  return docSession !== null
}

export function getDocAiBackend(): DocAiBackend {
  return activeBackend
}

async function fetchModelBytes(
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(DOC_AI_CACHE_NAME)
      const cached = await cache.match(DOC_AI_MODEL_URL)
      if (cached && cached.ok) {
        const buf = await cached.arrayBuffer()
        // Stale/corrupt cache entries fall through to a fresh download (overwritten below)
        if (buf.byteLength > 100_000 && (await matchesSha256(new Uint8Array(buf), DOC_AI_MODEL_SHA256))) {
          onProgress?.(1)
          return new Uint8Array(buf)
        }
      }
    } catch {
      // Cache lookup failed; fall through to network fetch
    }
  }

  const response = await fetch(DOC_AI_MODEL_URL, {
    credentials: 'same-origin',
    signal,
  })
  if (!response.ok) {
    throw new Error(`Gagal mengunduh model AI dokumen (HTTP ${response.status}).`)
  }

  const headerLen = Number(response.headers.get('content-length'))
  const totalBytes =
    Number.isFinite(headerLen) && headerLen > 0 ? headerLen : DOC_AI_MODEL_SIZE_BYTES

  let modelBytes: Uint8Array
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let received = 0

    try {
      while (true) {
        if (signal?.aborted) {
          throw new DOMException('Model download aborted', 'AbortError')
        }
        const { done, value } = await reader.read()
        if (done) break
        if (value && value.byteLength > 0) {
          chunks.push(value)
          received += value.byteLength
          onProgress?.(Math.min(0.99, received / Math.max(1, totalBytes)))
        }
      }
    } finally {
      reader.releaseLock()
    }

    modelBytes = new Uint8Array(received)
    let offset = 0
    for (const chunk of chunks) {
      modelBytes.set(chunk, offset)
      offset += chunk.byteLength
    }
  } else {
    const buf = await response.arrayBuffer()
    modelBytes = new Uint8Array(buf)
  }

  if (modelBytes.byteLength < 100_000 || !(await matchesSha256(modelBytes, DOC_AI_MODEL_SHA256))) {
    throw new Error('Berkas model AI dokumen korup atau tidak lengkap.')
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(DOC_AI_CACHE_NAME)
      const cacheCopy = new Uint8Array(modelBytes.byteLength)
      cacheCopy.set(modelBytes)
      await cache.put(
        DOC_AI_MODEL_URL,
        new Response(cacheCopy, {
          status: 200,
          headers: {
            'Content-Type': 'application/octet-stream',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        }),
      )
    } catch {
      // Ignore cache quota errors in private browsing modes
    }
  }

  onProgress?.(1)
  return modelBytes
}

export async function preloadDocAiModel(options?: {
  onProgress?: (progress: number) => void
  signal?: AbortSignal
}): Promise<DocAiBackend> {
  if (docSession) {
    options?.onProgress?.(1)
    return activeBackend
  }

  if (sessionLoadPromise) {
    return sessionLoadPromise
  }

  sessionLoadPromise = (async (): Promise<DocAiBackend> => {
    try {
      const [ort, modelBytes] = await Promise.all([
        getOrtModule(),
        fetchModelBytes(options?.onProgress, options?.signal),
      ])

      if (options?.signal?.aborted) {
        throw new DOMException('AI session initialization aborted', 'AbortError')
      }

      const canTryWebGpu =
        !webgpuDisabled &&
        typeof navigator !== 'undefined' &&
        'gpu' in navigator &&
        typeof (
          navigator as Navigator & {
            gpu?: { requestAdapter?: (opts?: { powerPreference?: string }) => Promise<unknown> }
          }
        ).gpu?.requestAdapter === 'function'

      if (canTryWebGpu) {
        try {
          const adapter = await (
            navigator as Navigator & {
              gpu: { requestAdapter: (opts?: { powerPreference?: string }) => Promise<unknown> }
            }
          ).gpu.requestAdapter({ powerPreference: 'high-performance' })
          if (adapter && !isSoftwareWebGpuAdapter(adapter)) {
            docSession = await withTimeout(
              ort.InferenceSession.create(modelBytes, {
                executionProviders: ['webgpu'],
                graphOptimizationLevel: 'all',
              }),
              8000,
              'WebGPU session init timeout',
            )
            activeBackend = 'webgpu'
            return activeBackend
          }
          webgpuDisabled = true
        } catch {
          webgpuDisabled = true
          // Fall back cleanly to WebAssembly backend
        }
      }

      docSession = await ort.InferenceSession.create(modelBytes, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      })
      activeBackend = 'wasm'
      return activeBackend
    } finally {
      sessionLoadPromise = null
    }
  })()

  return sessionLoadPromise
}

export async function clearDocAiCache(): Promise<void> {
  await inferenceQueue.catch(() => undefined)

  if (docSession) {
    try {
      await docSession.release?.()
    } catch {
      // Ignore session teardown issues
    }
    docSession = null
  }
  sessionLoadPromise = null
  activeBackend = 'none'

  if (workCanvas) {
    workCanvas.width = 0
    workCanvas.height = 0
    workCanvas = null
    workCtx = null
  }
  inputBuffer = null

  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(DOC_AI_CACHE_NAME)
    } catch {
      // Ignore cache deletion failures
    }
  }
}

function getReusableBuffers(): { ctx: CanvasRenderingContext2D; buf: Float32Array } | null {
  if (typeof document === 'undefined') return null
  if (!workCanvas) {
    workCanvas = document.createElement('canvas')
    workCanvas.width = INPUT_SIZE
    workCanvas.height = INPUT_SIZE
    workCtx = workCanvas.getContext('2d', { willReadFrequently: true })
  } else if (workCanvas.width !== INPUT_SIZE || workCanvas.height !== INPUT_SIZE) {
    workCanvas.width = INPUT_SIZE
    workCanvas.height = INPUT_SIZE
    workCtx = workCanvas.getContext('2d', { willReadFrequently: true })
  }
  if (!workCtx) return null
  if (!inputBuffer) {
    inputBuffer = new Float32Array(3 * INPUT_SIZE * INPUT_SIZE)
  }
  return { ctx: workCtx, buf: inputBuffer }
}

function extractCornerFromHeatmap(
  heatmap: Float32Array,
  channel: number,
): { point: Point2D; confidence: number } | null {
  const off = channel * HEATMAP_PLANE
  let peak = 0
  for (let i = 0; i < HEATMAP_PLANE; i += 1) {
    const v = heatmap[off + i]
    if (v > peak) peak = v
  }
  if (peak < MIN_CORNER_HEAT) return null

  const threshold = Math.max(MIN_CORNER_HEAT, Math.min(0.3, peak * 0.45))
  hmVisited.fill(0)

  let bestScore = -1
  let bestCx = 0
  let bestCy = 0

  for (let start = 0; start < HEATMAP_PLANE; start += 1) {
    if (hmVisited[start] !== 0) continue
    const startVal = heatmap[off + start]
    if (startVal < threshold) continue

    let head = 0
    let tail = 0
    let compScore = 0
    let sumX = 0
    let sumY = 0
    hmQueue[tail++] = start
    hmVisited[start] = 1

    while (head < tail) {
      const cur = hmQueue[head++]
      const val = heatmap[off + cur]
      const x = cur % HEATMAP_SIZE
      const y = (cur - x) / HEATMAP_SIZE

      compScore += val
      sumX += x * val
      sumY += y * val

      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy
        if (ny < 0 || ny >= HEATMAP_SIZE) continue
        const rowOff = ny * HEATMAP_SIZE
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue
          const nx = x + dx
          if (nx < 0 || nx >= HEATMAP_SIZE) continue
          const ni = rowOff + nx
          if (hmVisited[ni] === 0 && heatmap[off + ni] >= threshold) {
            hmVisited[ni] = 1
            hmQueue[tail++] = ni
          }
        }
      }
    }

    if (compScore > bestScore && compScore > 0) {
      bestScore = compScore
      bestCx = sumX / compScore
      bestCy = sumY / compScore
    }
  }

  if (bestScore <= 0) return null
  return {
    point: {
      x: Math.min(1, Math.max(0, (bestCx + 0.5) / HEATMAP_SIZE)),
      y: Math.min(1, Math.max(0, (bestCy + 0.5) / HEATMAP_SIZE)),
    },
    confidence: Math.min(1, peak),
  }
}

function serializeInference<T>(task: () => Promise<T>): Promise<T> {
  const next = inferenceQueue.then(task, task)
  inferenceQueue = next.then(
    () => undefined,
    () => undefined,
  )
  return next
}

/**
 * Runs DocAligner LCNet-100 locally on `sourceCanvas` (`img [1,3,256,256]` BGR/255 NCHW)
 * and extracts normalized ordered document corners with optional local contrast edge snapping.
 */
export async function detectDocumentQuadWithAi(
  sourceCanvas: HTMLCanvasElement,
  options?: { snapToEdges?: boolean; autoLoad?: boolean },
): Promise<DocAiDetectionResult | null> {
  const srcW = sourceCanvas.width
  const srcH = sourceCanvas.height
  if (srcW < 24 || srcH < 24) return null
  if (!docSession && options?.autoLoad === false) return null

  return serializeInference(async (): Promise<DocAiDetectionResult | null> => {
    try {
      if (!docSession) {
        if (options?.autoLoad === false) return null
        await preloadDocAiModel()
      }
      const session = docSession
      const ort = activeOrt ?? (await getOrtModule())
      if (!session) return null

      const buffers = getReusableBuffers()
      if (!buffers) return null

      const t0 = performance.now()
      buffers.ctx.drawImage(sourceCanvas, 0, 0, INPUT_SIZE, INPUT_SIZE)
      const rgba = buffers.ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data

      const plane = INPUT_SIZE * INPUT_SIZE
      const gOff = plane
      const rOff = plane * 2
      const inv255 = 1 / 255
      for (let i = 0; i < plane; i += 1) {
        const p = i * 4
        // Model expects BGR / 255.0 in NCHW
        buffers.buf[i] = rgba[p + 2] * inv255
        buffers.buf[gOff + i] = rgba[p + 1] * inv255
        buffers.buf[rOff + i] = rgba[p] * inv255
      }

      const readHeatmapTensor = async (tensor: ortTypes.Tensor | undefined): Promise<Float32Array | null> => {
        if (!tensor) return null
        const rawData =
          typeof tensor.getData === 'function' ? await tensor.getData() : tensor.data
        if (!rawData) return null
        return rawData instanceof Float32Array
          ? new Float32Array(rawData)
          : Float32Array.from(rawData as ArrayLike<number>)
      }

      const inputName = session.inputNames[0] || 'img'
      const outputName = session.outputNames[0] || 'heatmap'
      let heatmapCopy: Float32Array | null = null
      let inputTensor: ortTypes.Tensor | undefined = new ort.Tensor('float32', buffers.buf, [
        1,
        3,
        INPUT_SIZE,
        INPUT_SIZE,
      ])
      let hmTensor: ortTypes.Tensor | undefined

      try {
        try {
          const runPromise = session.run({ [inputName]: inputTensor })
          const outputs =
            activeBackend === 'webgpu'
              ? await withTimeout(runPromise, 8000, 'WebGPU inference timeout')
              : await runPromise
          hmTensor = outputs[outputName] ?? Object.values(outputs)[0]
          heatmapCopy = await readHeatmapTensor(hmTensor)
        } catch (err) {
          if (activeBackend !== 'webgpu') {
            throw err
          }
          webgpuDisabled = true
          hmTensor?.dispose?.()
          hmTensor = undefined
          inputTensor?.dispose?.()
          inputTensor = undefined
          try {
            await docSession?.release?.()
          } catch {
            // Ignore teardown failures
          }
          docSession = null
          activeBackend = 'none'

          await preloadDocAiModel()
          const wasmSession = docSession as ortTypes.InferenceSession | null
          if (!wasmSession) return null

          const fbInputName = wasmSession.inputNames[0] || 'img'
          const fbOutputName = wasmSession.outputNames[0] || 'heatmap'
          inputTensor = new ort.Tensor('float32', buffers.buf, [1, 3, INPUT_SIZE, INPUT_SIZE])
          const outputs = await wasmSession.run({ [fbInputName]: inputTensor })
          hmTensor = outputs[fbOutputName] ?? Object.values(outputs)[0]
          heatmapCopy = await readHeatmapTensor(hmTensor)
        }
      } finally {
        inputTensor?.dispose?.()
        hmTensor?.dispose?.()
      }

      if (!heatmapCopy || heatmapCopy.length < 4 * HEATMAP_PLANE) return null

      const corners: Point2D[] = []
      const cornerConfidences: number[] = []
      for (let c = 0; c < 4; c += 1) {
        const extracted = extractCornerFromHeatmap(heatmapCopy, c)
        if (!extracted) return null
        corners.push(extracted.point)
        cornerConfidences.push(extracted.confidence)
      }

      const ordered = orderQuadPoints(corners)
      const geom = validateQuadGeometry(ordered, 30, 150, 0.04, 0.99)
      if (!geom.valid) return null

      const finalQuad =
        options?.snapToEdges !== false ? snapAiQuadToEdges(ordered, sourceCanvas) : ordered

      const srcPts = finalQuad.map((p) => ({ x: p.x * srcW, y: p.y * srcH }))
      const topW = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y)
      const bottomW = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y)
      const leftH = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y)
      const rightH = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y)
      const refW = Math.max(1, Math.max(topW, bottomW))
      const refH = Math.max(1, Math.max(leftH, rightH))
      const aspectRatio = estimateProjectiveAspectRatio(srcPts, srcW, srcH, refW, refH)

      const meanConf =
        (cornerConfidences[0] + cornerConfidences[1] + cornerConfidences[2] + cornerConfidences[3]) /
        4
      const inferenceMs = Number((performance.now() - t0).toFixed(1))

      return {
        quad: finalQuad,
        confidence: Number(Math.min(0.99, Math.max(0.5, meanConf)).toFixed(2)),
        aspectRatio,
        backend: activeBackend,
        inferenceMs,
        cornerConfidences: [
          Number(cornerConfidences[0].toFixed(2)),
          Number(cornerConfidences[1].toFixed(2)),
          Number(cornerConfidences[2].toFixed(2)),
          Number(cornerConfidences[3].toFixed(2)),
        ],
      }
    } catch {
      return null
    }
  })
}

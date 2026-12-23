import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { assertDecodableImageHeader, classifyImageDecodeError } from '../../../core/bitmap-utils'
import { downloadGenericBlob } from '../../../core/download'
import { sanitizeFilename } from '../../../core/filename'
import { validateUniversalImageFile } from '../../../core/file-validator'
import { canUseImageWorker, decodeHeic, decodeImageSource } from '../../../core/image-decoder'
import { assertSafeImageDimensions, clampCanvasDimensions, isPhoneScreen } from '../../../core/limits'
import { formatBytes } from '../../../core/format'
import { getActiveLocale, tr } from '../../../core/locale'
import { ObjectUrlRegistry } from '../../../core/memory'
import { filterMixedSystemJunk } from '../../../core/platform'
import { useAutoTimestamp } from '../../../core/preferences'
import {
  AI_SR_MODELS,
  AiSrAbortedError,
  clearAiModelCache,
  getAiModelCacheStatus,
  runAiSrOnRgba,
  type AiExecutionBackend,
  type AiSrModelId,
  type AiSrProgressInfo,
} from '../../../core/sr/ai-sr-engine'
import { upscaleImagePixels } from '../../../core/sr/image-sr-dsp'
import {
  computeSafeSrImageTarget,
  IMAGE_SR_LEVELS,
  SR_IMAGE_MAX_BYTES_DESKTOP,
  SR_IMAGE_MAX_BYTES_MOBILE,
  type ImageSrLevelId,
  type ImageSrOutputMime,
  type SafeSrImageTarget,
} from '../../../core/sr/image-sr-types'
import { canEncodeWebp } from '../../../core/webp-support'
import type { ImageSrWorkerRequest, ImageSrWorkerResponse } from '../../../workers/image-sr.types'
import {
  DEFAULT_IMAGE_SR_SETTINGS,
  type ImageSrResult,
  type ImageSrSettings,
  type LoadedSrImageInfo,
} from '../types'

const ALPHA_PROBE_EDGE = 512

function formatAiBackendLabel(backend: AiExecutionBackend): string {
  if (backend === 'webgpu') return 'ONNX AI · WebGPU'
  if (backend === 'wasm-mt') return 'ONNX AI · WASM Multi-Thread'
  return 'ONNX AI · WASM'
}

export function mimeToExt(mime: ImageSrOutputMime): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

/** Safari cannot write WebP: pictures with transparency become PNG there, all others JPG. */
function encodableMime(mime: ImageSrOutputMime, hasAlpha: boolean): ImageSrOutputMime {
  if (mime !== 'image/webp' || canEncodeWebp()) return mime
  return hasAlpha ? 'image/png' : 'image/jpeg'
}

/** The factor the output really has, which device limits can push below the chosen one. */
export function effectiveScale(scale: number, target: SafeSrImageTarget | null): number {
  return target?.wasClamped ? Number(target.effectiveScaleX.toFixed(2)) : scale
}

function defaultOutputStem(name: string, level: ImageSrLevelId, scale: number): string {
  const base = name.replace(/\.[^.]+$/, '').trim() || 'image'
  const levelTag = level === 'l1-fast' ? 'L1' : level === 'l2-balanced' ? 'L2-AI' : 'L3-AI'
  return `${base}-sr-${levelTag}-${scale}x`
}

/** Draws the picture and returns its pixels, within the canvas size this device can hold. */
function readPixels(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxEdge = Infinity,
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const fit = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight))
  const { width, height } = clampCanvasDimensions(srcWidth * fit, srcHeight * fit)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas memory is full')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, width, height)
    return { rgba: ctx.getImageData(0, 0, width, height).data, width, height }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

function hasTransparentPixel(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 255) return true
  }
  return false
}

async function encodePixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mime: ImageSrOutputMime,
  quality: number,
): Promise<Blob> {
  const pixels = document.createElement('canvas')
  const flattened = document.createElement('canvas')
  try {
    pixels.width = width
    pixels.height = height
    const ctx = pixels.getContext('2d')
    if (!ctx) throw new Error('Canvas memory is full')
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0)
    let output = pixels
    if (mime === 'image/jpeg' && hasTransparentPixel(rgba)) {
      flattened.width = width
      flattened.height = height
      const flatCtx = flattened.getContext('2d')
      if (!flatCtx) throw new Error('Canvas memory is full')
      flatCtx.fillStyle = '#FFFFFF'
      flatCtx.fillRect(0, 0, width, height)
      flatCtx.drawImage(pixels, 0, 0)
      output = flattened
    }
    const blob = await new Promise<Blob | null>((resolve) => {
      output.toBlob(resolve, mime, mime === 'image/png' ? undefined : quality)
    })
    if (!blob) throw new Error('Canvas memory is full')
    return blob
  } finally {
    for (const canvas of [pixels, flattened]) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}

/** Engine errors carry their own text; only memory problems need the picture classifier. */
function describeEngineError(err: unknown): string {
  if (err instanceof TypeError || !(err instanceof Error) || !err.message) {
    return tr(
      'Model atau engine AI gagal diunduh. Periksa koneksi internet lalu coba lagi.',
      'The AI model or engine could not be downloaded. Check your internet connection and try again.',
    )
  }
  const isMemory = err.name === 'RangeError' || /memory|allocation|\boom\b/i.test(err.message)
  return isMemory ? classifyImageDecodeError(err).message : err.message
}

function describeAiProgress(
  info: AiSrProgressInfo,
  modelLabel: string,
): { percent: number; stageLabel: string } {
  if (info.phase === 'download') {
    return {
      percent: Math.round(5 + info.percent * 0.2),
      stageLabel: info.fromCache
        ? tr(`Memuat model AI dari cache (${modelLabel})…`, `Loading cached AI model (${modelLabel})…`)
        : tr(
            `Mengunduh model AI ${modelLabel} (${info.percent}%)…`,
            `Downloading AI model ${modelLabel} (${info.percent}%)…`,
          ),
    }
  }
  if (info.phase === 'session') {
    const backend = info.backend && formatAiBackendLabel(info.backend)
    return {
      percent: Math.round(25 + info.percent * 0.1),
      stageLabel: backend
        ? tr(`${backend} siap…`, `${backend} ready…`)
        : tr('Menyiapkan engine AI (~6 MB saat pertama)…', 'Preparing the AI engine (~6 MB the first time)…'),
    }
  }
  if (info.phase === 'inference') {
    return {
      percent: Math.round(35 + info.percent * 0.58),
      stageLabel: `${formatAiBackendLabel(info.backend ?? 'wasm-mt')} · Tile ${info.tileIndex ?? 1}/${info.totalTiles ?? 1}`,
    }
  }
  return {
    percent: 95,
    stageLabel: tr('Menyesuaikan resolusi output…', 'Adjusting the final resolution…'),
  }
}

interface Job {
  signal: AbortSignal
  image: LoadedSrImageInfo
  target: SafeSrImageTarget
  settings: ImageSrSettings
  /** Format this browser can really write. */
  mime: ImageSrOutputMime
  onProgress: (percent: number, stageLabel: string) => void
}

interface JobOutput {
  blob: Blob
  width: number
  height: number
  engineLabel: string
  fromCache?: boolean
}

/** Level 1 in a worker. Resolves to null when only the page itself can open this picture. */
function runDspInWorker({ signal, image, target, settings, mime, onProgress }: Job): Promise<JobOutput | null> {
  return new Promise((resolve) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('../../../workers/image-sr.worker.ts', import.meta.url), {
        type: 'module',
      })
    } catch {
      resolve(null)
      return
    }
    const finish = (output: JobOutput | null) => {
      worker.terminate()
      signal.removeEventListener('abort', onAbort)
      resolve(output)
    }
    const onAbort = () => finish(null)
    signal.addEventListener('abort', onAbort)
    worker.onerror = () => finish(null)
    worker.onmessage = (event: MessageEvent<ImageSrWorkerResponse>) => {
      const msg = event.data
      if (msg.type === 'progress') {
        onProgress(msg.percent, msg.stageLabel)
      } else if (msg.type === 'complete') {
        finish({
          blob: new Blob([msg.outputBytes], { type: msg.outputMime }),
          width: msg.outputWidth,
          height: msg.outputHeight,
          engineLabel: 'DSP Worker',
        })
      } else {
        finish(null)
      }
    }
    const request: ImageSrWorkerRequest = {
      type: 'upscale',
      jobId: 'upscale',
      file: image.file,
      locale: getActiveLocale(),
      targetWidth: target.targetWidth,
      targetHeight: target.targetHeight,
      outputMime: mime,
      quality: settings.qualityPercent / 100,
      formatLabel: image.formatLabel,
    }
    worker.postMessage(request)
  })
}

async function runOnPage(job: Job, isPhone: boolean): Promise<JobOutput> {
  const { signal, image, target, settings, mime, onProgress } = job
  const level = IMAGE_SR_LEVELS[settings.level]
  const nextFrame = async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 0))
    if (signal.aborted) throw new AiSrAbortedError()
  }

  onProgress(3, tr('Membuka gambar sumber…', 'Opening the source picture…'))
  await nextFrame()
  let source: ReturnType<typeof readPixels>
  try {
    const decoded = await decodeImageSource(image.file, { formatLabel: image.formatLabel })
    try {
      assertSafeImageDimensions(decoded.width, decoded.height)
      source = readPixels(decoded.source, decoded.width, decoded.height)
    } finally {
      decoded.dispose()
    }
  } catch (err) {
    throw classifyImageDecodeError(err, { formatLabel: image.formatLabel })
  }
  await nextFrame()

  const { width, height } = clampCanvasDimensions(target.targetWidth, target.targetHeight, isPhone)
  let rgba: Uint8ClampedArray | null
  let engineLabel = 'DSP Canvas'
  let fromCache: boolean | undefined
  if (level.modelId) {
    const modelId = level.modelId
    const ai = await runAiSrOnRgba({
      rgba: source.rgba,
      srcWidth: source.width,
      srcHeight: source.height,
      modelId,
      targetWidth: width,
      targetHeight: height,
      isMobile: isPhone,
      signal,
      detailBoost: settings.level === 'l3-ultra' ? 'natural-ultra' : 'balanced',
      onProgress: (info) => {
        const { percent, stageLabel } = describeAiProgress(info, AI_SR_MODELS[modelId].label)
        onProgress(percent, stageLabel)
      },
    })
    rgba = ai.rgba
    engineLabel = formatAiBackendLabel(ai.backend)
    fromCache = ai.fromCache
  } else {
    rgba = upscaleImagePixels(
      source.rgba,
      source.width,
      source.height,
      { targetWidth: width, targetHeight: height },
      { isCancelled: () => signal.aborted },
    )
  }
  if (!rgba) throw new AiSrAbortedError()

  onProgress(97, tr('Menyimpan gambar hasil…', 'Saving the result…'))
  await nextFrame()
  const blob = await encodePixels(rgba, width, height, mime, settings.qualityPercent / 100)
  return { blob, width, height, engineLabel, fromCache }
}

export function useImageUpscaler() {
  const { autoTimestamp } = useAutoTimestamp()
  const [isPhone] = useState(isPhoneScreen)
  const [image, setImage] = useState<LoadedSrImageInfo | null>(null)
  const [settings, setSettings] = useState<ImageSrSettings>(() => {
    const spec = IMAGE_SR_LEVELS[DEFAULT_IMAGE_SR_SETTINGS.level]
    return {
      ...DEFAULT_IMAGE_SR_SETTINGS,
      scale: isPhone ? spec.defaultScaleMobile : spec.defaultScaleDesktop,
    }
  })
  /** What the user typed; empty means the suggested name, which follows the settings. */
  const [typedName, setTypedName] = useState('')
  const [isImporting, setIsImporting] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState<{ percent: number; stageLabel: string } | null>(null)
  const [result, setResult] = useState<ImageSrResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cacheStatus, setCacheStatus] = useState<Record<AiSrModelId, boolean>>({
    'espcn-x3': false,
    'realesr-general-x4v3': false,
  })

  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const jobRef = useRef<AbortController | null>(null)
  const loadSeqRef = useRef(0)
  const isMountedRef = useRef(true)

  const refreshCacheStatus = useCallback(async () => {
    const status = await getAiModelCacheStatus()
    if (isMountedRef.current) {
      setCacheStatus(status)
    }
  }, [])

  const clearModelCache = useCallback(async () => {
    await clearAiModelCache()
    await refreshCacheStatus()
  }, [refreshCacheStatus])

  const cancelUpscale = useCallback(() => {
    jobRef.current?.abort()
    jobRef.current = null
    setIsProcessing(false)
    setProgress(null)
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    void refreshCacheStatus()
    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      loadSeqRef.current += 1
      jobRef.current?.abort()
      registry.revokeAll()
    }
  }, [refreshCacheStatus])

  const loadFiles = useCallback(
    async (incoming: File[]) => {
      const file = filterMixedSystemJunk(incoming)[0]
      if (!file) return

      const loadSeq = loadSeqRef.current + 1
      loadSeqRef.current = loadSeq
      const isStale = () => !isMountedRef.current || loadSeqRef.current !== loadSeq

      cancelUpscale()
      setError(null)
      setIsImporting(true)

      try {
        const validation = await validateUniversalImageFile(file)
        if (isStale()) return
        if (!validation.valid) {
          setError(validation.reason)
          return
        }

        const maxBytes = isPhone ? SR_IMAGE_MAX_BYTES_MOBILE : SR_IMAGE_MAX_BYTES_DESKTOP
        if (file.size > maxBytes) {
          setError(
            tr(
              `File ini ${formatBytes(file.size)}, melebihi batas aman Super Resolution di perangkat ini (${formatBytes(maxBytes)}).`,
              `This file is ${formatBytes(file.size)}, over the safe Super Resolution limit on this device (${formatBytes(maxBytes)}).`,
            ),
          )
          return
        }

        const header = await assertDecodableImageHeader(file)
        const heic = validation.mimeType === 'image/heic' ? await decodeHeic(file, 'image/png') : null
        const workingFile = heic?.file ?? file
        const decoded = await decodeImageSource(workingFile, {
          isHeic: heic !== null,
          formatLabel: validation.formatLabel,
        })
        let hasAlpha: boolean
        try {
          assertSafeImageDimensions(decoded.width, decoded.height)
          const probe = readPixels(decoded.source, decoded.width, decoded.height, ALPHA_PROBE_EDGE)
          hasAlpha = hasTransparentPixel(probe.rgba)
        } finally {
          decoded.dispose()
        }
        if (isStale()) return

        urlRegistryRef.current.revokeAll()
        setResult(null)
        setTypedName('')
        setImage({
          file: workingFile,
          name: file.name || `image.${validation.formatLabel.toLowerCase()}`,
          size: file.size,
          formatLabel: validation.formatLabel,
          sourceMime: workingFile.type || validation.mimeType,
          previewUrl: urlRegistryRef.current.create(workingFile),
          naturalWidth: decoded.width,
          naturalHeight: decoded.height,
          hasAlpha,
          animated: header?.animated ?? false,
          reducedFrom:
            heic && heic.originalWidth * heic.originalHeight > decoded.width * decoded.height
              ? `${heic.originalWidth}×${heic.originalHeight}`
              : null,
          needsMainThreadFallback: decoded.usedHtmlFallback,
        })
      } catch (err) {
        if (!isStale()) setError(classifyImageDecodeError(err).message)
      } finally {
        if (!isStale()) setIsImporting(false)
      }
    },
    [cancelUpscale, isPhone],
  )

  const selectLevel = useCallback(
    (level: ImageSrLevelId) => {
      const spec = IMAGE_SR_LEVELS[level]
      setSettings((prev) =>
        prev.level === level
          ? prev
          : { ...prev, level, scale: isPhone ? spec.defaultScaleMobile : spec.defaultScaleDesktop },
      )
    },
    [isPhone],
  )

  const updateSettings = useCallback((partial: Partial<ImageSrSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }))
  }, [])

  const targetEstimate = useMemo(() => {
    if (!image) return null
    return computeSafeSrImageTarget(
      image.naturalWidth,
      image.naturalHeight,
      settings.scale,
      isPhone,
      settings.level,
    )
  }, [image, isPhone, settings.level, settings.scale])

  const outputMime = encodableMime(settings.outputMime, image?.hasAlpha ?? false)
  const suggestedStem = image
    ? defaultOutputStem(image.name, settings.level, effectiveScale(settings.scale, targetEstimate))
    : 'upscaled'

  const hasStaleResult = Boolean(
    result &&
      (result.settings.level !== settings.level ||
        result.settings.scale !== settings.scale ||
        result.settings.outputMime !== settings.outputMime ||
        (outputMime !== 'image/png' && result.settings.qualityPercent !== settings.qualityPercent)),
  )

  /** Always describes the finished file, whatever the settings on screen say by now. */
  const resultFileName = result
    ? sanitizeFilename(typedName, mimeToExt(result.mime), {
        fallbackBase: result.defaultStem,
        includeTimestamp: autoTimestamp,
        timestampDate: new Date(result.completedAt),
      })
    : ''

  const reset = useCallback(() => {
    loadSeqRef.current += 1
    cancelUpscale()
    urlRegistryRef.current.revokeAll()
    setImage(null)
    setResult(null)
    setError(null)
    setTypedName('')
    setIsImporting(false)
  }, [cancelUpscale])

  const startUpscale = useCallback(async () => {
    if (!image || !targetEstimate || jobRef.current) return

    const controller = new AbortController()
    jobRef.current = controller
    const isCurrent = () => isMountedRef.current && jobRef.current === controller
    const startMs = performance.now()
    const job: Job = {
      signal: controller.signal,
      image,
      target: targetEstimate,
      settings,
      mime: outputMime,
      onProgress: (percent, stageLabel) => {
        if (isCurrent()) setProgress({ percent, stageLabel })
      },
    }
    setError(null)
    setIsProcessing(true)
    setProgress({ percent: 2, stageLabel: tr('Menyiapkan Super Resolution…', 'Preparing Super Resolution…') })

    try {
      const useWorker =
        !IMAGE_SR_LEVELS[settings.level].modelId &&
        canUseImageWorker() &&
        !image.needsMainThreadFallback
      const output =
        (useWorker ? await runDspInWorker(job) : null) ??
        (controller.signal.aborted ? null : await runOnPage(job, isPhone))
      if (!output || !isCurrent()) return

      if (result) urlRegistryRef.current.revoke(result.previewUrl)
      setResult({
        blob: output.blob,
        previewUrl: urlRegistryRef.current.create(output.blob),
        mime: output.blob.type as ImageSrOutputMime,
        inputSize: image.size,
        outputSize: output.blob.size,
        inputWidth: image.naturalWidth,
        inputHeight: image.naturalHeight,
        outputWidth: output.width,
        outputHeight: output.height,
        settings,
        elapsedMs: Math.round(performance.now() - startMs),
        engineLabel: output.engineLabel,
        fromCache: output.fromCache,
        completedAt: Date.now(),
        defaultStem: suggestedStem,
      })
    } catch (err) {
      if (isCurrent()) setError(describeEngineError(err))
    } finally {
      void refreshCacheStatus()
      if (isCurrent()) cancelUpscale()
    }
  }, [
    cancelUpscale,
    image,
    isPhone,
    outputMime,
    refreshCacheStatus,
    result,
    settings,
    suggestedStem,
    targetEstimate,
  ])

  const downloadResult = useCallback(() => {
    if (result) downloadGenericBlob(result.blob, resultFileName)
  }, [result, resultFileName])

  return {
    image,
    settings,
    outputMime,
    typedName,
    setTypedName,
    suggestedStem,
    resultFileName,
    targetEstimate,
    isImporting,
    isProcessing,
    progress,
    result,
    hasStaleResult,
    error,
    isPhone,
    cacheStatus,
    clearModelCache,
    loadFiles,
    selectLevel,
    updateSettings,
    startUpscale,
    cancelUpscale,
    reset,
    downloadResult,
  }
}

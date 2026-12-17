import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { classifyImageDecodeError } from '../../../core/bitmap-utils'
import { downloadGenericBlob } from '../../../core/download'
import { extractBaseName, sanitizeFilename } from '../../../core/filename'
import { validateUniversalImageFile } from '../../../core/file-validator'
import {
  canUseImageWorker,
  decodeHeicSafariSafe,
  decodeImageSource,
} from '../../../core/image-decoder'
import { assertSafeImageDimensions, clampCanvasDimensions } from '../../../core/limits'
import { formatBytes } from '../../../core/format'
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
} from '../../../core/sr/ai-sr-engine'
import { upscaleImagePixels } from '../../../core/sr/image-sr-dsp'
import {
  computeSafeSrImageTarget,
  IMAGE_SR_LEVELS,
  SR_IMAGE_MAX_BYTES_DESKTOP,
  SR_IMAGE_MAX_BYTES_MOBILE,
  type ImageSrLevelId,
  type ImageSrOutputMime,
} from '../../../core/sr/image-sr-types'
import type { ImageSrWorkerRequest, ImageSrWorkerResponse } from '../../../workers/image-sr.types'
import {
  DEFAULT_IMAGE_SR_SETTINGS,
  type ImageSrResult,
  type ImageSrSettings,
  type LoadedSrImageInfo,
} from '../types'

function formatAiBackendLabel(backend: AiExecutionBackend): string {
  if (backend === 'webgpu') return 'ONNX AI · WebGPU'
  if (backend === 'wasm-mt') return 'ONNX AI · WASM Multi-Thread'
  return 'ONNX AI · WASM'
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(max-width: 767px)').matches
}

function createJobId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function mimeToExt(mime: ImageSrOutputMime): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

function defaultOutputStem(name: string, level: ImageSrLevelId, scale: number): string {
  const base = name.replace(/\.[^.]+$/, '').trim() || 'image'
  const levelTag = level === 'l1-fast' ? 'L1' : level === 'l2-balanced' ? 'L2-AI' : 'L3-AI'
  return `${base}-sr-${levelTag}-${scale}x`
}

function compositeWhiteBackgroundInPlace(pixels: Uint8ClampedArray): void {
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3]
    if (a < 255) {
      const alpha = a / 255
      const inv = 1 - alpha
      pixels[i] = Math.round(pixels[i] * alpha + 255 * inv)
      pixels[i + 1] = Math.round(pixels[i + 1] * alpha + 255 * inv)
      pixels[i + 2] = Math.round(pixels[i + 2] * alpha + 255 * inv)
      pixels[i + 3] = 255
    }
  }
}

function renderPixelsToHtmlCanvasBlob(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  outputMime: ImageSrOutputMime,
  quality: number,
): Promise<{ blob: Blob; mime: ImageSrOutputMime }> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const cleanup = () => {
      canvas.width = 0
      canvas.height = 0
    }

    try {
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        cleanup()
        reject(new Error('Konteks 2D Canvas tidak tersedia. Memori tab mungkin penuh.'))
        return
      }

      const working = new Uint8ClampedArray(rgba)
      if (outputMime === 'image/jpeg') {
        compositeWhiteBackgroundInPlace(working)
      }

      ctx.putImageData(new ImageData(working, width, height), 0, 0)
      const q = Math.min(1, Math.max(0.1, quality))

      canvas.toBlob(
        (blob) => {
          if (blob && (outputMime !== 'image/webp' || blob.type === 'image/webp')) {
            cleanup()
            resolve({ blob, mime: outputMime })
            return
          }

          if (outputMime === 'image/webp') {
            try {
              compositeWhiteBackgroundInPlace(working)
              ctx.putImageData(new ImageData(working, width, height), 0, 0)
              canvas.toBlob(
                (fbBlob) => {
                  cleanup()
                  if (!fbBlob) {
                    reject(new Error('Gagal mengekspor gambar hasil dari kanvas browser.'))
                    return
                  }
                  resolve({ blob: fbBlob, mime: 'image/jpeg' })
                },
                'image/jpeg',
                q,
              )
            } catch (fbErr) {
              cleanup()
              reject(fbErr)
            }
            return
          }

          cleanup()
          reject(new Error('Gagal mengekspor gambar hasil dari kanvas browser.'))
        },
        outputMime,
        outputMime === 'image/png' ? undefined : q,
      )
    } catch (err) {
      cleanup()
      reject(err)
    }
  })
}

export function useImageUpscaler() {
  const { autoTimestamp } = useAutoTimestamp()
  const [image, setImage] = useState<LoadedSrImageInfo | null>(null)
  const [settings, setSettings] = useState<ImageSrSettings>(() => {
    const mobile = detectMobileViewport()
    return {
      ...DEFAULT_IMAGE_SR_SETTINGS,
      scale: mobile
        ? IMAGE_SR_LEVELS[DEFAULT_IMAGE_SR_SETTINGS.level].defaultScaleMobile
        : IMAGE_SR_LEVELS[DEFAULT_IMAGE_SR_SETTINGS.level].defaultScaleDesktop,
    }
  })
  const [outputFileName, setOutputFileName] = useState('')
  const [isImporting, setIsImporting] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState<{ percent: number; stageLabel: string } | null>(null)
  const [result, setResult] = useState<ImageSrResult | null>(null)
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(detectMobileViewport)
  const [cacheStatus, setCacheStatus] = useState<Record<AiSrModelId, boolean>>({
    'espcn-x3': false,
    'realesr-general-x4v3': false,
  })

  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const sourcePreviewUrlRef = useRef<string | null>(null)
  const resultPreviewUrlRef = useRef<string | null>(null)
  const workerRef = useRef<Worker | null>(null)
  const aiAbortRef = useRef<AbortController | null>(null)
  const activeJobIdRef = useRef<string | null>(null)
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

  const terminateWorker = useCallback(() => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort()
      aiAbortRef.current = null
    }
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
    activeJobIdRef.current = null
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    const mediaQuery = window.matchMedia('(max-width: 767px)')
    const onMediaChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches)
    mediaQuery.addEventListener('change', onMediaChange)
    void refreshCacheStatus()

    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      loadSeqRef.current += 1
      mediaQuery.removeEventListener('change', onMediaChange)
      terminateWorker()
      sourcePreviewUrlRef.current = null
      resultPreviewUrlRef.current = null
      registry.revokeAll()
    }
  }, [refreshCacheStatus, terminateWorker])

  const loadFiles = useCallback(
    async (incoming: File[]) => {
      const cleaned = filterMixedSystemJunk(incoming)
      const file = cleaned[0]
      if (!file) return

      const loadSeq = loadSeqRef.current + 1
      loadSeqRef.current = loadSeq

      terminateWorker()
      setIsProcessing(false)
      setProgress(null)
      setError(null)
      setIsImporting(true)

      try {
        const validation = await validateUniversalImageFile(file)
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return
        if (!validation.valid) {
          setError(validation.reason)
          return
        }

        const maxBytes = isMobileViewport ? SR_IMAGE_MAX_BYTES_MOBILE : SR_IMAGE_MAX_BYTES_DESKTOP
        if (file.size > maxBytes) {
          setError(
            `Ukuran file (${formatBytes(file.size)}) melebihi batas aman Super Resolution ${
              isMobileViewport ? '12 MB di perangkat mobile' : '25 MB di desktop'
            } agar memori browser tidak crash.`,
          )
          return
        }

        let workingFile: File = file
        let workingMime: string = validation.mimeType
        if (validation.mimeType === 'image/heic') {
          workingFile = await decodeHeicSafariSafe(file, 'image/png', 0.95)
          workingMime = workingFile.type || 'image/png'
        }
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return

        const decoded = await decodeImageSource(workingFile, {
          isHeic: validation.mimeType === 'image/heic',
          formatLabel: validation.formatLabel,
        })

        let width: number
        let height: number
        const usedFallback = decoded.usedHtmlFallback || !canUseImageWorker()
        try {
          width = decoded.width
          height = decoded.height
          assertSafeImageDimensions(width, height)
        } finally {
          decoded.dispose()
        }

        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return

        if (resultPreviewUrlRef.current) {
          urlRegistryRef.current.revoke(resultPreviewUrlRef.current)
          resultPreviewUrlRef.current = null
        }
        setResult(null)
        setSettingsDirty(false)

        if (sourcePreviewUrlRef.current) {
          urlRegistryRef.current.revoke(sourcePreviewUrlRef.current)
        }
        const previewUrl = urlRegistryRef.current.create(workingFile)
        sourcePreviewUrlRef.current = previewUrl

        const hasAlpha =
          workingMime === 'image/png' ||
          workingMime === 'image/webp' ||
          workingMime === 'image/gif' ||
          workingMime === 'image/avif'

        const loaded: LoadedSrImageInfo = {
          file: workingFile,
          name: file.name || `image.${validation.formatLabel.toLowerCase()}`,
          size: file.size,
          formatLabel: validation.formatLabel,
          sourceMime: workingMime,
          previewUrl,
          naturalWidth: width,
          naturalHeight: height,
          hasAlpha,
          needsMainThreadFallback: usedFallback,
        }

        setImage(loaded)
        const ext = mimeToExt(settings.outputMime)
        setOutputFileName(
          sanitizeFilename(
            defaultOutputStem(loaded.name, settings.level, settings.scale),
            ext,
            { fallbackBase: 'junsr-image' },
          ),
        )
      } catch (err) {
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return
        const classified = classifyImageDecodeError(err)
        setError(classified.message)
      } finally {
        if (isMountedRef.current && loadSeqRef.current === loadSeq) {
          setIsImporting(false)
        }
      }
    },
    [isMobileViewport, settings.level, settings.outputMime, settings.scale, terminateWorker],
  )

  const selectLevel = useCallback(
    (level: ImageSrLevelId) => {
      const spec = IMAGE_SR_LEVELS[level]
      const nextScale = isMobileViewport ? spec.defaultScaleMobile : spec.defaultScaleDesktop
      if (result) setSettingsDirty(true)
      setSettings((prev) => {
        const updated = { ...prev, level, scale: nextScale }
        if (image) {
          const ext = mimeToExt(updated.outputMime)
          setOutputFileName(
            sanitizeFilename(defaultOutputStem(image.name, level, nextScale), ext, {
              fallbackBase: 'junsr-image',
            }),
          )
        }
        return updated
      })
    },
    [image, isMobileViewport, result],
  )

  const updateSettings = useCallback(
    (partial: Partial<ImageSrSettings>) => {
      if (result) setSettingsDirty(true)
      setSettings((prev) => {
        const next = { ...prev, ...partial }
        if (image && (partial.scale !== undefined || partial.outputMime !== undefined)) {
          const ext = mimeToExt(next.outputMime)
          setOutputFileName(
            sanitizeFilename(defaultOutputStem(image.name, next.level, next.scale), ext, {
              fallbackBase: 'junsr-image',
            }),
          )
        }
        return next
      })
    },
    [image, result],
  )

  const targetEstimate = useMemo(() => {
    if (!image) return null
    return computeSafeSrImageTarget(
      image.naturalWidth,
      image.naturalHeight,
      settings.scale,
      isMobileViewport,
    )
  }, [image, isMobileViewport, settings.scale])

  const cancelUpscale = useCallback(() => {
    if (!isProcessing) return
    if (workerRef.current && activeJobIdRef.current) {
      const cancelMsg: ImageSrWorkerRequest = { type: 'cancel', jobId: activeJobIdRef.current }
      workerRef.current.postMessage(cancelMsg)
    }
    terminateWorker()
    setIsProcessing(false)
    setProgress(null)
  }, [isProcessing, terminateWorker])

  const reset = useCallback(() => {
    loadSeqRef.current += 1
    terminateWorker()
    sourcePreviewUrlRef.current = null
    resultPreviewUrlRef.current = null
    urlRegistryRef.current.revokeAll()
    setImage(null)
    setResult(null)
    setSettingsDirty(false)
    setError(null)
    setOutputFileName('')
    setIsImporting(false)
    setIsProcessing(false)
    setProgress(null)
  }, [terminateWorker])

  const runMainThreadUpscale = useCallback(
    async (
      jobId: string,
      loaded: LoadedSrImageInfo,
      targetWidth: number,
      targetHeight: number,
      currentSettings: ImageSrSettings,
    ) => {
      const startMs = performance.now()
      try {
        setProgress({ percent: 3, stageLabel: 'Mendekode gambar sumber…' })
        await new Promise((resolve) => window.setTimeout(resolve, 0))
        if (!isMountedRef.current || activeJobIdRef.current !== jobId) return

        const decoded = await decodeImageSource(loaded.file, { formatLabel: loaded.formatLabel })
        let srcPixels: Uint8ClampedArray | null = null
        const srcW = decoded.width
        const srcH = decoded.height
        try {
          assertSafeImageDimensions(srcW, srcH)
          const srcCanvas = document.createElement('canvas')
          srcCanvas.width = srcW
          srcCanvas.height = srcH
          try {
            const ctx = srcCanvas.getContext('2d', { willReadFrequently: true })
            if (!ctx) throw new Error('Konteks 2D Canvas sumber tidak tersedia.')
            ctx.drawImage(decoded.source, 0, 0, srcW, srcH)
            srcPixels = ctx.getImageData(0, 0, srcW, srcH).data
          } finally {
            srcCanvas.width = 0
            srcCanvas.height = 0
          }
        } finally {
          decoded.dispose()
        }

        if (!srcPixels || !isMountedRef.current || activeJobIdRef.current !== jobId) return

        const safeDim = clampCanvasDimensions(targetWidth, targetHeight, isMobileViewport)
        const dstW = safeDim.width
        const dstH = safeDim.height

        setProgress({ percent: 8, stageLabel: 'Memulai Super Resolution lokal…' })
        await new Promise((resolve) => window.setTimeout(resolve, 0))
        if (!isMountedRef.current || activeJobIdRef.current !== jobId) return

        const outputPixels = upscaleImagePixels(
          srcPixels,
          srcW,
          srcH,
          { level: currentSettings.level, targetWidth: dstW, targetHeight: dstH },
          {
            isCancelled: () => !isMountedRef.current || activeJobIdRef.current !== jobId,
          },
        )
        srcPixels = null
        if (!outputPixels || !isMountedRef.current || activeJobIdRef.current !== jobId) return

        setProgress({ percent: 96, stageLabel: 'Mengkodekan gambar hasil…' })
        const encoded = await renderPixelsToHtmlCanvasBlob(
          outputPixels,
          dstW,
          dstH,
          currentSettings.outputMime,
          currentSettings.qualityPercent / 100,
        )

        if (!isMountedRef.current || activeJobIdRef.current !== jobId) return

        if (resultPreviewUrlRef.current) {
          urlRegistryRef.current.revoke(resultPreviewUrlRef.current)
        }
        const previewUrl = urlRegistryRef.current.create(encoded.blob)
        resultPreviewUrlRef.current = previewUrl

        const ext = mimeToExt(encoded.mime)
        const completedAt = Date.now()
        const fallbackBase = defaultOutputStem(
          loaded.name,
          currentSettings.level,
          currentSettings.scale,
        )
        const safeName = sanitizeFilename(outputFileName, ext, {
          fallbackBase,
          includeTimestamp: autoTimestamp,
          timestampDate: new Date(completedAt),
        })

        setResult({
          blob: encoded.blob,
          previewUrl,
          fileName: safeName,
          mime: encoded.mime,
          inputSize: loaded.size,
          outputSize: encoded.blob.size,
          inputWidth: loaded.naturalWidth,
          inputHeight: loaded.naturalHeight,
          outputWidth: dstW,
          outputHeight: dstH,
          level: currentSettings.level,
          elapsedMs: Math.round(performance.now() - startMs),
          engineLabel: 'DSP Canvas',
          completedAt,
        })
      } catch (err) {
        if (isMountedRef.current && activeJobIdRef.current === jobId) {
          setError(classifyImageDecodeError(err, { formatLabel: loaded.formatLabel }).message)
        }
      } finally {
        if (isMountedRef.current && activeJobIdRef.current === jobId) {
          activeJobIdRef.current = null
          setIsProcessing(false)
          setProgress(null)
        }
      }
    },
    [autoTimestamp, isMobileViewport, outputFileName],
  )

  const runAiUpscale = useCallback(
    async (
      jobId: string,
      loaded: LoadedSrImageInfo,
      targetWidth: number,
      targetHeight: number,
      currentSettings: ImageSrSettings,
    ) => {
      const startMs = performance.now()
      const abortController = new AbortController()
      aiAbortRef.current = abortController
      const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en'
      const levelSpec = IMAGE_SR_LEVELS[currentSettings.level]
      const modelId = levelSpec.modelId ?? 'espcn-x3'
      const modelSpec = AI_SR_MODELS[modelId]

      try {
        setProgress({
          percent: 3,
          stageLabel: isEn ? 'Decoding source image…' : 'Mendekode gambar sumber…',
        })
        await new Promise((resolve) => window.setTimeout(resolve, 0))
        if (abortController.signal.aborted || !isMountedRef.current || activeJobIdRef.current !== jobId) {
          return
        }

        const decoded = await decodeImageSource(loaded.file, { formatLabel: loaded.formatLabel })
        let srcPixels: Uint8ClampedArray | null = null
        const srcW = decoded.width
        const srcH = decoded.height
        try {
          assertSafeImageDimensions(srcW, srcH)
          const srcCanvas = document.createElement('canvas')
          srcCanvas.width = srcW
          srcCanvas.height = srcH
          try {
            const ctx = srcCanvas.getContext('2d', { willReadFrequently: true })
            if (!ctx) throw new Error('Konteks 2D Canvas sumber tidak tersedia.')
            ctx.drawImage(decoded.source, 0, 0, srcW, srcH)
            srcPixels = ctx.getImageData(0, 0, srcW, srcH).data
          } finally {
            srcCanvas.width = 0
            srcCanvas.height = 0
          }
        } finally {
          decoded.dispose()
        }

        if (!srcPixels || abortController.signal.aborted || !isMountedRef.current || activeJobIdRef.current !== jobId) {
          return
        }

        const safeDim = clampCanvasDimensions(targetWidth, targetHeight, isMobileViewport)
        const dstW = safeDim.width
        const dstH = safeDim.height

        const aiResult = await runAiSrOnRgba({
          rgba: srcPixels,
          srcWidth: srcW,
          srcHeight: srcH,
          modelId,
          targetWidth: dstW,
          targetHeight: dstH,
          isMobile: isMobileViewport,
          signal: abortController.signal,
          detailBoost: currentSettings.level === 'l3-ultra' ? 'natural-ultra' : 'balanced',
          onProgress: (info) => {
            if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
            if (info.phase === 'download') {
              const pct = Math.round(5 + info.percent * 0.2)
              setProgress({
                percent: pct,
                stageLabel: info.fromCache
                  ? isEn
                    ? `Loading cached AI model (${modelSpec.label})…`
                    : `Memuat model AI dari cache (${modelSpec.label})…`
                  : isEn
                    ? `Downloading AI model ${modelSpec.label} (${info.percent}%)…`
                    : `Mengunduh model AI ${modelSpec.label} (${info.percent}%)…`,
              })
              return
            }
            if (info.phase === 'session') {
              const pct = Math.round(25 + info.percent * 0.1)
              setProgress({
                percent: pct,
                stageLabel: info.backend
                  ? `${formatAiBackendLabel(info.backend)} siap…`
                  : isEn
                    ? 'Initializing ONNX Web runtime…'
                    : 'Menyiapkan runtime ONNX AI…',
              })
              return
            }
            if (info.phase === 'inference') {
              const pct = Math.round(35 + info.percent * 0.58)
              const backendText = formatAiBackendLabel(info.backend ?? 'wasm-mt')
              setProgress({
                percent: pct,
                stageLabel: `${backendText} · Tile ${info.tileIndex ?? 1}/${info.totalTiles ?? 1}`,
              })
              return
            }
            setProgress({
              percent: 95,
              stageLabel: isEn ? 'Adjusting final resolution…' : 'Menyesuaikan resolusi output…',
            })
          },
        })
        srcPixels = null

        void refreshCacheStatus()
        if (abortController.signal.aborted || !isMountedRef.current || activeJobIdRef.current !== jobId) {
          return
        }

        setProgress({
          percent: 97,
          stageLabel: isEn ? 'Encoding output image…' : 'Mengkodekan gambar hasil…',
        })
        const encoded = await renderPixelsToHtmlCanvasBlob(
          aiResult.rgba,
          dstW,
          dstH,
          currentSettings.outputMime,
          currentSettings.qualityPercent / 100,
        )

        if (abortController.signal.aborted || !isMountedRef.current || activeJobIdRef.current !== jobId) {
          return
        }

        if (resultPreviewUrlRef.current) {
          urlRegistryRef.current.revoke(resultPreviewUrlRef.current)
        }
        const previewUrl = urlRegistryRef.current.create(encoded.blob)
        resultPreviewUrlRef.current = previewUrl

        const ext = mimeToExt(encoded.mime)
        const completedAt = Date.now()
        const fallbackBase = defaultOutputStem(
          loaded.name,
          currentSettings.level,
          currentSettings.scale,
        )
        const safeName = sanitizeFilename(outputFileName, ext, {
          fallbackBase,
          includeTimestamp: autoTimestamp,
          timestampDate: new Date(completedAt),
        })

        setResult({
          blob: encoded.blob,
          previewUrl,
          fileName: safeName,
          mime: encoded.mime,
          inputSize: loaded.size,
          outputSize: encoded.blob.size,
          inputWidth: loaded.naturalWidth,
          inputHeight: loaded.naturalHeight,
          outputWidth: dstW,
          outputHeight: dstH,
          level: currentSettings.level,
          elapsedMs: Math.round(performance.now() - startMs),
          engineLabel: formatAiBackendLabel(aiResult.backend),
          fromCache: aiResult.fromCache,
          completedAt,
        })
      } catch (err) {
        if (
          err instanceof AiSrAbortedError ||
          (err instanceof Error && err.name === 'AbortError') ||
          abortController.signal.aborted
        ) {
          return
        }
        if (isMountedRef.current && activeJobIdRef.current === jobId) {
          setError(classifyImageDecodeError(err, { formatLabel: loaded.formatLabel }).message)
        }
      } finally {
        if (aiAbortRef.current === abortController) {
          aiAbortRef.current = null
        }
        if (isMountedRef.current && activeJobIdRef.current === jobId) {
          activeJobIdRef.current = null
          setIsProcessing(false)
          setProgress(null)
        }
      }
    },
    [autoTimestamp, isMobileViewport, outputFileName, refreshCacheStatus],
  )

  const startUpscale = useCallback(() => {
    if (!image || !targetEstimate || isProcessing) return

    terminateWorker()
    setError(null)
    setSettingsDirty(false)
    setIsProcessing(true)

    if (resultPreviewUrlRef.current) {
      urlRegistryRef.current.revoke(resultPreviewUrlRef.current)
      resultPreviewUrlRef.current = null
    }
    setResult(null)

    const jobId = createJobId()
    activeJobIdRef.current = jobId
    const { targetWidth, targetHeight } = targetEstimate
    const levelSpec = IMAGE_SR_LEVELS[settings.level]

    if (levelSpec.engineKind === 'ai') {
      const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en'
      setProgress({
        percent: 2,
        stageLabel: isEn ? 'Preparing client-side AI runtime…' : 'Menyiapkan runtime AI client-side…',
      })
      void runAiUpscale(jobId, image, targetWidth, targetHeight, settings)
      return
    }

    setProgress({ percent: 2, stageLabel: 'Menyiapkan worker Super Resolution…' })

    if (!canUseImageWorker() || image.needsMainThreadFallback) {
      void runMainThreadUpscale(jobId, image, targetWidth, targetHeight, settings)
      return
    }

    let worker: Worker
    try {
      worker = new Worker(new URL('../../../workers/image-sr.worker.ts', import.meta.url), {
        type: 'module',
      })
    } catch {
      void runMainThreadUpscale(jobId, image, targetWidth, targetHeight, settings)
      return
    }

    workerRef.current = worker

    worker.onmessage = (event: MessageEvent<ImageSrWorkerResponse>) => {
      if (!isMountedRef.current) return
      const msg = event.data
      if (msg.jobId !== activeJobIdRef.current) return

      if (msg.type === 'progress') {
        setProgress({ percent: msg.percent, stageLabel: msg.stageLabel })
        return
      }

      if (msg.type === 'complete') {
        const blob = new Blob([msg.outputBytes], { type: msg.outputMime })
        if (resultPreviewUrlRef.current) {
          urlRegistryRef.current.revoke(resultPreviewUrlRef.current)
        }
        const previewUrl = urlRegistryRef.current.create(blob)
        resultPreviewUrlRef.current = previewUrl

        const ext = mimeToExt(msg.outputMime)
        const completedAt = Date.now()
        const fallbackBase = defaultOutputStem(image.name, settings.level, settings.scale)
        const safeName = sanitizeFilename(outputFileName, ext, {
          fallbackBase,
          includeTimestamp: autoTimestamp,
          timestampDate: new Date(completedAt),
        })

        setResult({
          blob,
          previewUrl,
          fileName: safeName,
          mime: msg.outputMime,
          inputSize: image.size,
          outputSize: blob.size,
          inputWidth: image.naturalWidth,
          inputHeight: image.naturalHeight,
          outputWidth: msg.outputWidth,
          outputHeight: msg.outputHeight,
          level: settings.level,
          elapsedMs: msg.elapsedMs,
          engineLabel: 'DSP Worker',
          completedAt,
        })

        setIsProcessing(false)
        setProgress(null)
        terminateWorker()
        return
      }

      if (msg.type === 'cancelled') {
        setIsProcessing(false)
        setProgress(null)
        terminateWorker()
        return
      }

      if (msg.type === 'error') {
        terminateWorker()
        // Fallback transparently to main-thread decoder if worker createImageBitmap/OffscreenCanvas fails
        activeJobIdRef.current = jobId
        void runMainThreadUpscale(jobId, image, targetWidth, targetHeight, settings)
      }
    }

    worker.onerror = () => {
      if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
      terminateWorker()
      activeJobIdRef.current = jobId
      void runMainThreadUpscale(jobId, image, targetWidth, targetHeight, settings)
    }

    const request: ImageSrWorkerRequest = {
      type: 'upscale',
      jobId,
      file: image.file,
      level: settings.level,
      targetWidth,
      targetHeight,
      outputMime: settings.outputMime,
      quality: settings.qualityPercent / 100,
      formatLabel: image.formatLabel,
    }
    worker.postMessage(request)
  }, [
    autoTimestamp,
    image,
    isProcessing,
    outputFileName,
    runAiUpscale,
    runMainThreadUpscale,
    settings,
    targetEstimate,
    terminateWorker,
  ])

  const downloadResult = useCallback(() => {
    if (!result) return
    const ext = mimeToExt(result.mime)
    const fallbackBase = image
      ? defaultOutputStem(image.name, result.level, settings.scale)
      : extractBaseName(result.fileName, ext) || 'upscaled'
    const safeName = sanitizeFilename(
      outputFileName || extractBaseName(result.fileName, ext),
      ext,
      {
        fallbackBase,
        includeTimestamp: autoTimestamp,
        timestampDate: new Date(result.completedAt),
      },
    )
    downloadGenericBlob(result.blob, safeName)
  }, [autoTimestamp, image, outputFileName, result, settings.scale])

  return {
    image,
    settings,
    outputFileName,
    setOutputFileName,
    targetEstimate,
    isImporting,
    isProcessing,
    progress,
    result,
    hasStaleResult: Boolean(result && settingsDirty),
    error,
    isMobileViewport,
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

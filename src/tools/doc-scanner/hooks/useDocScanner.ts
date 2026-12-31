import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  clearDocAiCache,
  detectDocumentQuadWithAi,
  getDocAiBackend,
  getDocAiCacheStatus,
  isDocAiSessionReady,
  preloadDocAiModel,
  type DocAiBackend,
} from '../../../core/doc-scanner/ai-doc-engine'
import {
  exportDocPageAsImage,
  exportDocPagesAsPdf,
  exportDocPagesAsZip,
  canvasToImageBlob,
  type DocExportFormat,
} from '../../../core/doc-scanner/export'
import {
  applyDocumentFilter,
  computeDocumentPerceptualHashes,
  defaultDocQuad,
  detectDocumentQuad,
  fullFrameQuad,
  hammingDistanceHex64,
  orderQuadPoints,
  QuadStabilityTracker,
  refineQuadHighRes,
  resolveDocumentAspectRatio,
  warpPerspectiveDocumentWithMeta,
  type DocFilterId,
  type DocPaperSizePreset,
  type DocQuad,
  type StandardPaperSizeId,
} from '../../../core/doc-scanner/vision'
import { safeCreateImageBitmap } from '../../../core/bitmap-utils'
import { canShareBlobFile, downloadGenericBlob, shareBlobFile } from '../../../core/download'
import { validateUniversalImageFile } from '../../../core/file-validator'
import { toFile } from '../../../core/handoff'
import { decodeHeicSafariSafe, decodeImageSource } from '../../../core/image-decoder'
import { clampCanvasDimensions, isPhoneScreen } from '../../../core/limits'
import { tr } from '../../../core/locale'
import { ObjectUrlRegistry } from '../../../core/memory'
import { filterMixedSystemJunk } from '../../../core/platform'
import { extractBaseName, withNameSuffix } from '../../../core/filename'
import { useAutoTimestamp, useT } from '../../../core/preferences'
import { useSuggestedName } from '../../../core/useSuggestedName'
import type {
  CameraStatus,
  DocCaptureMode,
  DocExportImageFormat,
  DuplicatePageAlert,
  PendingCropDraft,
  ScannedDocPage,
} from '../types'

const DUPLICATE_HAMMING_THRESHOLD = 10

function isPerceptualDuplicate(
  a: Pick<ScannedDocPage, 'perceptualHash' | 'perceptualHashRotated'>,
  b: Pick<ScannedDocPage, 'perceptualHash' | 'perceptualHashRotated'>,
): boolean {
  if (hammingDistanceHex64(a.perceptualHash, b.perceptualHash) <= DUPLICATE_HAMMING_THRESHOLD) {
    return true
  }
  if (
    a.perceptualHashRotated &&
    hammingDistanceHex64(a.perceptualHashRotated, b.perceptualHash) <= DUPLICATE_HAMMING_THRESHOLD
  ) {
    return true
  }
  if (
    b.perceptualHashRotated &&
    hammingDistanceHex64(a.perceptualHash, b.perceptualHashRotated) <= DUPLICATE_HAMMING_THRESHOLD
  ) {
    return true
  }
  return false
}

function createPageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

async function decodeBlobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  const isMobile = isPhoneScreen()

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await safeCreateImageBitmap(blob)
      let canvas: HTMLCanvasElement | null = null
      try {
        const clamped = clampCanvasDimensions(bitmap.width, bitmap.height, isMobile)
        canvas = document.createElement('canvas')
        canvas.width = clamped.width
        canvas.height = clamped.height
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) {
          throw new Error(tr('Memori browser tidak cukup.', 'Not enough browser memory.'))
        }
        // Transparent parts would otherwise turn into solid black
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, clamped.width, clamped.height)
        ctx.drawImage(bitmap, 0, 0, clamped.width, clamped.height)
        const ready = canvas
        canvas = null
        return ready
      } finally {
        if (canvas) {
          canvas.width = 0
          canvas.height = 0
        }
        bitmap.close()
      }
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const decoded = await decodeImageSource(blob)
  let canvas: HTMLCanvasElement | null = null
  try {
    const clamped = clampCanvasDimensions(decoded.width, decoded.height, isMobile)
    canvas = document.createElement('canvas')
    canvas.width = clamped.width
    canvas.height = clamped.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      throw new Error(tr('Memori browser tidak cukup.', 'Not enough browser memory.'))
    }
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, clamped.width, clamped.height)
    ctx.drawImage(decoded.source, 0, 0, clamped.width, clamped.height)
    const ready = canvas
    canvas = null
    return ready
  } finally {
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
    decoded.dispose()
  }
}

async function renderProcessedPageBlob(
  originalBlob: Blob,
  quad: DocQuad,
  rotation: 0 | 90 | 180 | 270,
  filter: DocFilterId,
  paperSizePreset: DocPaperSizePreset = 'auto',
  refineQuad: boolean = false,
): Promise<{
  quad: DocQuad
  renderedBlob: Blob
  width: number
  height: number
  perceptualHash: string
  perceptualHashRotated: string
  matchedPaperSize: StandardPaperSizeId | null
  fineDeskewAngleDeg: number
}> {
  const srcCanvas = await decodeBlobToCanvas(originalBlob)
  let warpedCanvas: HTMLCanvasElement | null = null
  let filteredCanvas: HTMLCanvasElement | null = null
  try {
    const isMobile = isPhoneScreen()
    // Auto-capture warps with the lagging 256 px live quad: re-fit it on the full-res frame first
    const finalQuad = refineQuad ? refineQuadHighRes(orderQuadPoints(quad), srcCanvas) : quad
    // ~A4 at 300 dpi on desktop / ~240 dpi on mobile; output never exceeds the page's native pixels
    const warped = warpPerspectiveDocumentWithMeta(srcCanvas, finalQuad, {
      rotationDeg: rotation,
      maxLongEdge: isMobile ? 2800 : 3508,
      paperSizePreset,
      fineDeskew: true,
    })
    warpedCanvas = warped.canvas
    const hashes = computeDocumentPerceptualHashes(warpedCanvas)
    filteredCanvas = applyDocumentFilter(warpedCanvas, filter, paperSizePreset === 'id-card')
    const mime = filter === 'bw' ? 'image/png' : 'image/jpeg'
    // 0.92 keeps JPEG ringing off thin glyph edges
    const renderedBlob = await canvasToImageBlob(filteredCanvas, mime, 0.92)
    return {
      quad: finalQuad,
      renderedBlob,
      width: filteredCanvas.width,
      height: filteredCanvas.height,
      perceptualHash: hashes.hash,
      perceptualHashRotated: hashes.hashRotated180,
      matchedPaperSize: warped.matchedPaperSize,
      fineDeskewAngleDeg: warped.fineDeskewAngleDeg,
    }
  } finally {
    srcCanvas.width = 0
    srcCanvas.height = 0
    if (warpedCanvas) {
      warpedCanvas.width = 0
      warpedCanvas.height = 0
    }
    if (filteredCanvas) {
      filteredCanvas.width = 0
      filteredCanvas.height = 0
    }
  }
}

async function detectQuadOnBlob(
  blob: Blob,
  useAi: boolean = false,
): Promise<{
  quad: DocQuad
  confidence: number
  width: number
  height: number
  detectionEngine: 'ai' | 'cv'
  detectedPaperSize: StandardPaperSizeId | null
}> {
  const canvas = await decodeBlobToCanvas(blob)
  try {
    if (useAi) {
      const aiRes = await detectDocumentQuadWithAi(canvas, {
        snapToEdges: true,
        autoLoad: true,
      })
      if (aiRes) {
        return {
          quad: refineQuadHighRes(orderQuadPoints(aiRes.quad), canvas, false),
          confidence: aiRes.confidence,
          width: canvas.width,
          height: canvas.height,
          detectionEngine: 'ai',
          detectedPaperSize: resolveDocumentAspectRatio(aiRes.aspectRatio, 'auto').matchedPaperSize,
        }
      }
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      return {
        quad: defaultDocQuad(),
        confidence: 0,
        width: canvas.width,
        height: canvas.height,
        detectionEngine: 'cv',
        detectedPaperSize: null,
      }
    }
    const maxSample = 280
    const scale = Math.min(1, maxSample / Math.max(canvas.width, canvas.height))
    const sw = Math.max(24, Math.round(canvas.width * scale))
    const sh = Math.max(24, Math.round(canvas.height * scale))
    const sampleCanvas = document.createElement('canvas')
    sampleCanvas.width = sw
    sampleCanvas.height = sh
    try {
      const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })
      if (!sCtx) {
        return {
          quad: defaultDocQuad(),
          confidence: 0,
          width: canvas.width,
          height: canvas.height,
          detectionEngine: 'cv',
          detectedPaperSize: null,
        }
      }
      sCtx.drawImage(canvas, 0, 0, sw, sh)
      const rgba = sCtx.getImageData(0, 0, sw, sh).data
      const detection = detectDocumentQuad(rgba, sw, sh)
      return {
        quad: detection.quad ? refineQuadHighRes(orderQuadPoints(detection.quad), canvas) : fullFrameQuad(),
        confidence: detection.confidence,
        width: canvas.width,
        height: canvas.height,
        detectionEngine: 'cv',
        detectedPaperSize: null,
      }
    } finally {
      sampleCanvas.width = 0
      sampleCanvas.height = 0
    }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

export function useDocScanner() {
  const { pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const [captureMode, setCaptureModeState] = useState<DocCaptureMode>('auto')
  const [defaultFilter, setDefaultFilter] = useState<DocFilterId>('magic')
  const [paperSizePreset, setPaperSizePresetState] = useState<DocPaperSizePreset>('auto')
  const paperSizePresetRef = useRef<DocPaperSizePreset>('auto')

  const [aiEnabled, setAiEnabledState] = useState<boolean>(true)
  const aiEnabledRef = useRef<boolean>(true)
  const [aiStatus, setAiStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(() =>
    isDocAiSessionReady() ? 'ready' : 'idle',
  )
  const [aiCached, setAiCached] = useState<boolean>(false)
  const [aiBackend, setAiBackend] = useState<DocAiBackend>(() => getDocAiBackend())
  const [aiDownloadProgress, setAiDownloadProgress] = useState<number>(() =>
    isDocAiSessionReady() ? 1 : 0,
  )
  const [activeDetectionEngine, setActiveDetectionEngine] = useState<'ai' | 'cv'>('cv')
  const [lastCompletedAt, setLastCompletedAt] = useState<number | null>(null)

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle')
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [liveQuad, setLiveQuad] = useState<DocQuad | null>(null)
  const [autoStabilityProgress, setAutoStabilityProgress] = useState(0)
  const [autoCooldownRemainingMs, setAutoCooldownRemainingMs] = useState(0)
  const [autoCaptureFlash, setAutoCaptureFlash] = useState(false)
  const [isLowLight, setIsLowLight] = useState(false)

  const [pages, setPages] = useState<ScannedDocPage[]>([])
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null)
  const [pendingCrop, setPendingCrop] = useState<PendingCropDraft | null>(null)
  const [duplicateAlert, setDuplicateAlert] = useState<DuplicatePageAlert | null>(null)

  // An imported first photo names the document; camera shots have no name of their own
  const sourceBase = extractBaseName(pages[0]?.sourceFileName ?? '')
  const defaultBaseName = sourceBase ? withNameSuffix(sourceBase, 'scan') : pick('scan-dokumen', 'scanned-document')
  const { name: outputBaseName, setName: setOutputBaseName, resetName } = useSuggestedName(defaultBaseName)
  const [zipImageFormat, setZipImageFormat] = useState<DocExportImageFormat>('jpg')
  const [isBusy, setIsBusy] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const videoElRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const draftUrlRef = useRef<string | null>(null)
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const liveAiCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const stabilityTrackerRef = useRef(new QuadStabilityTracker())
  const pagesRef = useRef<ScannedDocPage[]>([])
  const flashTimerRef = useRef<number | null>(null)
  const cameraRequestIdRef = useRef(0)
  const captureLockRef = useRef(false)
  const aiInFlightRef = useRef(false)
  const lastAiTickRef = useRef(0)
  const lastAiResultRef = useRef<{ atMs: number; quad: DocQuad; confidence: number } | null>(null)
  const lastDetectionEngineRef = useRef<'ai' | 'cv'>('cv')
  const isMountedRef = useRef(true)

  const syncAiReadyState = useCallback((backend: DocAiBackend) => {
    if (!isMountedRef.current) return
    setAiStatus('ready')
    void getDocAiCacheStatus().then((cached) => {
      if (isMountedRef.current) setAiCached(cached)
    })
    setAiBackend(backend)
    setAiDownloadProgress(1)
  }, [])

  const loadAiEngine = useCallback(async (): Promise<DocAiBackend> => {
    if (!aiEnabledRef.current) return getDocAiBackend()
    if (isDocAiSessionReady()) {
      const backend = getDocAiBackend()
      syncAiReadyState(backend)
      return backend
    }
    setAiStatus('loading')
    setAiDownloadProgress((prev) => (prev > 0 ? prev : 0.02))
    try {
      const backend = await preloadDocAiModel({
        onProgress: (p) => {
          if (isMountedRef.current) {
            setAiDownloadProgress(p)
          }
        },
      })
      syncAiReadyState(backend)
      return backend
    } catch {
      if (isMountedRef.current) {
        setAiStatus('error')
      }
      return 'none'
    }
  }, [syncAiReadyState])

  const toggleAiEngine = useCallback(() => {
    const next = !aiEnabledRef.current
    aiEnabledRef.current = next
    setAiEnabledState(next)
    lastAiResultRef.current = null
    if (next) {
      void loadAiEngine()
    } else {
      setActiveDetectionEngine('cv')
      if (!isDocAiSessionReady()) {
        setAiStatus('idle')
      }
    }
  }, [loadAiEngine])

  const clearAiModelCache = useCallback(async () => {
    await clearDocAiCache()
    lastAiResultRef.current = null
    lastDetectionEngineRef.current = 'cv'
    if (!isMountedRef.current) return
    setAiStatus('idle')
    setAiCached(false)
    setAiBackend('none')
    setAiDownloadProgress(0)
    setActiveDetectionEngine('cv')
  }, [])

  const setPaperSizePreset = useCallback((nextPreset: DocPaperSizePreset) => {
    paperSizePresetRef.current = nextPreset
    setPaperSizePresetState(nextPreset)
  }, [])

  const setCaptureMode = useCallback((nextMode: DocCaptureMode) => {
    setCaptureModeState(nextMode)
    if (nextMode !== 'auto') {
      stabilityTrackerRef.current.reset()
      setAutoStabilityProgress(0)
      setAutoCooldownRemainingMs(0)
    }
  }, [])

  const releaseStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null
    }
  }, [])

  const stopCamera = useCallback(() => {
    cameraRequestIdRef.current += 1
    releaseStream()
    stabilityTrackerRef.current.reset()
    lastAiResultRef.current = null
    setCameraStatus('idle')
    setLiveQuad(null)
    setAutoStabilityProgress(0)
    setAutoCooldownRemainingMs(0)
    setIsLowLight(false)
  }, [releaseStream])

  const setVideoRef = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el
    if (el) {
      el.setAttribute('playsinline', '')
      el.muted = true
      if (streamRef.current && el.srcObject !== streamRef.current) {
        el.srcObject = streamRef.current
        void el.play().catch(() => {})
      }
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    const registry = urlRegistryRef.current
    void getDocAiCacheStatus().then((cached) => {
      if (isMountedRef.current) {
        setAiCached(cached)
        if (isDocAiSessionReady()) {
          syncAiReadyState(getDocAiBackend())
        }
      }
    })
    return () => {
      isMountedRef.current = false
      cameraRequestIdRef.current += 1
      releaseStream()
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current)
        flashTimerRef.current = null
      }
      if (analysisCanvasRef.current) {
        analysisCanvasRef.current.width = 0
        analysisCanvasRef.current.height = 0
        analysisCanvasRef.current = null
      }
      if (liveAiCanvasRef.current) {
        liveAiCanvasRef.current.width = 0
        liveAiCanvasRef.current.height = 0
        liveAiCanvasRef.current = null
      }
      draftUrlRef.current = null
      pagesRef.current = []
      registry.revokeAll()
    }
  }, [releaseStream, syncAiReadyState])

  const commitNewPageWithDuplicateCheck = useCallback((page: ScannedDocPage) => {
    const existing = pagesRef.current
    const matchedIndices: number[] = []
    for (let i = 0; i < existing.length; i += 1) {
      if (isPerceptualDuplicate(page, existing[i])) {
        matchedIndices.push(i)
      }
    }

    const nextPages = [...existing, page]
    pagesRef.current = nextPages
    setPages(nextPages)
    setSelectedPageId(page.id)
    setLastCompletedAt(Date.now())

    if (matchedIndices.length >= 2) {
      setDuplicateAlert({
        newPageId: page.id,
        occurrenceCount: matchedIndices.length + 1,
        matchedPageNumbers: matchedIndices.map((idx) => idx + 1),
      })
    }
  }, [])

  const appendProcessedPage = useCallback(
    async (
      originalBlob: Blob,
      quad: DocQuad,
      rotation: 0 | 90 | 180 | 270,
      filter: DocFilterId,
      sourceLabel: string,
      detectionEngine: 'ai' | 'cv' = lastDetectionEngineRef.current,
      refineQuad: boolean = false,
      sourceFileName?: string,
    ) => {
      const preset = paperSizePresetRef.current
      const rendered = await renderProcessedPageBlob(originalBlob, quad, rotation, filter, preset, refineQuad)
      if (!isMountedRef.current) return
      const previewUrl = urlRegistryRef.current.create(rendered.renderedBlob)
      const id = createPageId()
      const page: ScannedDocPage = {
        id,
        originalBlob,
        renderedBlob: rendered.renderedBlob,
        previewUrl,
        quad: orderQuadPoints(rendered.quad),
        rotation,
        filter,
        width: rendered.width,
        height: rendered.height,
        sourceLabel,
        sourceFileName,
        createdAtMs: Date.now(),
        perceptualHash: rendered.perceptualHash,
        perceptualHashRotated: rendered.perceptualHashRotated,
        paperSize: preset,
        detectedPaperSize: rendered.matchedPaperSize,
        fineDeskewAngleDeg: rendered.fineDeskewAngleDeg,
        detectionEngine,
      }
      setActiveDetectionEngine(detectionEngine)
      commitNewPageWithDuplicateCheck(page)
    },
    [commitNewPageWithDuplicateCheck],
  )

  const captureCurrentVideoFrameBlob = useCallback(async (): Promise<Blob> => {
    const videoEl = videoElRef.current
    if (!videoEl || videoEl.videoWidth < 16 || videoEl.videoHeight < 16) {
      throw new Error(tr('Kamera belum siap. Tunggu sebentar.', 'The camera is not ready yet. Wait a moment.'))
    }
    const isMobile = isPhoneScreen()
    const clamped = clampCanvasDimensions(videoEl.videoWidth, videoEl.videoHeight, isMobile)
    const canvas = document.createElement('canvas')
    canvas.width = clamped.width
    canvas.height = clamped.height
    try {
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error(tr('Memori browser tidak cukup.', 'Not enough browser memory.'))
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height)
      return await canvasToImageBlob(canvas, 'image/jpeg', 0.93)
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  }, [])

  const triggerAutoCaptureFromQuad = useCallback(
    async (quad: DocQuad, engineUsed: 'ai' | 'cv' = lastDetectionEngineRef.current) => {
      if (captureLockRef.current || pendingCrop) return
      captureLockRef.current = true
      setIsBusy(true)
      setError(null)
      try {
        const frameBlob = await captureCurrentVideoFrameBlob()
        await appendProcessedPage(
          frameBlob,
          quad,
          0,
          defaultFilter,
          `Auto Scan ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`,
          engineUsed,
          true,
        )
        const cooldownStart = performance.now()
        stabilityTrackerRef.current.startCooldown(cooldownStart)
        if (isMountedRef.current) {
          setAutoCooldownRemainingMs(
            stabilityTrackerRef.current.getCooldownRemainingMs(cooldownStart),
          )
          setAutoStabilityProgress(0)
          setAutoCaptureFlash(true)
          if (flashTimerRef.current !== null) {
            window.clearTimeout(flashTimerRef.current)
          }
          flashTimerRef.current = window.setTimeout(() => {
            flashTimerRef.current = null
            if (isMountedRef.current) setAutoCaptureFlash(false)
          }, 550)
        }
      } catch (err) {
        if (isMountedRef.current) {
          setError(
            err instanceof Error ? err.message : tr('Gagal menangkap dokumen otomatis dari kamera.', 'The page could not be captured automatically.'),
          )
        }
      } finally {
        captureLockRef.current = false
        if (isMountedRef.current) {
          setIsBusy(false)
        }
      }
    },
    [appendProcessedPage, captureCurrentVideoFrameBlob, defaultFilter, pendingCrop],
  )

  // Live ~10 Hz Hybrid AI + CV camera quad detection loop
  useEffect(() => {
    if (cameraStatus !== 'active' || pendingCrop) {
      return
    }

    let timerId: number | null = null
    let cancelled = false

    const tick = () => {
      if (cancelled) return
      const videoEl = videoElRef.current
      if (
        videoEl &&
        !captureLockRef.current &&
        videoEl.readyState >= 2 &&
        videoEl.videoWidth >= 32 &&
        videoEl.videoHeight >= 32
      ) {
        const targetMax = 256
        const scale = Math.min(1, targetMax / Math.max(videoEl.videoWidth, videoEl.videoHeight))
        const w = Math.max(24, Math.round(videoEl.videoWidth * scale))
        const h = Math.max(24, Math.round(videoEl.videoHeight * scale))

        let canvas = analysisCanvasRef.current
        if (!canvas) {
          canvas = document.createElement('canvas')
          analysisCanvasRef.current = canvas
        }
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
        }

        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (ctx) {
          ctx.drawImage(videoEl, 0, 0, w, h)
          const rgba = ctx.getImageData(0, 0, w, h).data
          const cvDetection = detectDocumentQuad(rgba, w, h)
          setIsLowLight(Boolean(cvDetection.isLowLight))

          const now = performance.now()
          if (
            aiEnabledRef.current &&
            isDocAiSessionReady() &&
            !aiInFlightRef.current &&
            now - lastAiTickRef.current >= 250
          ) {
            lastAiTickRef.current = now
            aiInFlightRef.current = true
            let aiCanvas = liveAiCanvasRef.current
            if (!aiCanvas) {
              aiCanvas = document.createElement('canvas')
              liveAiCanvasRef.current = aiCanvas
            }
            if (aiCanvas.width !== w || aiCanvas.height !== h) {
              aiCanvas.width = w
              aiCanvas.height = h
            }
            const aiCtx = aiCanvas.getContext('2d', { willReadFrequently: true })
            if (aiCtx) {
              aiCtx.drawImage(canvas, 0, 0)
              void detectDocumentQuadWithAi(aiCanvas, { snapToEdges: true, autoLoad: false })
                .then((res) => {
                  if (!isMountedRef.current || cancelled) return
                  if (res) {
                    lastAiResultRef.current = {
                      atMs: performance.now(),
                      quad: res.quad,
                      confidence: res.confidence,
                    }
                    lastDetectionEngineRef.current = 'ai'
                    setActiveDetectionEngine('ai')
                  }
                })
                .finally(() => {
                  aiInFlightRef.current = false
                })
            } else {
              aiInFlightRef.current = false
            }
          }

          const freshAi =
            aiEnabledRef.current &&
            lastAiResultRef.current &&
            now - lastAiResultRef.current.atMs <= 650
              ? lastAiResultRef.current
              : null

          const effectiveDetection = freshAi
            ? {
                ...cvDetection,
                quad: freshAi.quad,
                confidence: freshAi.confidence,
              }
            : cvDetection
          const engineForFrame: 'ai' | 'cv' = freshAi ? 'ai' : 'cv'
          lastDetectionEngineRef.current = engineForFrame

          const tracked = stabilityTrackerRef.current.push(
            effectiveDetection,
            now,
            captureMode === 'auto',
          )
          setLiveQuad(tracked.smoothedQuad ?? effectiveDetection.quad)
          setAutoStabilityProgress(captureMode === 'auto' ? tracked.stableProgress : 0)

          if (captureMode === 'auto' && tracked.shouldAutoCapture && tracked.smoothedQuad) {
            setAutoCooldownRemainingMs(0)
            void triggerAutoCaptureFromQuad(tracked.smoothedQuad, engineForFrame)
          } else {
            setAutoCooldownRemainingMs(captureMode === 'auto' ? tracked.cooldownRemainingMs : 0)
          }
        }
      }

      if (!cancelled) {
        timerId = window.setTimeout(tick, 100)
      }
    }

    timerId = window.setTimeout(tick, 100)
    return () => {
      cancelled = true
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [cameraStatus, captureMode, pendingCrop, triggerAutoCaptureFromQuad])

  const startCamera = useCallback(
    async (requestedFacing?: 'environment' | 'user') => {
      const targetFacing = requestedFacing ?? facingMode
      const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en'

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraStatus('unavailable')
        setError(
          isEn
            ? 'Camera API is unavailable in this browser/context. Use Photo Upload below.'
            : 'API Kamera tidak tersedia di browser/konteks ini. Gunakan unggah foto di bawah.',
        )
        return
      }

      const requestId = ++cameraRequestIdRef.current
      releaseStream()
      setError(null)
      setCameraStatus('requesting')

      try {
        let stream: MediaStream
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            // 4K ideal (browser falls back to the best mode): 1080p caps a page at ~100 dpi
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 3840 },
              height: { ideal: 2160 },
            },
            audio: false,
          })
        } catch (err) {
          const domErr = err as { name?: string }
          if (domErr?.name === 'OverconstrainedError' || domErr?.name === 'ConstraintNotSatisfiedError') {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
          } else {
            throw err
          }
        }

        if (!isMountedRef.current || cameraRequestIdRef.current !== requestId) {
          for (const track of stream.getTracks()) track.stop()
          return
        }

        streamRef.current = stream
        // OS/browser can end the track (permission revoked, camera taken by another app/unplugged);
        // our own track.stop() never fires `ended`, so this only reacts to external loss.
        stream.getVideoTracks()[0]?.addEventListener(
          'ended',
          () => {
            if (streamRef.current !== stream || !isMountedRef.current) return
            stopCamera()
            setError(
              isEn
                ? 'Camera disconnected by the system. Start the camera again or upload photos below.'
                : 'Kamera terputus oleh sistem. Nyalakan ulang kamera atau unggah foto di bawah.',
            )
          },
          { once: true },
        )
        setFacingMode(targetFacing)
        if (videoElRef.current) {
          videoElRef.current.setAttribute('playsinline', '')
          videoElRef.current.muted = true
          videoElRef.current.srcObject = stream
          await videoElRef.current.play().catch(() => {})
        }
        if (!isMountedRef.current || cameraRequestIdRef.current !== requestId) {
          releaseStream()
          return
        }
        setCameraStatus('active')
        if (aiEnabledRef.current && !isDocAiSessionReady()) {
          void loadAiEngine()
        }
      } catch (err) {
        if (!isMountedRef.current || cameraRequestIdRef.current !== requestId) return
        const name = (err as { name?: string })?.name ?? ''
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStatus('denied')
          setError(
            isEn
              ? 'Camera permission denied. Allow camera access in browser settings or upload document photos below.'
              : 'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser atau unggah foto dokumen di bawah.',
          )
        } else if (name === 'NotReadableError' || name === 'AbortError') {
          setCameraStatus('unavailable')
          setError(
            isEn
              ? 'Camera hardware is busy or could not start cleanly. Close other camera apps or upload document photos below.'
              : 'Kamera sedang digunakan aplikasi lain atau gagal dibuka. Tutup aplikasi kamera lain atau unggah foto di bawah.',
          )
        } else {
          setCameraStatus('unavailable')
          setError(
            isEn
              ? 'No active camera device found. Upload document photos from storage below.'
              : 'Perangkat kamera tidak ditemukan atau sedang dipakai aplikasi lain. Unggah foto dokumen dari galeri.',
          )
        }
      }
    },
    [facingMode, loadAiEngine, releaseStream, stopCamera],
  )

  const switchCamera = useCallback(async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment'
    const switchRequestId = ++cameraRequestIdRef.current
    releaseStream()
    stabilityTrackerRef.current.reset()
    setLiveQuad(null)
    setAutoStabilityProgress(0)
    setAutoCooldownRemainingMs(0)
    await new Promise((resolve) => window.setTimeout(resolve, 100))
    if (!isMountedRef.current || cameraRequestIdRef.current !== switchRequestId) return
    await startCamera(nextFacing)
  }, [facingMode, releaseStream, startCamera])

  const openCropDraft = useCallback((draft: Omit<PendingCropDraft, 'previewUrl'>) => {
    stabilityTrackerRef.current.reset()
    setLiveQuad(null)
    setAutoStabilityProgress(0)
    setAutoCooldownRemainingMs(0)
    setIsLowLight(false)
    if (draftUrlRef.current) {
      urlRegistryRef.current.revoke(draftUrlRef.current)
      draftUrlRef.current = null
    }
    const previewUrl = urlRegistryRef.current.create(draft.sourceBlob)
    draftUrlRef.current = previewUrl
    setPendingCrop({
      ...draft,
      previewUrl,
    })
  }, [])

  const runBlobDetection = useCallback(
    async (blob: Blob) => {
      let useAi = aiEnabledRef.current
      if (useAi && !isDocAiSessionReady()) {
        const backend = await loadAiEngine()
        useAi = backend !== 'none'
      }
      const detected = await detectQuadOnBlob(blob, useAi)
      if (isMountedRef.current) {
        setActiveDetectionEngine(detected.detectionEngine)
        if (detected.detectionEngine === 'ai') {
          syncAiReadyState(getDocAiBackend())
        }
      }
      return detected
    },
    [loadAiEngine, syncAiReadyState],
  )

  const captureManualShutter = useCallback(async () => {
    if (cameraStatus !== 'active' || captureLockRef.current || isBusy) return
    captureLockRef.current = true
    setIsBusy(true)
    setError(null)
    try {
      const frameBlob = await captureCurrentVideoFrameBlob()
      const detected = await runBlobDetection(frameBlob)
      if (!isMountedRef.current) return

      const initialQuad = detected.confidence > 0 ? detected.quad : defaultDocQuad()
      if (captureMode === 'auto') {
        await appendProcessedPage(
          frameBlob,
          detected.confidence >= 0.45 ? detected.quad : fullFrameQuad(),
          0,
          defaultFilter,
          `Scan ${pagesRef.current.length + 1}`,
          detected.detectionEngine,
        )
      } else {
        openCropDraft({
          targetPageId: null,
          sourceBlob: frameBlob,
          sourceWidth: detected.width,
          sourceHeight: detected.height,
          quad: initialQuad,
          rotation: 0,
          filter: defaultFilter,
          detectedConfidence: detected.confidence,
          sourceLabel: `Camera ${new Date().toLocaleTimeString()}`,
          paperSize: paperSizePresetRef.current,
          detectedPaperSize: detected.detectedPaperSize,
          detectionEngine: detected.detectionEngine,
        })
      }
    } catch (err) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : tr('Gagal mengambil foto dari kamera.', 'The photo could not be taken.'))
      }
    } finally {
      captureLockRef.current = false
      if (isMountedRef.current) {
        setIsBusy(false)
      }
    }
  }, [
    appendProcessedPage,
    cameraStatus,
    captureCurrentVideoFrameBlob,
    captureMode,
    defaultFilter,
    isBusy,
    openCropDraft,
    runBlobDetection,
  ])

  const uploadFiles = useCallback(
    async (incoming: File[]) => {
      const files = filterMixedSystemJunk(incoming)
      if (files.length === 0 || isBusy) return
      const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en'

      setIsBusy(true)
      setError(null)
      const failedNames: string[] = []

      try {
        // When user uploads 1 image in Manual mode, open interactive 4-corner crop editor
        if (files.length === 1 && captureMode === 'manual') {
          const file = files[0]
          const validation = await validateUniversalImageFile(file)
          if (!validation.valid) {
            setError(validation.reason)
            return
          }
          let workingBlob: Blob = file
          if (validation.mimeType === 'image/heic') {
            workingBlob = await decodeHeicSafariSafe(file, 'image/jpeg', 0.94)
          }
          const detected = await runBlobDetection(workingBlob)
          if (!isMountedRef.current) return
          openCropDraft({
            targetPageId: null,
            sourceBlob: workingBlob,
            sourceWidth: detected.width,
            sourceHeight: detected.height,
            quad: detected.confidence > 0 ? detected.quad : defaultDocQuad(),
            rotation: 0,
            filter: defaultFilter,
            detectedConfidence: detected.confidence,
            sourceLabel: file.name,
            sourceFileName: file.name,
            paperSize: paperSizePresetRef.current,
            detectedPaperSize: detected.detectedPaperSize,
            detectionEngine: detected.detectionEngine,
          })
          return
        }

        for (const file of files) {
          try {
            const validation = await validateUniversalImageFile(file)
            if (!validation.valid) {
              failedNames.push(file.name)
              continue
            }
            let workingBlob: Blob = file
            if (validation.mimeType === 'image/heic') {
              workingBlob = await decodeHeicSafariSafe(file, 'image/jpeg', 0.94)
            }
            const detected = await runBlobDetection(workingBlob)
            if (!isMountedRef.current) return
            const chosenQuad = detected.confidence >= 0.45 ? detected.quad : fullFrameQuad()
            await appendProcessedPage(
              workingBlob,
              chosenQuad,
              0,
              defaultFilter,
              file.name,
              detected.detectionEngine,
              false,
              file.name,
            )
          } catch {
            failedNames.push(file.name)
          }
        }

        if (failedNames.length > 0 && isMountedRef.current) {
          setError(
            isEn
              ? `Skipped unsupported/corrupt files: ${failedNames.join(', ')}`
              : `Beberapa file tidak valid dilewati: ${failedNames.join(', ')}`,
          )
        }
      } catch (err) {
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : tr('Gagal membaca foto dokumen.', 'The document photo could not be read.'))
        }
      } finally {
        if (isMountedRef.current) {
          setIsBusy(false)
        }
      }
    },
    [appendProcessedPage, captureMode, defaultFilter, isBusy, openCropDraft, runBlobDetection],
  )

  const autoDetectCropDraft = useCallback(async (): Promise<DocQuad> => {
    if (!pendingCrop) return defaultDocQuad()
    const detected = await runBlobDetection(pendingCrop.sourceBlob)
    return detected.confidence > 0 ? detected.quad : defaultDocQuad()
  }, [pendingCrop, runBlobDetection])

  const cancelCropDraft = useCallback(() => {
    if (draftUrlRef.current) {
      urlRegistryRef.current.revoke(draftUrlRef.current)
      draftUrlRef.current = null
    }
    setPendingCrop(null)
  }, [])

  const confirmCropDraft = useCallback(
    async (quad: DocQuad, rotation: 0 | 90 | 180 | 270) => {
      if (!pendingCrop || isBusy) return
      setIsBusy(true)
      setError(null)
      try {
        const chosenPaperSize = pendingCrop.paperSize ?? paperSizePresetRef.current
        const rendered = await renderProcessedPageBlob(
          pendingCrop.sourceBlob,
          quad,
          rotation,
          pendingCrop.filter,
          chosenPaperSize,
        )
        if (!isMountedRef.current) return

        const newPreviewUrl = urlRegistryRef.current.create(rendered.renderedBlob)

        if (pendingCrop.targetPageId) {
          const targetId = pendingCrop.targetPageId
          const nextPages = pagesRef.current.map((p) => {
            if (p.id !== targetId) return p
            urlRegistryRef.current.revoke(p.previewUrl)
            return {
              ...p,
              renderedBlob: rendered.renderedBlob,
              previewUrl: newPreviewUrl,
              quad,
              rotation,
              width: rendered.width,
              height: rendered.height,
              perceptualHash: rendered.perceptualHash,
              perceptualHashRotated: rendered.perceptualHashRotated,
              paperSize: chosenPaperSize,
              detectedPaperSize: rendered.matchedPaperSize,
              fineDeskewAngleDeg: rendered.fineDeskewAngleDeg,
              detectionEngine: pendingCrop.detectionEngine ?? p.detectionEngine,
            }
          })
          pagesRef.current = nextPages
          setPages(nextPages)
          setSelectedPageId(targetId)
          setLastCompletedAt(Date.now())
        } else {
          const id = createPageId()
          const page: ScannedDocPage = {
            id,
            originalBlob: pendingCrop.sourceBlob,
            renderedBlob: rendered.renderedBlob,
            previewUrl: newPreviewUrl,
            quad,
            rotation,
            filter: pendingCrop.filter,
            width: rendered.width,
            height: rendered.height,
            sourceLabel: pendingCrop.sourceLabel,
            sourceFileName: pendingCrop.sourceFileName,
            createdAtMs: Date.now(),
            perceptualHash: rendered.perceptualHash,
            perceptualHashRotated: rendered.perceptualHashRotated,
            paperSize: chosenPaperSize,
            detectedPaperSize: rendered.matchedPaperSize,
            fineDeskewAngleDeg: rendered.fineDeskewAngleDeg,
            detectionEngine: pendingCrop.detectionEngine,
          }
          commitNewPageWithDuplicateCheck(page)
        }

        if (draftUrlRef.current) {
          urlRegistryRef.current.revoke(draftUrlRef.current)
          draftUrlRef.current = null
        }
        setPendingCrop(null)
      } catch (err) {
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : tr('Gagal meluruskan perspektif dokumen.', 'The page could not be straightened.'))
        }
      } finally {
        if (isMountedRef.current) {
          setIsBusy(false)
        }
      }
    },
    [commitNewPageWithDuplicateCheck, isBusy, pendingCrop],
  )

  const openEditCorners = useCallback(
    (pageId: string) => {
      const found = pagesRef.current.find((p) => p.id === pageId)
      if (!found) return
      openCropDraft({
        targetPageId: found.id,
        sourceBlob: found.originalBlob,
        sourceWidth: found.width,
        sourceHeight: found.height,
        quad: found.quad,
        rotation: found.rotation,
        filter: found.filter,
        detectedConfidence: 1,
        sourceLabel: found.sourceLabel,
        sourceFileName: found.sourceFileName,
        paperSize: found.paperSize ?? paperSizePresetRef.current,
        detectedPaperSize: found.detectedPaperSize,
        detectionEngine: found.detectionEngine,
      })
    },
    [openCropDraft],
  )

  const updatePageTransform = useCallback(
    async (
      pageId: string,
      updater: (p: ScannedDocPage) => {
        rotation: 0 | 90 | 180 | 270
        filter: DocFilterId
        paperSize: DocPaperSizePreset
      },
    ) => {
      const target = pagesRef.current.find((p) => p.id === pageId)
      if (!target || isBusy) return
      const next = updater(target)
      setIsBusy(true)
      setError(null)
      try {
        const rendered = await renderProcessedPageBlob(
          target.originalBlob,
          target.quad,
          next.rotation,
          next.filter,
          next.paperSize,
        )
        if (!isMountedRef.current) return
        const nextUrl = urlRegistryRef.current.create(rendered.renderedBlob)
        const nextPages = pagesRef.current.map((item) => {
          if (item.id !== pageId) return item
          urlRegistryRef.current.revoke(item.previewUrl)
          return {
            ...item,
            renderedBlob: rendered.renderedBlob,
            previewUrl: nextUrl,
            rotation: next.rotation,
            filter: next.filter,
            width: rendered.width,
            height: rendered.height,
            perceptualHash: rendered.perceptualHash,
            perceptualHashRotated: rendered.perceptualHashRotated,
            paperSize: next.paperSize,
            detectedPaperSize: rendered.matchedPaperSize,
            fineDeskewAngleDeg: rendered.fineDeskewAngleDeg,
          }
        })
        pagesRef.current = nextPages
        setPages(nextPages)
        setLastCompletedAt(Date.now())
      } catch (err) {
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : tr('Gagal memperbarui halaman dokumen.', 'The page could not be updated.'))
        }
      } finally {
        if (isMountedRef.current) setIsBusy(false)
      }
    },
    [isBusy],
  )

  const rotatePage = useCallback(
    (pageId: string) =>
      void updatePageTransform(pageId, (p) => ({
        rotation: (((p.rotation + 90) % 360) as 0 | 90 | 180 | 270),
        filter: p.filter,
        paperSize: p.paperSize ?? paperSizePresetRef.current,
      })),
    [updatePageTransform],
  )

  const setPageFilter = useCallback(
    (pageId: string, filter: DocFilterId) => {
      setDefaultFilter(filter)
      void updatePageTransform(pageId, (p) => ({
        rotation: p.rotation,
        filter,
        paperSize: p.paperSize ?? paperSizePresetRef.current,
      }))
    },
    [updatePageTransform],
  )

  const setPagePaperSize = useCallback(
    (pageId: string, paperSize: DocPaperSizePreset) => {
      setPaperSizePreset(paperSize)
      void updatePageTransform(pageId, (p) => ({
        rotation: p.rotation,
        filter: p.filter,
        paperSize,
      }))
    },
    [setPaperSizePreset, updatePageTransform],
  )

  const applyFilterToAll = useCallback(
    async (filter: DocFilterId) => {
      setDefaultFilter(filter)
      const currentPages = pagesRef.current
      if (currentPages.length === 0 || isBusy) return
      setIsBusy(true)
      setError(null)
      const createdUrls: string[] = []
      const oldUrls: string[] = []
      try {
        const updated: ScannedDocPage[] = []
        for (const p of currentPages) {
          const preset = p.paperSize ?? paperSizePresetRef.current
          const rendered = await renderProcessedPageBlob(
            p.originalBlob,
            p.quad,
            p.rotation,
            filter,
            preset,
          )
          if (!isMountedRef.current) {
            for (const u of createdUrls) urlRegistryRef.current.revoke(u)
            return
          }
          const nextUrl = urlRegistryRef.current.create(rendered.renderedBlob)
          createdUrls.push(nextUrl)
          oldUrls.push(p.previewUrl)
          updated.push({
            ...p,
            renderedBlob: rendered.renderedBlob,
            previewUrl: nextUrl,
            filter,
            width: rendered.width,
            height: rendered.height,
            perceptualHash: rendered.perceptualHash,
            perceptualHashRotated: rendered.perceptualHashRotated,
            paperSize: preset,
            detectedPaperSize: rendered.matchedPaperSize,
            fineDeskewAngleDeg: rendered.fineDeskewAngleDeg,
          })
        }
        // Pages may have been added, moved or deleted meanwhile: only replace the ones still there
        const rendered = new Map(updated.map((p) => [p.id, p]))
        const nextPages = pagesRef.current.map((p) => rendered.get(p.id) ?? p)
        const usedUrls = new Set(nextPages.map((p) => p.previewUrl))
        for (const url of [...oldUrls, ...createdUrls]) {
          if (!usedUrls.has(url)) urlRegistryRef.current.revoke(url)
        }
        pagesRef.current = nextPages
        setPages(nextPages)
        setLastCompletedAt(Date.now())
      } catch (err) {
        for (const u of createdUrls) {
          urlRegistryRef.current.revoke(u)
        }
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : tr('Gagal menerapkan filter ke semua halaman.', 'The filter could not be applied to all pages.'))
        }
      } finally {
        if (isMountedRef.current) setIsBusy(false)
      }
    },
    [isBusy],
  )

  const movePage = useCallback((pageId: string, delta: -1 | 1) => {
    const current = pagesRef.current
    const idx = current.findIndex((p) => p.id === pageId)
    const nextIdx = idx + delta
    if (idx < 0 || nextIdx < 0 || nextIdx >= current.length) return
    const copy = current.slice()
    const [item] = copy.splice(idx, 1)
    copy.splice(nextIdx, 0, item)
    pagesRef.current = copy
    setPages(copy)
  }, [])

  const deletePage = useCallback((pageId: string) => {
    const current = pagesRef.current
    const target = current.find((p) => p.id === pageId)
    if (target) {
      urlRegistryRef.current.revoke(target.previewUrl)
    }
    const next = current.filter((p) => p.id !== pageId)
    pagesRef.current = next
    setPages(next)
    setSelectedPageId((curr) => {
      if (curr !== pageId) return curr
      return next[next.length - 1]?.id ?? null
    })
    setDuplicateAlert((curr) => (curr && curr.newPageId === pageId ? null : curr))
  }, [])

  const clearAllPages = useCallback(() => {
    for (const p of pagesRef.current) {
      urlRegistryRef.current.revoke(p.previewUrl)
    }
    pagesRef.current = []
    setPages([])
    setSelectedPageId(null)
    setDuplicateAlert(null)
    resetName()
  }, [resetName])

  const keepDuplicatePage = useCallback(() => {
    setDuplicateAlert(null)
  }, [])

  const deleteDuplicatePage = useCallback(() => {
    if (!duplicateAlert) return
    deletePage(duplicateAlert.newPageId)
    setDuplicateAlert(null)
  }, [deletePage, duplicateAlert])

  const activePage = useMemo(
    () => pages.find((p) => p.id === selectedPageId) ?? pages[pages.length - 1] ?? null,
    [pages, selectedPageId],
  )

  const downloadPdf = useCallback(async () => {
    if (pages.length === 0 || isExporting) return
    setIsExporting(true)
    setError(null)
    setStatusMessage(null)
    try {
      const exportDate = new Date()
      const out = await exportDocPagesAsPdf(pages, outputBaseName, {
        includeTimestamp: autoTimestamp,
        timestampDate: exportDate,
      })
      downloadGenericBlob(out.blob, out.fileName)
      setLastCompletedAt(exportDate.getTime())
      setStatusMessage(out.fileName)
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Gagal membuat file PDF.', 'The PDF could not be created.'))
    } finally {
      if (isMountedRef.current) setIsExporting(false)
    }
  }, [autoTimestamp, isExporting, outputBaseName, pages])

  const downloadActiveImage = useCallback(
    async (format: DocExportFormat) => {
      if (!activePage || isExporting) return
      const idx = pages.findIndex((p) => p.id === activePage.id)
      setIsExporting(true)
      setError(null)
      setStatusMessage(null)
      try {
        const exportDate = new Date()
        const out = await exportDocPageAsImage(
          activePage,
          format,
          outputBaseName,
          pages.length > 1 ? idx + 1 : undefined,
          pages.length,
          {
            includeTimestamp: autoTimestamp,
            timestampDate: exportDate,
          },
        )
        downloadGenericBlob(out.blob, out.fileName)
        setLastCompletedAt(exportDate.getTime())
        setStatusMessage(out.fileName)
      } catch (err) {
        setError(err instanceof Error ? err.message : tr('Gagal mengekspor gambar dokumen.', 'The image could not be exported.'))
      } finally {
        if (isMountedRef.current) setIsExporting(false)
      }
    },
    [activePage, autoTimestamp, isExporting, outputBaseName, pages],
  )

  const downloadZip = useCallback(
    async (formatOverride?: DocExportFormat) => {
      if (pages.length === 0 || isExporting) return
      setIsExporting(true)
      setError(null)
      setStatusMessage(null)
      try {
        const exportDate = new Date()
        const out = await exportDocPagesAsZip(
          pages,
          formatOverride ?? zipImageFormat,
          outputBaseName,
          {
            includeTimestamp: autoTimestamp,
            timestampDate: exportDate,
          },
        )
        downloadGenericBlob(out.blob, out.fileName)
        setLastCompletedAt(exportDate.getTime())
        setStatusMessage(out.fileName)
      } catch (err) {
        setError(err instanceof Error ? err.message : tr('Gagal membuat arsip ZIP halaman.', 'The ZIP archive could not be created.'))
      } finally {
        if (isMountedRef.current) setIsExporting(false)
      }
    },
    [autoTimestamp, isExporting, outputBaseName, pages, zipImageFormat],
  )

  const shareDocument = useCallback(async (): Promise<'shared' | 'copied' | 'unsupported' | 'cancelled'> => {
    if (pages.length === 0 || isExporting) return 'unsupported'
    setIsExporting(true)
    setError(null)
    try {
      const exportDate = new Date()
      const out = await exportDocPagesAsPdf(pages, outputBaseName, {
        includeTimestamp: autoTimestamp,
        timestampDate: exportDate,
      })
      if (!canShareBlobFile(out.blob, out.fileName)) {
        downloadGenericBlob(out.blob, out.fileName)
        setLastCompletedAt(exportDate.getTime())
        setStatusMessage(out.fileName)
        return 'unsupported'
      }
      const outcome = await shareBlobFile(out.blob, out.fileName, out.fileName)
      if (outcome === 'shared') {
        setLastCompletedAt(exportDate.getTime())
        setStatusMessage(out.fileName)
      }
      return outcome
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Gagal membagikan dokumen scan.', 'The scan could not be shared.'))
      return 'cancelled'
    } finally {
      if (isMountedRef.current) setIsExporting(false)
    }
  }, [autoTimestamp, isExporting, outputBaseName, pages])

  /** The PDF for the next tool. An empty list when it could not be made; the error is on screen then. */
  const makePdfFile = useCallback(async (): Promise<File[]> => {
    if (pages.length === 0 || isExporting) return []
    setIsExporting(true)
    setError(null)
    try {
      const out = await exportDocPagesAsPdf(pages, outputBaseName, {
        includeTimestamp: autoTimestamp,
        timestampDate: new Date(),
      })
      return [toFile(out.blob, out.fileName)]
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Gagal membuat file PDF.', 'The PDF could not be created.'))
      return []
    } finally {
      if (isMountedRef.current) setIsExporting(false)
    }
  }, [autoTimestamp, isExporting, outputBaseName, pages])

  const overlayActive = cameraStatus === 'active' && !pendingCrop

  return {
    captureMode,
    setCaptureMode,
    defaultFilter,
    setDefaultFilter,
    paperSizePreset,
    setPaperSizePreset,
    setPagePaperSize,
    aiEnabled,
    aiStatus,
    aiCached,
    aiBackend,
    aiDownloadProgress,
    activeDetectionEngine,
    lastCompletedAt,
    loadAiEngine,
    toggleAiEngine,
    clearAiModelCache,
    cameraStatus,
    facingMode,
    liveQuad: overlayActive ? liveQuad : null,
    autoStabilityProgress: overlayActive ? autoStabilityProgress : 0,
    autoCooldownRemainingMs:
      overlayActive && captureMode === 'auto' ? autoCooldownRemainingMs : 0,
    autoCaptureFlash,
    isLowLight: overlayActive ? isLowLight : false,
    pages,
    activePage,
    selectedPageId: activePage?.id ?? null,
    setSelectedPageId,
    pendingCrop,
    duplicateAlert,
    keepDuplicatePage,
    deleteDuplicatePage,
    outputBaseName,
    defaultBaseName,
    setOutputBaseName,
    zipImageFormat,
    setZipImageFormat,
    isBusy,
    isExporting,
    statusMessage,
    error,
    setVideoRef,
    startCamera,
    stopCamera,
    switchCamera,
    captureManualShutter,
    uploadFiles,
    autoDetectCropDraft,
    confirmCropDraft,
    cancelCropDraft,
    openEditCorners,
    rotatePage,
    setPageFilter,
    applyFilterToAll,
    movePage,
    deletePage,
    clearAllPages,
    downloadPdf,
    downloadActiveImage,
    downloadZip,
    shareDocument,
    makePdfFile,
  }
}

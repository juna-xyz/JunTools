import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  warpPerspectiveDocument,
  type DocFilterId,
  type DocQuad,
} from '../../../core/doc-scanner/vision'
import { safeCreateImageBitmap } from '../../../core/bitmap-utils'
import {
  canShareBlobFile,
  downloadGenericBlob,
  getDefaultStampedFileName,
  shareBlobFile,
} from '../../../core/download'
import { validateUniversalImageFile } from '../../../core/file-validator'
import { decodeHeicSafariSafe, decodeImageSource } from '../../../core/image-decoder'
import { clampCanvasDimensions } from '../../../core/limits'
import { ObjectUrlRegistry } from '../../../core/memory'
import { filterMixedSystemJunk } from '../../../core/platform'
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
  const isMobile =
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches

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
          throw new Error('Konteks 2D Canvas tidak tersedia.')
        }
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
      throw new Error('Konteks 2D Canvas tidak tersedia.')
    }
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
): Promise<{
  renderedBlob: Blob
  width: number
  height: number
  perceptualHash: string
  perceptualHashRotated: string
}> {
  const srcCanvas = await decodeBlobToCanvas(originalBlob)
  let warpedCanvas: HTMLCanvasElement | null = null
  let filteredCanvas: HTMLCanvasElement | null = null
  try {
    const isMobile =
      typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
    warpedCanvas = warpPerspectiveDocument(srcCanvas, quad, rotation, isMobile ? 1900 : 2400)
    const hashes = computeDocumentPerceptualHashes(warpedCanvas)
    filteredCanvas = applyDocumentFilter(warpedCanvas, filter)
    const mime = filter === 'bw' ? 'image/png' : 'image/jpeg'
    const quality = filter === 'original' ? 0.88 : 0.86
    const renderedBlob = await canvasToImageBlob(filteredCanvas, mime, quality)
    return {
      renderedBlob,
      width: filteredCanvas.width,
      height: filteredCanvas.height,
      perceptualHash: hashes.hash,
      perceptualHashRotated: hashes.hashRotated180,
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
): Promise<{ quad: DocQuad; confidence: number; width: number; height: number }> {
  const canvas = await decodeBlobToCanvas(blob)
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      return {
        quad: defaultDocQuad(),
        confidence: 0,
        width: canvas.width,
        height: canvas.height,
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
        }
      }
      sCtx.drawImage(canvas, 0, 0, sw, sh)
      const rgba = sCtx.getImageData(0, 0, sw, sh).data
      const detection = detectDocumentQuad(rgba, sw, sh)
      return {
        quad: detection.quad ?? fullFrameQuad(),
        confidence: detection.confidence,
        width: canvas.width,
        height: canvas.height,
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
  const [captureMode, setCaptureModeState] = useState<DocCaptureMode>('auto')
  const [defaultFilter, setDefaultFilter] = useState<DocFilterId>('magic')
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

  const [outputBaseName, setOutputBaseName] = useState<string>(() =>
    getDefaultStampedFileName('scan-dokumen', 'pdf').replace(/\.pdf$/i, ''),
  )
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
  const stabilityTrackerRef = useRef(new QuadStabilityTracker())
  const pagesRef = useRef<ScannedDocPage[]>([])
  const flashTimerRef = useRef<number | null>(null)
  const cameraRequestIdRef = useRef(0)
  const captureLockRef = useRef(false)
  const isMountedRef = useRef(true)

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
      draftUrlRef.current = null
      pagesRef.current = []
      registry.revokeAll()
    }
  }, [releaseStream])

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
    ) => {
      const rendered = await renderProcessedPageBlob(originalBlob, quad, rotation, filter)
      if (!isMountedRef.current) return
      const previewUrl = urlRegistryRef.current.create(rendered.renderedBlob)
      const id = createPageId()
      const page: ScannedDocPage = {
        id,
        originalBlob,
        renderedBlob: rendered.renderedBlob,
        previewUrl,
        quad: orderQuadPoints(quad),
        rotation,
        filter,
        width: rendered.width,
        height: rendered.height,
        sourceLabel,
        createdAtMs: Date.now(),
        perceptualHash: rendered.perceptualHash,
        perceptualHashRotated: rendered.perceptualHashRotated,
      }
      commitNewPageWithDuplicateCheck(page)
    },
    [commitNewPageWithDuplicateCheck],
  )

  const captureCurrentVideoFrameBlob = useCallback(async (): Promise<Blob> => {
    const videoEl = videoElRef.current
    if (!videoEl || videoEl.videoWidth < 16 || videoEl.videoHeight < 16) {
      throw new Error('Kamera belum siap menghasilkan frame gambar.')
    }
    const isMobile =
      typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
    const clamped = clampCanvasDimensions(videoEl.videoWidth, videoEl.videoHeight, isMobile)
    const canvas = document.createElement('canvas')
    canvas.width = clamped.width
    canvas.height = clamped.height
    try {
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Konteks 2D Canvas tidak tersedia saat mengambil foto.')
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height)
      return await canvasToImageBlob(canvas, 'image/jpeg', 0.93)
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  }, [])

  const triggerAutoCaptureFromQuad = useCallback(
    async (quad: DocQuad) => {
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
            err instanceof Error ? err.message : 'Gagal menangkap dokumen otomatis dari kamera.',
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

  // Live ~10 Hz camera quad detection loop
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
        const targetMax = 224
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
          const detection = detectDocumentQuad(rgba, w, h)
          setIsLowLight(Boolean(detection.isLowLight))

          const tracked = stabilityTrackerRef.current.push(
            detection,
            performance.now(),
            captureMode === 'auto',
          )
          setLiveQuad(tracked.smoothedQuad ?? detection.quad)
          setAutoStabilityProgress(captureMode === 'auto' ? tracked.stableProgress : 0)

          if (captureMode === 'auto' && tracked.shouldAutoCapture && tracked.smoothedQuad) {
            setAutoCooldownRemainingMs(0)
            void triggerAutoCaptureFromQuad(tracked.smoothedQuad)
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
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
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
    [facingMode, releaseStream],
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

  const captureManualShutter = useCallback(async () => {
    if (cameraStatus !== 'active' || captureLockRef.current || isBusy) return
    captureLockRef.current = true
    setIsBusy(true)
    setError(null)
    try {
      const frameBlob = await captureCurrentVideoFrameBlob()
      const detected = await detectQuadOnBlob(frameBlob)
      if (!isMountedRef.current) return

      const initialQuad = detected.confidence > 0 ? detected.quad : defaultDocQuad()
      if (captureMode === 'auto') {
        await appendProcessedPage(
          frameBlob,
          detected.confidence >= 0.45 ? detected.quad : fullFrameQuad(),
          0,
          defaultFilter,
          `Scan ${pagesRef.current.length + 1}`,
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
        })
      }
    } catch (err) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : 'Gagal mengambil foto dari kamera.')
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
          const detected = await detectQuadOnBlob(workingBlob)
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
            const detected = await detectQuadOnBlob(workingBlob)
            if (!isMountedRef.current) return
            const chosenQuad = detected.confidence >= 0.45 ? detected.quad : fullFrameQuad()
            await appendProcessedPage(workingBlob, chosenQuad, 0, defaultFilter, file.name)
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
          setError(err instanceof Error ? err.message : 'Gagal membaca foto dokumen.')
        }
      } finally {
        if (isMountedRef.current) {
          setIsBusy(false)
        }
      }
    },
    [appendProcessedPage, captureMode, defaultFilter, isBusy, openCropDraft],
  )

  const autoDetectCropDraft = useCallback(async (): Promise<DocQuad> => {
    if (!pendingCrop) return defaultDocQuad()
    const detected = await detectQuadOnBlob(pendingCrop.sourceBlob)
    return detected.confidence > 0 ? detected.quad : defaultDocQuad()
  }, [pendingCrop])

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
        const rendered = await renderProcessedPageBlob(
          pendingCrop.sourceBlob,
          quad,
          rotation,
          pendingCrop.filter,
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
            }
          })
          pagesRef.current = nextPages
          setPages(nextPages)
          setSelectedPageId(targetId)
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
            createdAtMs: Date.now(),
            perceptualHash: rendered.perceptualHash,
            perceptualHashRotated: rendered.perceptualHashRotated,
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
          setError(err instanceof Error ? err.message : 'Gagal meluruskan perspektif dokumen.')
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
      })
    },
    [openCropDraft],
  )

  const updatePageTransform = useCallback(
    async (
      pageId: string,
      updater: (p: ScannedDocPage) => { rotation: 0 | 90 | 180 | 270; filter: DocFilterId },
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
          }
        })
        pagesRef.current = nextPages
        setPages(nextPages)
      } catch (err) {
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : 'Gagal memperbarui halaman dokumen.')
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
      })),
    [updatePageTransform],
  )

  const setPageFilter = useCallback(
    (pageId: string, filter: DocFilterId) => {
      setDefaultFilter(filter)
      void updatePageTransform(pageId, (p) => ({
        rotation: p.rotation,
        filter,
      }))
    },
    [updatePageTransform],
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
          const rendered = await renderProcessedPageBlob(
            p.originalBlob,
            p.quad,
            p.rotation,
            filter,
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
          })
        }
        for (const oldUrl of oldUrls) {
          urlRegistryRef.current.revoke(oldUrl)
        }
        pagesRef.current = updated
        setPages(updated)
      } catch (err) {
        for (const u of createdUrls) {
          urlRegistryRef.current.revoke(u)
        }
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : 'Gagal menerapkan filter ke semua halaman.')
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
  }, [])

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
      const out = await exportDocPagesAsPdf(pages, outputBaseName)
      downloadGenericBlob(out.blob, out.fileName)
      setStatusMessage(out.fileName)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat file PDF.')
    } finally {
      if (isMountedRef.current) setIsExporting(false)
    }
  }, [isExporting, outputBaseName, pages])

  const downloadActiveImage = useCallback(
    async (format: DocExportFormat) => {
      if (!activePage || isExporting) return
      const idx = pages.findIndex((p) => p.id === activePage.id)
      setIsExporting(true)
      setError(null)
      setStatusMessage(null)
      try {
        const out = await exportDocPageAsImage(
          activePage,
          format,
          outputBaseName,
          pages.length > 1 ? idx + 1 : undefined,
        )
        downloadGenericBlob(out.blob, out.fileName)
        setStatusMessage(out.fileName)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengekspor gambar dokumen.')
      } finally {
        if (isMountedRef.current) setIsExporting(false)
      }
    },
    [activePage, isExporting, outputBaseName, pages],
  )

  const downloadZip = useCallback(
    async (formatOverride?: DocExportFormat) => {
      if (pages.length === 0 || isExporting) return
      setIsExporting(true)
      setError(null)
      setStatusMessage(null)
      try {
        const out = await exportDocPagesAsZip(
          pages,
          formatOverride ?? zipImageFormat,
          outputBaseName,
        )
        downloadGenericBlob(out.blob, out.fileName)
        setStatusMessage(out.fileName)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal membuat arsip ZIP halaman.')
      } finally {
        if (isMountedRef.current) setIsExporting(false)
      }
    },
    [isExporting, outputBaseName, pages, zipImageFormat],
  )

  const shareDocument = useCallback(async (): Promise<'shared' | 'copied' | 'unsupported' | 'cancelled'> => {
    if (pages.length === 0 || isExporting) return 'unsupported'
    setIsExporting(true)
    setError(null)
    try {
      const out = await exportDocPagesAsPdf(pages, outputBaseName)
      if (!canShareBlobFile(out.blob, out.fileName)) {
        downloadGenericBlob(out.blob, out.fileName)
        setStatusMessage(out.fileName)
        return 'unsupported'
      }
      const outcome = await shareBlobFile(out.blob, out.fileName, out.fileName)
      if (outcome === 'shared') {
        setStatusMessage(out.fileName)
      }
      return outcome
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membagikan dokumen scan.')
      return 'cancelled'
    } finally {
      if (isMountedRef.current) setIsExporting(false)
    }
  }, [isExporting, outputBaseName, pages])

  const overlayActive = cameraStatus === 'active' && !pendingCrop

  return {
    captureMode,
    setCaptureMode,
    defaultFilter,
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
  }
}

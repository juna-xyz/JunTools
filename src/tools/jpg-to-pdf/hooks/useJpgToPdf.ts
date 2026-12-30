import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { classifyImageDecodeError } from '../../../core/bitmap-utils'
import { downloadGenericBlob } from '../../../core/download'
import { extractBaseName, sanitizeFilename } from '../../../core/filename'
import { validatePdfImageFile } from '../../../core/file-validator'
import {
  buildPdfOnMainThread,
  canUseImageWorker,
  decodeHeicSafariSafe,
} from '../../../core/image-decoder'
import { getActiveLocale, tr } from '../../../core/locale'
import { createDownscaledThumbnail, ObjectUrlRegistry } from '../../../core/memory'
import { filterMixedSystemJunk } from '../../../core/platform'
import { useAutoTimestamp, useT } from '../../../core/preferences'
import { useSuggestedName } from '../../../core/useSuggestedName'
import type {
  PdfConversionSettings,
  RotationDegrees,
  WorkerImageInput,
  WorkerPdfImageMime,
  WorkerRequest,
  WorkerResponse,
} from '../../../workers/image-pdf.types'
import {
  DEFAULT_PDF_SETTINGS,
  SOFT_WARNING_BYTES_THRESHOLD,
  SOFT_WARNING_MOBILE_FILE_COUNT,
  type ConversionProgress,
  type ImageQueueItem,
  type PdfOutputResult,
  type RejectedFileError,
} from '../types'

function createUniqueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(max-width: 767px)').matches
}

export function useJpgToPdf() {
  const { pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const [items, setItems] = useState<ImageQueueItem[]>([])
  // The first page names the document: `foto-ktp.jpg` becomes `foto-ktp.pdf`
  const defaultBaseName = extractBaseName(items[0]?.name ?? '') || pick('dokumen', 'document')
  const { name: outputFileName, setName: setOutputFileName, resetName } = useSuggestedName(defaultBaseName)
  const [rejectedFiles, setRejectedFiles] = useState<RejectedFileError[]>([])
  const [settings, setSettings] = useState<PdfConversionSettings>(DEFAULT_PDF_SETTINGS)
  const [isImporting, setIsImporting] = useState(false)
  const [isConverting, setIsConverting] = useState(false)
  const [progress, setProgress] = useState<ConversionProgress | null>(null)
  const [result, setResult] = useState<PdfOutputResult | null>(null)
  const [conversionError, setConversionError] = useState<string | null>(null)
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(detectMobileViewport)

  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const thumbUrlByIdRef = useRef<Map<string, string>>(new Map())
  const importCounterRef = useRef(0)
  const queueEpochRef = useRef(0)
  const workerRef = useRef<Worker | null>(null)
  const activeJobIdRef = useRef<string | null>(null)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    const mediaQuery = window.matchMedia('(max-width: 767px)')
    const handleChange = (event: MediaQueryListEvent) => {
      setIsMobileViewport(event.matches)
    }
    mediaQuery.addEventListener('change', handleChange)

    const registry = urlRegistryRef.current
    const thumbMap = thumbUrlByIdRef.current
    return () => {
      isMountedRef.current = false
      queueEpochRef.current += 1
      activeJobIdRef.current = null
      mediaQuery.removeEventListener('change', handleChange)
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
      thumbMap.clear()
      registry.revokeAll()
    }
  }, [])

  const timestampDate = useMemo(
    () => (result ? new Date(result.generatedAt) : undefined),
    [result],
  )

  const safeOutputFileName = useMemo(
    () =>
      sanitizeFilename(outputFileName, 'pdf', {
        fallbackBase: defaultBaseName,
        includeTimestamp: autoTimestamp,
        timestampDate,
      }),
    [autoTimestamp, defaultBaseName, outputFileName, timestampDate],
  )

  const totalInputBytes = useMemo(
    () => items.reduce((sum, item) => sum + item.size, 0),
    [items],
  )

  const exceedsSizeThreshold = totalInputBytes > SOFT_WARNING_BYTES_THRESHOLD
  const exceedsMobileFileCount = isMobileViewport && items.length > SOFT_WARNING_MOBILE_FILE_COUNT
  const showSoftWarning = exceedsSizeThreshold || exceedsMobileFileCount

  const addFiles = useCallback(async (incomingFiles: File[]) => {
    if (incomingFiles.length === 0) return

    const epoch = queueEpochRef.current
    importCounterRef.current += 1
    setIsImporting(true)
    setConversionError(null)

    const validItems: ImageQueueItem[] = []
    const failures: RejectedFileError[] = []

    try {
      const filesToProcess = filterMixedSystemJunk(incomingFiles)

      // Process incoming files sequentially to keep memory usage predictable on mobile devices
      for (const file of filesToProcess) {
        if (!isMountedRef.current || queueEpochRef.current !== epoch) break

        const validation = await validatePdfImageFile(file)
        if (!isMountedRef.current || queueEpochRef.current !== epoch) break

        if (!validation.valid) {
          failures.push({
            id: createUniqueId(),
            fileName: file.name || tr('file-tanpa-nama', 'unnamed-file'),
            size: file.size,
            reason: validation.reason,
          })
          continue
        }

        try {
          let workingFile: File = file
          let workerMime: WorkerPdfImageMime

          if (validation.mimeType === 'image/heic') {
            workingFile = await decodeHeicSafariSafe(file, 'image/jpeg', 0.94)
            workerMime = 'image/jpeg'
          } else {
            workerMime = validation.mimeType
          }

          const thumb = await createDownscaledThumbnail(
            workingFile,
            workerMime,
            urlRegistryRef.current,
            320,
            validation.formatLabel,
          )

          if (!isMountedRef.current || queueEpochRef.current !== epoch) {
            urlRegistryRef.current.revoke(thumb.thumbnailUrl)
            break
          }

          validItems.push({
            id: createUniqueId(),
            file: workingFile,
            name: file.name || `${tr('gambar', 'image')}.${validation.formatLabel.toLowerCase()}`,
            size: file.size,
            mimeType: workerMime,
            formatLabel: validation.formatLabel,
            thumbnailUrl: thumb.thumbnailUrl,
            naturalWidth: thumb.naturalWidth,
            naturalHeight: thumb.naturalHeight,
            rotation: 0,
            needsMainThreadFallback: thumb.usedMainThreadFallback,
          })
        } catch (err) {
          const classified = classifyImageDecodeError(err, {
            isHeic: validation.mimeType === 'image/heic',
            formatLabel: validation.formatLabel,
          })
          failures.push({
            id: createUniqueId(),
            fileName: file.name || tr('file-tanpa-nama', 'unnamed-file'),
            size: file.size,
            reason: classified.message,
          })
        }
      }

      if (!isMountedRef.current || queueEpochRef.current !== epoch) {
        for (const item of validItems) {
          urlRegistryRef.current.revoke(item.thumbnailUrl)
        }
        return
      }

      if (validItems.length > 0) {
        for (const item of validItems) {
          thumbUrlByIdRef.current.set(item.id, item.thumbnailUrl)
        }
        setItems((prev) => [...prev, ...validItems])
        setResult(null)
      }

      if (failures.length > 0) {
        setRejectedFiles((prev) => [...failures, ...prev])
      }
    } finally {
      importCounterRef.current = Math.max(0, importCounterRef.current - 1)
      if (isMountedRef.current && importCounterRef.current === 0) {
        setIsImporting(false)
      }
    }
  }, [])

  const removeItem = useCallback((id: string) => {
    const thumbUrl = thumbUrlByIdRef.current.get(id)
    if (thumbUrl) {
      thumbUrlByIdRef.current.delete(id)
      urlRegistryRef.current.revoke(thumbUrl)
    }
    setItems((prev) => prev.filter((item) => item.id !== id))
    setResult(null)
  }, [])

  const rotateItem = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const nextRotation = ((item.rotation + 90) % 360) as RotationDegrees
        return { ...item, rotation: nextRotation }
      }),
    )
    setResult(null)
  }, [])

  const reorderItems = useCallback((nextOrder: ImageQueueItem[]) => {
    setItems(nextOrder)
    setResult(null)
  }, [])

  const sortByName = useCallback((direction: 'asc' | 'desc') => {
    setItems((prev) => {
      const copy = [...prev]
      copy.sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, 'id', {
          numeric: true,
          sensitivity: 'base',
        })
        return direction === 'asc' ? cmp : -cmp
      })
      return copy
    })
    setResult(null)
  }, [])

  const updateSettings = useCallback((partial: Partial<PdfConversionSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }))
    setResult(null)
  }, [])

  const dismissRejectedFile = useCallback((id: string) => {
    setRejectedFiles((prev) => prev.filter((entry) => entry.id !== id))
  }, [])

  const clearRejectedFiles = useCallback(() => {
    setRejectedFiles([])
  }, [])

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
    activeJobIdRef.current = null
  }, [])

  const cancelConversion = useCallback(() => {
    if (!isConverting) return
    terminateWorker()
    setIsConverting(false)
    setProgress(null)
  }, [isConverting, terminateWorker])

  const clearAll = useCallback(() => {
    queueEpochRef.current += 1
    terminateWorker()
    thumbUrlByIdRef.current.clear()
    urlRegistryRef.current.revokeAll()
    setItems([])
    setRejectedFiles([])
    setResult(null)
    setConversionError(null)
    setIsConverting(false)
    setProgress(null)
    resetName()
  }, [resetName, terminateWorker])

  const runMainThreadPdfBuild = useCallback(
    async (
      jobId: string,
      workerItems: WorkerImageInput[],
      snapshotInputSize: number,
      currentSettings: PdfConversionSettings,
    ) => {
      try {
        const built = await buildPdfOnMainThread(workerItems, currentSettings, {
          isCancelled: () => !isMountedRef.current || activeJobIdRef.current !== jobId,
          onProgress: (info) => {
            if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
            setProgress(info)
          },
          onSkippedFile: (info) => {
            if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
            setRejectedFiles((prev) => [
              {
                id: createUniqueId(),
                fileName: info.fileName,
                size: 0,
                reason: tr(`Dilewati saat konversi: ${info.reason}`, `Skipped during conversion: ${info.reason}`),
              },
              ...prev,
            ])
          },
        })

        if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
        if (built) {
          setResult({
            blob: built.pdfBlob,
            outputSize: built.pdfBlob.size,
            inputSize: snapshotInputSize,
            pageCount: built.pageCount,
            skippedCount: built.skippedCount,
            generatedAt: Date.now(),
          })
        }
      } catch (err) {
        if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
        setConversionError(
          err instanceof Error && err.message
            ? err.message
            : tr('PDF gagal dibuat.', 'The PDF could not be created.'),
        )
      } finally {
        if (isMountedRef.current && activeJobIdRef.current === jobId) {
          activeJobIdRef.current = null
          setIsConverting(false)
          setProgress(null)
        }
      }
    },
    [],
  )

  const convertToPdf = useCallback(() => {
    if (items.length === 0 || isConverting) return

    terminateWorker()
    setConversionError(null)
    setResult(null)
    setIsConverting(true)

    const jobId = createUniqueId()
    activeJobIdRef.current = jobId

    const snapshotInputSize = items.reduce((sum, item) => sum + item.size, 0)
    const workerItems: WorkerImageInput[] = items.map((item) => ({
      id: item.id,
      file: item.file,
      fileName: item.name,
      mimeType: item.mimeType,
      rotation: item.rotation,
    }))

    setProgress({
      current: 0,
      total: workerItems.length,
      fileName: '',
      stage: 'loading-engine',
    })

    // Automatically route through Safari-safe HTMLImageElement + <canvas> fallback if
    // OffscreenCanvas/createImageBitmap is unsupported or any item needed Layer 3 at import.
    const shouldUseMainThread =
      !canUseImageWorker() || items.some((item) => item.needsMainThreadFallback)

    if (shouldUseMainThread) {
      void runMainThreadPdfBuild(jobId, workerItems, snapshotInputSize, settings)
      return
    }

    let worker: Worker
    try {
      worker = new Worker(new URL('../../../workers/image-pdf.worker.ts', import.meta.url), {
        type: 'module',
      })
    } catch {
      void runMainThreadPdfBuild(jobId, workerItems, snapshotInputSize, settings)
      return
    }
    workerRef.current = worker

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (!isMountedRef.current) return
      const msg = event.data
      if (msg.jobId !== activeJobIdRef.current) return

      if (msg.type === 'progress') {
        setProgress({
          current: msg.current,
          total: msg.total,
          fileName: msg.fileName,
          stage: msg.stage,
        })
        return
      }

      if (msg.type === 'skipped-file') {
        setRejectedFiles((prev) => [
          {
            id: createUniqueId(),
            fileName: msg.fileName,
            size: 0,
            reason: tr(`Dilewati saat konversi: ${msg.reason}`, `Skipped during conversion: ${msg.reason}`),
          },
          ...prev,
        ])
        return
      }

      if (msg.type === 'complete') {
        const pdfBlob = new Blob([msg.pdfBytes], { type: 'application/pdf' })
        setResult({
          blob: pdfBlob,
          outputSize: pdfBlob.size,
          inputSize: snapshotInputSize,
          pageCount: msg.pageCount,
          skippedCount: msg.skippedCount,
          generatedAt: Date.now(),
        })
        setIsConverting(false)
        setProgress(null)
        terminateWorker()
        return
      }

      if (msg.type === 'cancelled') {
        setIsConverting(false)
        setProgress(null)
        terminateWorker()
        return
      }

      if (msg.type === 'error') {
        setConversionError(msg.message)
        setIsConverting(false)
        setProgress(null)
        terminateWorker()
      }
    }

    worker.onerror = () => {
      if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
      // Seamless Safari/WebKit fallback if Web Worker throws unexpectedly
      void runMainThreadPdfBuild(jobId, workerItems, snapshotInputSize, settings)
    }

    const request: WorkerRequest = {
      type: 'convert',
      jobId,
      locale: getActiveLocale(),
      items: workerItems,
      settings,
    }
    worker.postMessage(request)
  }, [isConverting, items, runMainThreadPdfBuild, settings, terminateWorker])

  const downloadResult = useCallback(() => {
    if (!result) return
    downloadGenericBlob(result.blob, safeOutputFileName)
  }, [result, safeOutputFileName])

  return {
    items,
    rejectedFiles,
    settings,
    outputFileName,
    defaultBaseName,
    safeOutputFileName,
    setOutputFileName,
    isImporting,
    isConverting,
    progress,
    result,
    conversionError,
    totalInputBytes,
    showSoftWarning,
    exceedsSizeThreshold,
    exceedsMobileFileCount,
    addFiles,
    removeItem,
    rotateItem,
    reorderItems,
    sortByName,
    updateSettings,
    dismissRejectedFile,
    clearRejectedFiles,
    clearAll,
    convertToPdf,
    cancelConversion,
    downloadResult,
  }
}

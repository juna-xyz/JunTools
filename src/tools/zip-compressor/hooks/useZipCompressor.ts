import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  downloadGenericBlob,
  getDefaultStampedFileName,
} from '../../../core/download'
import { extractBaseName, sanitizeFilename } from '../../../core/filename'
import { isSystemJunkFile } from '../../../core/platform'
import { useAutoTimestamp } from '../../../core/preferences'
import { sanitizeZipRelativePath } from '../../../core/zip'
import type {
  ZipCompressionPreset,
  ZipWorkerRequest,
  ZipWorkerResponse,
} from '../../../workers/zip-archive.types'
import type { DroppedFileEntry } from '../folder-drop'
import {
  ZIP_SOFT_WARNING_DESKTOP_BYTES,
  ZIP_SOFT_WARNING_MOBILE_BYTES,
  type ZipArchiveResult,
  type ZipProgressState,
  type ZipQueueItem,
} from '../types'

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(max-width: 767px)').matches
}

function getDefaultZipBaseName(): string {
  return (
    extractBaseName(getDefaultStampedFileName('juntools-archive', 'zip'), 'zip') ||
    'juntools-archive'
  )
}

export function useZipCompressor() {
  const { autoTimestamp } = useAutoTimestamp()
  const defaultBaseName = useMemo(() => getDefaultZipBaseName(), [])
  const [rawItems, setRawItems] = useState<ZipQueueItem[]>([])
  const [preset, setPreset] = useState<ZipCompressionPreset>('smart')
  const [ignoreSystemFiles, setIgnoreSystemFiles] = useState<boolean>(true)
  const [outputFileName, setOutputFileName] = useState<string>(() => defaultBaseName)
  const [isCompressing, setIsCompressing] = useState(false)
  const [progress, setProgress] = useState<ZipProgressState | null>(null)
  const [result, setResult] = useState<ZipArchiveResult | null>(null)
  const [workerError, setWorkerError] = useState<string | null>(null)
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(detectMobileViewport)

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

    return () => {
      isMountedRef.current = false
      activeJobIdRef.current = null
      mediaQuery.removeEventListener('change', handleChange)
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
    }
  }, [])

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
    activeJobIdRef.current = null
  }, [])

  const activeItems = useMemo(
    () => (ignoreSystemFiles ? rawItems.filter((item) => !item.isSystemJunk) : rawItems),
    [rawItems, ignoreSystemFiles],
  )

  const ignoredSystemCount = useMemo(
    () => (ignoreSystemFiles ? rawItems.filter((item) => item.isSystemJunk).length : 0),
    [rawItems, ignoreSystemFiles],
  )

  const totalActiveBytes = useMemo(
    () => activeItems.reduce((sum, item) => sum + item.size, 0),
    [activeItems],
  )

  const softWarningThreshold = isMobileViewport
    ? ZIP_SOFT_WARNING_MOBILE_BYTES
    : ZIP_SOFT_WARNING_DESKTOP_BYTES
  const showSoftWarning = totalActiveBytes > softWarningThreshold

  const timestampDate = useMemo(
    () => (result ? new Date(result.completedAt) : undefined),
    [result],
  )

  const safeOutputFileName = useMemo(
    () =>
      sanitizeFilename(outputFileName, 'zip', {
        fallbackBase: defaultBaseName,
        includeTimestamp: autoTimestamp,
        timestampDate,
      }),
    [autoTimestamp, defaultBaseName, outputFileName, timestampDate],
  )

  const addEntries = useCallback((entries: readonly DroppedFileEntry[]) => {
    if (entries.length === 0) return

    const nextItems: ZipQueueItem[] = entries.map((entry) => {
      const normalizedRel = (entry.relativePath || entry.file.name || 'file').normalize('NFC')
      const displayPath = sanitizeZipRelativePath(normalizedRel)
      return {
        id: createId(),
        file: entry.file,
        name: (entry.file.name || 'file').normalize('NFC'),
        relativePath: normalizedRel,
        size: Math.max(0, entry.file.size),
        isSystemJunk: isSystemJunkFile(normalizedRel) || isSystemJunkFile(displayPath),
      }
    })

    setRawItems((prev) => [...prev, ...nextItems])
    setResult(null)
    setWorkerError(null)
  }, [])

  const removeItem = useCallback((id: string) => {
    setRawItems((prev) => prev.filter((item) => item.id !== id))
    setResult(null)
  }, [])

  const clearAll = useCallback(() => {
    terminateWorker()
    setRawItems([])
    setResult(null)
    setProgress(null)
    setWorkerError(null)
    setIsCompressing(false)
    setOutputFileName(getDefaultZipBaseName())
  }, [terminateWorker])

  const updatePreset = useCallback((nextPreset: ZipCompressionPreset) => {
    setPreset(nextPreset)
    setResult(null)
  }, [])

  const toggleIgnoreSystemFiles = useCallback((checked: boolean) => {
    setIgnoreSystemFiles(checked)
    setResult(null)
  }, [])

  const cancelCompression = useCallback(() => {
    const jobId = activeJobIdRef.current
    if (workerRef.current && jobId) {
      const msg: ZipWorkerRequest = { type: 'cancel', jobId }
      workerRef.current.postMessage(msg)
    }
    terminateWorker()
    setIsCompressing(false)
    setProgress(null)
  }, [terminateWorker])

  const startCompression = useCallback(() => {
    if (activeItems.length === 0 || isCompressing) return

    terminateWorker()
    setWorkerError(null)
    setResult(null)
    setIsCompressing(true)

    const jobId = createId()
    activeJobIdRef.current = jobId

    setProgress({
      stage: 'reading',
      current: 0,
      total: activeItems.length,
      percent: 1,
      fileName: activeItems[0]?.name || '',
    })

    const worker = new Worker(
      new URL('../../../workers/zip-archive.worker.ts', import.meta.url),
      { type: 'module' },
    )
    workerRef.current = worker

    worker.onmessage = (event: MessageEvent<ZipWorkerResponse>) => {
      if (!isMountedRef.current) return
      const msg = event.data
      if (msg.jobId !== activeJobIdRef.current) return

      if (msg.type === 'progress') {
        setProgress({
          stage: msg.stage,
          current: msg.current,
          total: msg.total,
          percent: msg.percent,
          fileName: msg.fileName,
        })
        return
      }

      if (msg.type === 'complete') {
        const blob = new Blob([msg.zipBuffer], { type: 'application/zip' })
        setResult({
          blob,
          includedCount: msg.includedCount,
          originalBytes: msg.originalBytes,
          zipBytes: msg.zipBytes,
          skippedFiles: msg.skippedFiles,
          entryNames: msg.entryNames,
          preset,
          completedAt: Date.now(),
        })
        setIsCompressing(false)
        setProgress(null)
        terminateWorker()
        return
      }

      if (msg.type === 'cancelled') {
        setIsCompressing(false)
        setProgress(null)
        terminateWorker()
        return
      }

      if (msg.type === 'error') {
        setWorkerError(msg.message)
        setIsCompressing(false)
        setProgress(null)
        terminateWorker()
      }
    }

    worker.onerror = (err) => {
      if (!isMountedRef.current) return
      setWorkerError(err.message || 'Gagal menjalankan Web Worker kompresi ZIP.')
      setIsCompressing(false)
      setProgress(null)
      terminateWorker()
    }

    const request: ZipWorkerRequest = {
      type: 'compress',
      jobId,
      preset,
      items: activeItems.map((item) => ({
        id: item.id,
        file: item.file,
        relativePath: item.relativePath,
      })),
    }

    worker.postMessage(request)
  }, [activeItems, isCompressing, preset, terminateWorker])

  const downloadResult = useCallback(() => {
    if (!result) return
    downloadGenericBlob(result.blob, safeOutputFileName)
  }, [result, safeOutputFileName])

  return {
    rawItems,
    activeItems,
    ignoredSystemCount,
    totalActiveBytes,
    preset,
    ignoreSystemFiles,
    outputFileName,
    defaultBaseName,
    safeOutputFileName,
    isCompressing,
    progress,
    result,
    workerError,
    showSoftWarning,
    softWarningThreshold,
    setOutputFileName,
    addEntries,
    removeItem,
    clearAll,
    updatePreset,
    toggleIgnoreSystemFiles,
    startCompression,
    cancelCompression,
    downloadResult,
  }
}

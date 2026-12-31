import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadGenericBlob } from '../../../core/download'
import { extractBaseName, sanitizeFilename } from '../../../core/filename'
import { isPhoneScreen } from '../../../core/limits'
import { getActiveLocale, tr } from '../../../core/locale'
import { isSystemJunkFile } from '../../../core/platform'
import { useAutoTimestamp, useT } from '../../../core/preferences'
import { useSuggestedName } from '../../../core/useSuggestedName'
import { sanitizeZipRelativePath } from '../../../core/zip'
import type {
  ZipCompressionPreset,
  ZipWorkerRequest,
  ZipWorkerResponse,
} from '../../../workers/zip-archive.types'
import {
  extractEntriesFromDataTransfer,
  extractEntriesFromFileList,
  type DropScanResult,
} from '../folder-drop'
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

/** The one file or folder that holds everything names the archive; `''` when there are several. */
function commonSourceName(items: readonly ZipQueueItem[]): string {
  const topNames = new Set(items.map((item) => item.displayPath.split('/')[0]))
  const [topName] = topNames
  if (topNames.size !== 1 || !topName) return ''
  const isFolder = items.some((item) => item.file === null || item.displayPath.includes('/'))
  return isFolder ? topName : extractBaseName(topName)
}

export function useZipCompressor() {
  const { pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const [rawItems, setRawItems] = useState<ZipQueueItem[]>([])
  const [preset, setPreset] = useState<ZipCompressionPreset>('smart')
  const [ignoreSystemFiles, setIgnoreSystemFiles] = useState<boolean>(true)
  const [isCompressing, setIsCompressing] = useState(false)
  const [progress, setProgress] = useState<ZipProgressState | null>(null)
  const [result, setResult] = useState<ZipArchiveResult | null>(null)
  const [workerError, setWorkerError] = useState<string | null>(null)
  /** Paths left out of the last add; an empty list means it brought nothing at all. */
  const [addNotice, setAddNotice] = useState<string[] | null>(null)
  const [activeScans, setActiveScans] = useState(0)
  const isScanning = activeScans > 0

  const workerRef = useRef<Worker | null>(null)
  const activeJobIdRef = useRef<string | null>(null)
  const isMountedRef = useRef(true)
  const scanControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      activeJobIdRef.current = null
      scanControllerRef.current?.abort()
      scanControllerRef.current = null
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

  const sourceName = useMemo(() => commonSourceName(activeItems), [activeItems])
  const defaultBaseName = sourceName || pick('arsip', 'archive')
  const { name: outputFileName, setName: setOutputFileName, resetName } = useSuggestedName(defaultBaseName)

  const ignoredSystemCount = useMemo(
    () => (ignoreSystemFiles ? rawItems.filter((item) => item.isSystemJunk).length : 0),
    [rawItems, ignoreSystemFiles],
  )

  const totalActiveBytes = useMemo(
    () => activeItems.reduce((sum, item) => sum + item.size, 0),
    [activeItems],
  )

  const activeFileCount = useMemo(
    () => activeItems.filter((item) => item.file !== null).length,
    [activeItems],
  )

  const softWarningThreshold = isPhoneScreen()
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

  const addScanResult = useCallback(({ entries, unreadable }: DropScanResult) => {
    setAddNotice(entries.length === 0 || unreadable.length > 0 ? unreadable : null)
    if (entries.length === 0) return

    const nextItems: ZipQueueItem[] = entries.map(({ file, relativePath }) => {
      const displayPath = sanitizeZipRelativePath(relativePath)
      return {
        id: createId(),
        file,
        relativePath,
        displayPath,
        size: file?.size ?? 0,
        isSystemJunk: isSystemJunkFile(relativePath) || isSystemJunkFile(displayPath),
      }
    })

    setRawItems((prev) => [...prev, ...nextItems])
    setResult(null)
    setWorkerError(null)
  }, [])

  const addPickedFiles = useCallback(
    (files: FileList | readonly File[]) => {
      addScanResult({ entries: extractEntriesFromFileList(files), unreadable: [] })
    },
    [addScanResult],
  )

  const addDropped = useCallback(
    async (dataTransfer: DataTransfer) => {
      scanControllerRef.current ??= new AbortController()
      const { signal } = scanControllerRef.current
      setActiveScans((count) => count + 1)
      try {
        const scan = await extractEntriesFromDataTransfer(dataTransfer, signal)
        // Cleared while the folder was still being read: these files are no longer wanted
        if (!signal.aborted) {
          addScanResult(scan)
        }
      } finally {
        if (isMountedRef.current) {
          setActiveScans((count) => count - 1)
        }
      }
    },
    [addScanResult],
  )

  const removeItem = useCallback((id: string) => {
    setRawItems((prev) => prev.filter((item) => item.id !== id))
    setResult(null)
    setWorkerError(null)
  }, [])

  const clearAll = useCallback(() => {
    terminateWorker()
    scanControllerRef.current?.abort()
    scanControllerRef.current = null
    setRawItems([])
    setResult(null)
    setProgress(null)
    setWorkerError(null)
    setAddNotice(null)
    setIsCompressing(false)
    resetName()
  }, [resetName, terminateWorker])

  const updatePreset = useCallback((nextPreset: ZipCompressionPreset) => {
    setPreset(nextPreset)
    setResult(null)
    setWorkerError(null)
  }, [])

  const toggleIgnoreSystemFiles = useCallback((checked: boolean) => {
    setIgnoreSystemFiles(checked)
    setResult(null)
    setWorkerError(null)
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
    if (activeItems.length === 0 || isCompressing || isScanning) return

    terminateWorker()
    setWorkerError(null)
    setResult(null)
    setIsCompressing(true)

    const jobId = createId()
    activeJobIdRef.current = jobId

    setProgress({
      stage: 'reading',
      current: 0,
      total: activeFileCount,
      percent: 1,
      fileName: activeItems[0]?.displayPath ?? '',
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
        setResult({
          blob: msg.zipBlob,
          includedCount: msg.includedCount,
          folderCount: msg.folderCount,
          originalBytes: msg.originalBytes,
          zipBytes: msg.zipBlob.size,
          skippedFiles: msg.skippedFiles,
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

    const handleWorkerFailure = () => {
      if (!isMountedRef.current || workerRef.current !== worker) return
      setWorkerError(
        tr(
          'Proses ZIP gagal dijalankan. Muat ulang halaman lalu coba lagi.',
          'The ZIP process could not run. Reload the page and try again.',
        ),
      )
      setIsCompressing(false)
      setProgress(null)
      terminateWorker()
    }
    worker.onerror = handleWorkerFailure
    worker.onmessageerror = handleWorkerFailure

    const request: ZipWorkerRequest = {
      type: 'compress',
      jobId,
      preset,
      locale: getActiveLocale(),
      items: activeItems.map(({ file, relativePath, size }) => ({ file, relativePath, size })),
    }

    worker.postMessage(request)
  }, [activeFileCount, activeItems, isCompressing, isScanning, preset, terminateWorker])

  const downloadResult = useCallback(() => {
    if (!result) return
    downloadGenericBlob(result.blob, safeOutputFileName)
  }, [result, safeOutputFileName])

  return {
    rawItems,
    activeItems,
    activeFileCount,
    ignoredSystemCount,
    totalActiveBytes,
    preset,
    ignoreSystemFiles,
    outputFileName,
    defaultBaseName,
    safeOutputFileName,
    isCompressing,
    isScanning,
    progress,
    result,
    workerError,
    addNotice,
    showSoftWarning,
    softWarningThreshold,
    setOutputFileName,
    addPickedFiles,
    addDropped,
    removeItem,
    clearAll,
    updatePreset,
    toggleIgnoreSystemFiles,
    startCompression,
    cancelCompression,
    downloadResult,
  }
}

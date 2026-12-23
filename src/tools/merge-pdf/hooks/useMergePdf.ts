import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadGenericBlob, getDefaultStampedFileName } from '../../../core/download'
import { extractBaseName, sanitizeFilename } from '../../../core/filename'
import { validatePdfFile } from '../../../core/file-validator'
import { getActiveLocale, tr } from '../../../core/locale'
import { filterMixedSystemJunk } from '../../../core/platform'
import { useAutoTimestamp } from '../../../core/preferences'
import type {
  PdfToolsWorkerRequest,
  PdfToolsWorkerResponse,
} from '../../../workers/pdf-tools.types'
import type { MergePdfQueueItem, MergePdfRejectedFile, MergePdfResult } from '../types'

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function getDefaultMergeBaseName(): string {
  return (
    extractBaseName(getDefaultStampedFileName('juntools-merged', 'pdf'), 'pdf') ||
    'juntools-merged'
  )
}

export function useMergePdf() {
  const { autoTimestamp } = useAutoTimestamp()
  const defaultBaseName = useMemo(() => getDefaultMergeBaseName(), [])
  const [items, setItems] = useState<MergePdfQueueItem[]>([])
  const [rejectedFiles, setRejectedFiles] = useState<MergePdfRejectedFile[]>([])
  const [outputFileName, setOutputFileName] = useState<string>(() => defaultBaseName)
  const [isImporting, setIsImporting] = useState(false)
  const [isMerging, setIsMerging] = useState(false)
  const [progress, setProgress] = useState<{
    current: number
    total: number
    label: string
  } | null>(null)
  const [result, setResult] = useState<MergePdfResult | null>(null)
  const [mergeError, setMergeError] = useState<string | null>(null)

  const workerRef = useRef<Worker | null>(null)
  const activeJobIdRef = useRef<string | null>(null)
  const pendingInspectAbortsRef = useRef<Set<(reason: string) => void>>(new Set())
  const importCounterRef = useRef(0)
  const queueEpochRef = useRef(0)
  const isMountedRef = useRef(true)

  const ensureWorker = useCallback(() => {
    if (!workerRef.current) {
      workerRef.current = new Worker(
        new URL('../../../workers/pdf-tools.worker.ts', import.meta.url),
        { type: 'module' },
      )
    }
    return workerRef.current
  }, [])

  const terminateWorker = useCallback(() => {
    const aborts = Array.from(pendingInspectAbortsRef.current)
    pendingInspectAbortsRef.current.clear()
    for (const abort of aborts) {
      abort(tr('Pemeriksaan PDF dibatalkan.', 'PDF check cancelled.'))
    }
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
    activeJobIdRef.current = null
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      queueEpochRef.current += 1
      terminateWorker()
    }
  }, [terminateWorker])

  const inspectPdfPageCount = useCallback(
    (file: File): Promise<number> => {
      const worker = ensureWorker()
      return new Promise<number>((resolve, reject) => {
        const jobId = createId()
        let settled = false

        const cleanup = () => {
          worker.removeEventListener('message', handleMessage)
          worker.removeEventListener('error', handleError)
        }

        const settle = (fn: () => void) => {
          if (settled) return
          settled = true
          cleanup()
          pendingInspectAbortsRef.current.delete(abortPending)
          fn()
        }

        const abortPending = (reason: string) => {
          settle(() => reject(new Error(reason)))
        }

        const handleMessage = (event: MessageEvent<PdfToolsWorkerResponse>) => {
          const msg = event.data
          if (msg.jobId !== jobId) return
          if (msg.type === 'inspect-result') {
            settle(() => resolve(msg.pageCount))
          } else if (msg.type === 'error') {
            settle(() => reject(new Error(msg.message)))
          } else {
            settle(() => reject(new Error(tr('PDF tidak bisa diproses. Muat ulang halaman lalu coba lagi.', 'The PDF could not be processed. Reload the page and try again.'))))
          }
        }

        const handleError = () => {
          if (workerRef.current === worker) {
            workerRef.current.terminate()
            workerRef.current = null
          }
          settle(() => reject(new Error(tr('PDF tidak bisa diproses. Muat ulang halaman lalu coba lagi.', 'The PDF could not be processed. Reload the page and try again.'))))
        }

        pendingInspectAbortsRef.current.add(abortPending)
        worker.addEventListener('message', handleMessage)
        worker.addEventListener('error', handleError)

        try {
          const request: PdfToolsWorkerRequest = { type: 'inspect', jobId, file, locale: getActiveLocale() }
          worker.postMessage(request)
        } catch (postErr) {
          if (workerRef.current === worker) {
            workerRef.current.terminate()
            workerRef.current = null
          }
          settle(() =>
            reject(
              postErr instanceof Error
                ? postErr
                : new Error(tr('PDF tidak bisa diproses. Muat ulang halaman lalu coba lagi.', 'The PDF could not be processed. Reload the page and try again.')),
            ),
          )
        }
      })
    },
    [ensureWorker],
  )

  const timestampDate = useMemo(
    () => (result ? new Date(result.completedAt) : undefined),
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

  const addFiles = useCallback(
    async (incoming: File[]) => {
      if (incoming.length === 0) return

      const epoch = queueEpochRef.current
      importCounterRef.current += 1
      setIsImporting(true)
      setMergeError(null)

      const valid: MergePdfQueueItem[] = []
      const rejected: MergePdfRejectedFile[] = []

      try {
        const filesToProcess = filterMixedSystemJunk(incoming)

        for (const file of filesToProcess) {
          if (!isMountedRef.current || queueEpochRef.current !== epoch) break

          const validation = await validatePdfFile(file)
          if (!isMountedRef.current || queueEpochRef.current !== epoch) break

          if (!validation.valid) {
            rejected.push({
              id: createId(),
              fileName: file.name || tr('file-tanpa-nama.pdf', 'unnamed-file.pdf'),
              size: file.size,
              reason: validation.reason,
            })
            continue
          }

          try {
            const pageCount = await inspectPdfPageCount(file)
            if (!isMountedRef.current || queueEpochRef.current !== epoch) break

            valid.push({
              id: createId(),
              file,
              name: file.name || 'dokumen.pdf',
              size: file.size,
              pageCount,
            })
          } catch (err) {
            if (!isMountedRef.current || queueEpochRef.current !== epoch) break
            rejected.push({
              id: createId(),
              fileName: file.name || tr('file-tanpa-nama.pdf', 'unnamed-file.pdf'),
              size: file.size,
              reason:
                err instanceof Error && err.message
                  ? err.message
                  : tr('File PDF rusak atau tidak dapat dibuka.', 'The PDF is damaged or cannot be opened.'),
            })
          }
        }

        if (!isMountedRef.current || queueEpochRef.current !== epoch) return

        if (valid.length > 0) {
          setItems((prev) => [...prev, ...valid])
          setResult(null)
        }
        if (rejected.length > 0) {
          setRejectedFiles((prev) => [...rejected, ...prev])
        }
      } finally {
        importCounterRef.current = Math.max(0, importCounterRef.current - 1)
        if (isMountedRef.current && importCounterRef.current === 0) {
          setIsImporting(false)
        }
      }
    },
    [inspectPdfPageCount],
  )

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
    setResult(null)
  }, [])

  const reorderItems = useCallback((next: MergePdfQueueItem[]) => {
    setItems(next)
    setResult(null)
  }, [])

  const sortByName = useCallback((dir: 'asc' | 'desc') => {
    setItems((prev) => {
      const copy = [...prev]
      copy.sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' })
        return dir === 'asc' ? cmp : -cmp
      })
      return copy
    })
    setResult(null)
  }, [])

  const dismissRejected = useCallback((id: string) => {
    setRejectedFiles((prev) => prev.filter((r) => r.id !== id))
  }, [])

  const clearRejected = useCallback(() => {
    setRejectedFiles([])
  }, [])

  const cancelMerge = useCallback(() => {
    if (!isMerging) return
    terminateWorker()
    setIsMerging(false)
    setProgress(null)
  }, [isMerging, terminateWorker])

  const clearAll = useCallback(() => {
    queueEpochRef.current += 1
    terminateWorker()
    setItems([])
    setRejectedFiles([])
    setResult(null)
    setMergeError(null)
    setIsMerging(false)
    setProgress(null)
    setOutputFileName(getDefaultMergeBaseName())
  }, [terminateWorker])

  const mergeAll = useCallback(() => {
    if (items.length < 2 || isMerging) return

    setMergeError(null)
    setResult(null)
    setIsMerging(true)

    const jobId = createId()
    activeJobIdRef.current = jobId
    const snapshotInputSize = items.reduce((sum, item) => sum + item.size, 0)
    const snapshotFileCount = items.length

    setProgress({ current: 0, total: items.length, label: tr('Menyiapkan mesin PDF lokal…', 'Preparing the local PDF engine…') })

    const worker = ensureWorker()

    const handleMessage = (event: MessageEvent<PdfToolsWorkerResponse>) => {
      if (!isMountedRef.current) return
      const msg = event.data
      if (msg.jobId !== activeJobIdRef.current) return

      if (msg.type === 'progress') {
        setProgress({ current: msg.current, total: msg.total, label: msg.label })
        return
      }

      if (msg.type === 'merge-complete') {
        cleanup()
        activeJobIdRef.current = null
        const blob = new Blob([msg.pdfBytes], { type: 'application/pdf' })
        setResult({
          blob,
          outputSize: blob.size,
          inputSize: snapshotInputSize,
          pageCount: msg.pageCount,
          fileCount: snapshotFileCount,
          completedAt: Date.now(),
        })
        setIsMerging(false)
        setProgress(null)
        return
      }

      if (msg.type === 'cancelled') {
        cleanup()
        activeJobIdRef.current = null
        setIsMerging(false)
        setProgress(null)
        return
      }

      if (msg.type === 'error') {
        cleanup()
        activeJobIdRef.current = null
        setMergeError(msg.message)
        setIsMerging(false)
        setProgress(null)
      }
    }

    const handleError = () => {
      cleanup()
      if (!isMountedRef.current) return
      setMergeError(tr('PDF tidak bisa diproses. Muat ulang halaman lalu coba lagi.', 'The PDF could not be processed. Reload the page and try again.'))
      setIsMerging(false)
      setProgress(null)
      terminateWorker()
    }

    const cleanup = () => {
      worker.removeEventListener('message', handleMessage)
      worker.removeEventListener('error', handleError)
    }

    worker.addEventListener('message', handleMessage)
    worker.addEventListener('error', handleError)

    const request: PdfToolsWorkerRequest = {
      type: 'merge',
      locale: getActiveLocale(),
      jobId,
      items: items.map((item) => ({
        id: item.id,
        file: item.file,
        fileName: item.name,
      })),
    }
    worker.postMessage(request)
  }, [ensureWorker, isMerging, items, terminateWorker])

  const downloadResult = useCallback(() => {
    if (!result) return
    downloadGenericBlob(result.blob, safeOutputFileName)
  }, [result, safeOutputFileName])

  const totals = useMemo(() => {
    const bytes = items.reduce((sum, item) => sum + item.size, 0)
    const pages = items.reduce((sum, item) => sum + item.pageCount, 0)
    return { bytes, pages }
  }, [items])

  return {
    items,
    rejectedFiles,
    outputFileName,
    defaultBaseName,
    safeOutputFileName,
    setOutputFileName,
    totals,
    isImporting,
    isMerging,
    progress,
    result,
    mergeError,
    addFiles,
    removeItem,
    reorderItems,
    sortByName,
    dismissRejected,
    clearRejected,
    clearAll,
    mergeAll,
    cancelMerge,
    downloadResult,
  }
}

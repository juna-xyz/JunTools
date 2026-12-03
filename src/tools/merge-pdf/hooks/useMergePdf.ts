import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadBlob, getDefaultStampedFileName } from '../../../core/download'
import { validatePdfFile } from '../../../core/file-validator'
import { filterMixedSystemJunk } from '../../../core/platform'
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

function inspectPdfPageCount(worker: Worker, file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const jobId = createId()

    const handleMessage = (event: MessageEvent<PdfToolsWorkerResponse>) => {
      const msg = event.data
      if (msg.jobId !== jobId) return
      cleanup()
      if (msg.type === 'inspect-result') {
        resolve(msg.pageCount)
      } else if (msg.type === 'error') {
        reject(new Error(msg.message))
      } else {
        reject(new Error('Gagal membaca jumlah halaman PDF.'))
      }
    }

    const handleError = (err: ErrorEvent) => {
      cleanup()
      reject(new Error(err.message || 'Gagal membaca file PDF.'))
    }

    const cleanup = () => {
      worker.removeEventListener('message', handleMessage)
      worker.removeEventListener('error', handleError)
    }

    worker.addEventListener('message', handleMessage)
    worker.addEventListener('error', handleError)

    const request: PdfToolsWorkerRequest = { type: 'inspect', jobId, file }
    worker.postMessage(request)
  })
}

export function useMergePdf() {
  const [items, setItems] = useState<MergePdfQueueItem[]>([])
  const [rejectedFiles, setRejectedFiles] = useState<MergePdfRejectedFile[]>([])
  const [outputFileName, setOutputFileName] = useState<string>(() =>
    getDefaultStampedFileName('juntools-merged', 'pdf'),
  )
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
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
    }
  }, [])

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
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
    activeJobIdRef.current = null
  }, [])

  const addFiles = useCallback(
    async (incoming: File[]) => {
      if (incoming.length === 0) return

      setIsImporting(true)
      setMergeError(null)

      const valid: MergePdfQueueItem[] = []
      const rejected: MergePdfRejectedFile[] = []

      const filesToProcess = filterMixedSystemJunk(incoming)

      for (const file of filesToProcess) {
        if (!isMountedRef.current) break

        const validation = await validatePdfFile(file)
        if (!validation.valid) {
          rejected.push({
            id: createId(),
            fileName: file.name || 'file-tanpa-nama.pdf',
            size: file.size,
            reason: validation.reason,
          })
          continue
        }

        try {
          const worker = ensureWorker()
          const pageCount = await inspectPdfPageCount(worker, file)
          if (!isMountedRef.current) break

          valid.push({
            id: createId(),
            file,
            name: file.name || 'dokumen.pdf',
            size: file.size,
            pageCount,
          })
        } catch (err) {
          rejected.push({
            id: createId(),
            fileName: file.name || 'file-tanpa-nama.pdf',
            size: file.size,
            reason:
              err instanceof Error && err.message
                ? err.message
                : 'File PDF korup atau tidak dapat dibuka.',
          })
        }
      }

      if (!isMountedRef.current) return

      if (valid.length > 0) {
        setItems((prev) => [...prev, ...valid])
        setResult(null)
      }
      if (rejected.length > 0) {
        setRejectedFiles((prev) => [...rejected, ...prev])
      }
      setIsImporting(false)
    },
    [ensureWorker],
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
    terminateWorker()
    setItems([])
    setRejectedFiles([])
    setResult(null)
    setMergeError(null)
    setIsMerging(false)
    setProgress(null)
    setOutputFileName(getDefaultStampedFileName('juntools-merged', 'pdf'))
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

    setProgress({ current: 0, total: items.length, label: 'Menyiapkan mesin PDF lokal…' })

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
        const blob = new Blob([msg.pdfBytes], { type: 'application/pdf' })
        setResult({
          blob,
          outputSize: blob.size,
          inputSize: snapshotInputSize,
          pageCount: msg.pageCount,
          fileCount: snapshotFileCount,
        })
        setIsMerging(false)
        setProgress(null)
        return
      }

      if (msg.type === 'cancelled') {
        cleanup()
        setIsMerging(false)
        setProgress(null)
        return
      }

      if (msg.type === 'error') {
        cleanup()
        setMergeError(msg.message)
        setIsMerging(false)
        setProgress(null)
      }
    }

    const handleError = (err: ErrorEvent) => {
      cleanup()
      if (!isMountedRef.current) return
      setMergeError(err.message || 'Terjadi kesalahan pada Web Worker saat menggabungkan PDF.')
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
    downloadBlob(result.blob, outputFileName)
  }, [outputFileName, result])

  const totals = useMemo(() => {
    const bytes = items.reduce((sum, item) => sum + item.size, 0)
    const pages = items.reduce((sum, item) => sum + item.pageCount, 0)
    return { bytes, pages }
  }, [items])

  return {
    items,
    rejectedFiles,
    outputFileName,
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

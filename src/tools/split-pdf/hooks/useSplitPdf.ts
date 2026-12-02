import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  downloadBlob,
  downloadGenericBlob,
  sanitizeFileNameWithExt,
} from '../../../core/download'
import { validatePdfFile } from '../../../core/file-validator'
import { createZipBlob } from '../../../core/zip'
import type {
  PdfToolsWorkerRequest,
  PdfToolsWorkerResponse,
} from '../../../workers/pdf-tools.types'
import { parsePageRangeExpression } from '../page-range'

export type SplitMode = 'range' | 'all'

export interface LoadedSplitPdf {
  file: File
  name: string
  size: number
  pageCount: number
}

export type SplitResult =
  | {
      kind: 'pdf'
      blob: Blob
      pageCount: number
      outputSize: number
      fileName: string
    }
  | {
      kind: 'zip'
      blob: Blob
      pageCount: number
      outputSize: number
      fileName: string
    }

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function useSplitPdf() {
  const [pdf, setPdf] = useState<LoadedSplitPdf | null>(null)
  const [mode, setMode] = useState<SplitMode>('range')
  const [rangeExpression, setRangeExpression] = useState('')
  const [outputFileName, setOutputFileName] = useState('')
  const [isLoadingFile, setIsLoadingFile] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState<{
    current: number
    total: number
    label: string
  } | null>(null)
  const [result, setResult] = useState<SplitResult | null>(null)
  const [error, setError] = useState<string | null>(null)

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

  const loadFile = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file) return

      setIsLoadingFile(true)
      setError(null)
      setResult(null)

      const validation = await validatePdfFile(file)
      if (!isMountedRef.current) return
      if (!validation.valid) {
        setError(validation.reason)
        setIsLoadingFile(false)
        return
      }

      try {
        const worker = ensureWorker()
        const jobId = createId()
        const pageCount = await new Promise<number>((resolve, reject) => {
          const onMsg = (event: MessageEvent<PdfToolsWorkerResponse>) => {
            const msg = event.data
            if (msg.jobId !== jobId) return
            cleanup()
            if (msg.type === 'inspect-result') {
              resolve(msg.pageCount)
            } else if (msg.type === 'error') {
              reject(new Error(msg.message))
            } else {
              reject(new Error('Gagal membaca dokumen PDF.'))
            }
          }
          const onErr = (err: ErrorEvent) => {
            cleanup()
            reject(new Error(err.message || 'Worker gagal memeriksa PDF.'))
          }
          const cleanup = () => {
            worker.removeEventListener('message', onMsg)
            worker.removeEventListener('error', onErr)
          }
          worker.addEventListener('message', onMsg)
          worker.addEventListener('error', onErr)

          const req: PdfToolsWorkerRequest = { type: 'inspect', jobId, file }
          worker.postMessage(req)
        })

        if (!isMountedRef.current) return

        const stem = file.name.replace(/\.pdf$/i, '').trim() || 'document'
        setPdf({
          file,
          name: file.name || 'document.pdf',
          size: file.size,
          pageCount,
        })
        setRangeExpression(pageCount > 1 ? `1-${Math.min(3, pageCount)}` : '1')
        setOutputFileName(sanitizeFileNameWithExt(`${stem}-extracted`, 'pdf'))
      } catch (err) {
        if (!isMountedRef.current) return
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Dokumen PDF rusak atau tidak dapat dibaca.',
        )
      } finally {
        if (isMountedRef.current) {
          setIsLoadingFile(false)
        }
      }
    },
    [ensureWorker],
  )

  const parsedRange = useMemo(() => {
    if (!pdf) return null
    return parsePageRangeExpression(rangeExpression, pdf.pageCount)
  }, [pdf, rangeExpression])

  const changeMode = useCallback((nextMode: SplitMode) => {
    setMode(nextMode)
    setResult(null)
    setError(null)
  }, [])

  const updateRangeExpression = useCallback((val: string) => {
    setRangeExpression(val)
    setResult(null)
  }, [])

  const cancelProcessing = useCallback(() => {
    if (!isProcessing) return
    terminateWorker()
    setIsProcessing(false)
    setProgress(null)
  }, [isProcessing, terminateWorker])

  const reset = useCallback(() => {
    terminateWorker()
    setPdf(null)
    setRangeExpression('')
    setOutputFileName('')
    setResult(null)
    setError(null)
    setIsProcessing(false)
    setProgress(null)
  }, [terminateWorker])

  const executeSplit = useCallback(() => {
    if (!pdf || isProcessing) return

    if (mode === 'range' && (!parsedRange || !parsedRange.valid)) {
      setError(parsedRange && !parsedRange.valid ? parsedRange.error : 'Rentang tidak valid.')
      return
    }

    setError(null)
    setResult(null)
    setIsProcessing(true)

    const jobId = createId()
    activeJobIdRef.current = jobId
    const worker = ensureWorker()

    setProgress({
      current: 0,
      total: mode === 'range' && parsedRange?.valid ? parsedRange.pages.length : pdf.pageCount,
      label: 'Memproses dokumen PDF…',
    })

    const handleMessage = (event: MessageEvent<PdfToolsWorkerResponse>) => {
      if (!isMountedRef.current) return
      const msg = event.data
      if (msg.jobId !== activeJobIdRef.current) return

      if (msg.type === 'progress') {
        setProgress({ current: msg.current, total: msg.total, label: msg.label })
        return
      }

      if (msg.type === 'split-range-complete') {
        cleanup()
        const blob = new Blob([msg.pdfBytes], { type: 'application/pdf' })
        setResult({
          kind: 'pdf',
          blob,
          pageCount: msg.pageCount,
          outputSize: blob.size,
          fileName: outputFileName || `${pdf.name.replace(/\.pdf$/i, '')}-extracted.pdf`,
        })
        setIsProcessing(false)
        setProgress(null)
        return
      }

      if (msg.type === 'split-all-complete') {
        cleanup()
        setProgress({
          current: msg.pages.length,
          total: msg.pages.length,
          label: `Mengemas ${msg.pages.length} file PDF ke dalam .zip…`,
        })
        const entries = msg.pages.map((p) => ({
          name: p.fileName,
          data: new Uint8Array(p.bytes),
        }))
        createZipBlob(entries, 0)
          .then((zipBlob) => {
            if (!isMountedRef.current) return
            const stem = pdf.name.replace(/\.pdf$/i, '').trim() || 'document'
            setResult({
              kind: 'zip',
              blob: zipBlob,
              pageCount: msg.pages.length,
              outputSize: zipBlob.size,
              fileName: sanitizeFileNameWithExt(`${stem}-pages`, 'zip'),
            })
            setIsProcessing(false)
            setProgress(null)
          })
          .catch((zipErr: unknown) => {
            if (!isMountedRef.current) return
            setError(
              zipErr instanceof Error && zipErr.message
                ? zipErr.message
                : 'Gagal membuat arsip ZIP.',
            )
            setIsProcessing(false)
            setProgress(null)
          })
        return
      }

      if (msg.type === 'cancelled') {
        cleanup()
        setIsProcessing(false)
        setProgress(null)
        return
      }

      if (msg.type === 'error') {
        cleanup()
        setError(msg.message)
        setIsProcessing(false)
        setProgress(null)
      }
    }

    const handleError = (err: ErrorEvent) => {
      cleanup()
      if (!isMountedRef.current) return
      setError(err.message || 'Terjadi kesalahan saat memisahkan PDF.')
      setIsProcessing(false)
      setProgress(null)
      terminateWorker()
    }

    const cleanup = () => {
      worker.removeEventListener('message', handleMessage)
      worker.removeEventListener('error', handleError)
    }

    worker.addEventListener('message', handleMessage)
    worker.addEventListener('error', handleError)

    if (mode === 'range' && parsedRange?.valid) {
      const request: PdfToolsWorkerRequest = {
        type: 'split-range',
        jobId,
        file: pdf.file,
        pages: parsedRange.pages,
      }
      worker.postMessage(request)
    } else {
      const request: PdfToolsWorkerRequest = {
        type: 'split-all',
        jobId,
        file: pdf.file,
        baseName: pdf.name,
      }
      worker.postMessage(request)
    }
  }, [ensureWorker, isProcessing, mode, outputFileName, parsedRange, pdf, terminateWorker])

  const downloadResult = useCallback(() => {
    if (!result) return
    if (result.kind === 'pdf') {
      downloadBlob(result.blob, outputFileName || result.fileName)
    } else {
      downloadGenericBlob(result.blob, result.fileName)
    }
  }, [outputFileName, result])

  return {
    pdf,
    mode,
    rangeExpression,
    outputFileName,
    setOutputFileName,
    parsedRange,
    isLoadingFile,
    isProcessing,
    progress,
    result,
    error,
    loadFile,
    changeMode,
    updateRangeExpression,
    executeSplit,
    cancelProcessing,
    reset,
    downloadResult,
  }
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadGenericBlob } from '../../../core/download'
import {
  extractBaseName,
  formatBatchFilename,
  sanitizeFilename,
  sanitizeFilenameBase,
} from '../../../core/filename'
import { validatePdfFile } from '../../../core/file-validator'
import { getActiveLocale, tr } from '../../../core/locale'
import { useAutoTimestamp } from '../../../core/preferences'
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
      completedAt: number
    }
  | {
      kind: 'zip'
      blob: Blob
      pageCount: number
      outputSize: number
      fileName: string
      completedAt: number
    }

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function useSplitPdf() {
  const { autoTimestamp } = useAutoTimestamp()
  const [pdf, setPdf] = useState<LoadedSplitPdf | null>(null)
  const [mode, setMode] = useState<SplitMode>('range')
  const [rangeExpression, setRangeExpression] = useState('')
  const [outputFileName, setOutputFileNameState] = useState('')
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
  const pendingInspectAbortsRef = useRef<Set<(reason: string) => void>>(new Set())
  const hasCustomNameRef = useRef(false)
  const loadSeqRef = useRef(0)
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
      loadSeqRef.current += 1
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
          worker.removeEventListener('message', onMsg)
          worker.removeEventListener('error', onErr)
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

        const onMsg = (event: MessageEvent<PdfToolsWorkerResponse>) => {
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

        const onErr = () => {
          if (workerRef.current === worker) {
            workerRef.current.terminate()
            workerRef.current = null
          }
          settle(() => reject(new Error(tr('PDF tidak bisa diproses. Muat ulang halaman lalu coba lagi.', 'The PDF could not be processed. Reload the page and try again.'))))
        }

        pendingInspectAbortsRef.current.add(abortPending)
        worker.addEventListener('message', onMsg)
        worker.addEventListener('error', onErr)

        try {
          const req: PdfToolsWorkerRequest = { type: 'inspect', jobId, file, locale: getActiveLocale() }
          worker.postMessage(req)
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

  const pdfStem = useMemo(
    () => (pdf ? extractBaseName(pdf.name, 'pdf') || 'document' : 'document'),
    [pdf],
  )

  const fallbackBase = useMemo(
    () =>
      mode === 'all'
        ? sanitizeFilenameBase(`${pdfStem}-pages`, { fallbackBase: 'document-pages' })
        : sanitizeFilenameBase(`${pdfStem}-extracted`, { fallbackBase: 'document-extracted' }),
    [mode, pdfStem],
  )

  const timestampDate = useMemo(
    () => (result ? new Date(result.completedAt) : undefined),
    [result],
  )

  const safeOutputFileName = useMemo(
    () =>
      sanitizeFilename(outputFileName, mode === 'all' ? 'zip' : 'pdf', {
        fallbackBase,
        includeTimestamp: autoTimestamp,
        timestampDate,
      }),
    [autoTimestamp, fallbackBase, mode, outputFileName, timestampDate],
  )

  const setOutputFileName = useCallback((nextValue: string) => {
    hasCustomNameRef.current = nextValue.trim().length > 0
    setOutputFileNameState(nextValue)
  }, [])

  const loadFile = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file) return

      const loadSeq = ++loadSeqRef.current
      setIsLoadingFile(true)
      setError(null)

      const validation = await validatePdfFile(file)
      if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return
      if (!validation.valid) {
        setError(validation.reason)
        setIsLoadingFile(false)
        return
      }

      try {
        const pageCount = await inspectPdfPageCount(file)
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return

        const resolvedName = file.name || 'document.pdf'
        const stem = extractBaseName(resolvedName, 'pdf') || 'document'
        hasCustomNameRef.current = false
        setResult(null)
        setPdf({
          file,
          name: resolvedName,
          size: file.size,
          pageCount,
        })
        setRangeExpression(pageCount > 1 ? `1-${Math.min(3, pageCount)}` : '1')
        setOutputFileNameState(
          mode === 'all'
            ? sanitizeFilenameBase(`${stem}-pages`, { fallbackBase: 'document-pages' })
            : sanitizeFilenameBase(`${stem}-extracted`, { fallbackBase: 'document-extracted' }),
        )
      } catch (err) {
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return
        setError(
          err instanceof Error && err.message
            ? err.message
            : tr('Dokumen PDF rusak atau tidak dapat dibaca.', 'The PDF is damaged or cannot be read.'),
        )
      } finally {
        if (isMountedRef.current && loadSeqRef.current === loadSeq) {
          setIsLoadingFile(false)
        }
      }
    },
    [inspectPdfPageCount, mode],
  )

  const parsedRange = useMemo(() => {
    if (!pdf) return null
    return parsePageRangeExpression(rangeExpression, pdf.pageCount)
  }, [pdf, rangeExpression])

  const changeMode = useCallback(
    (nextMode: SplitMode) => {
      setMode(nextMode)
      setResult(null)
      setError(null)
      if (!hasCustomNameRef.current && pdf) {
        const stem = extractBaseName(pdf.name, 'pdf') || 'document'
        setOutputFileNameState(
          nextMode === 'all'
            ? sanitizeFilenameBase(`${stem}-pages`, { fallbackBase: 'document-pages' })
            : sanitizeFilenameBase(`${stem}-extracted`, { fallbackBase: 'document-extracted' }),
        )
      }
    },
    [pdf],
  )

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
    loadSeqRef.current += 1
    terminateWorker()
    hasCustomNameRef.current = false
    setPdf(null)
    setRangeExpression('')
    setOutputFileNameState('')
    setResult(null)
    setError(null)
    setIsProcessing(false)
    setProgress(null)
  }, [terminateWorker])

  const executeSplit = useCallback(() => {
    if (!pdf || isProcessing) return

    if (mode === 'range' && (!parsedRange || !parsedRange.valid)) {
      setError(parsedRange && !parsedRange.valid ? parsedRange.error : tr('Rentang tidak valid.', 'Invalid range.'))
      return
    }

    setError(null)
    setResult(null)
    setIsProcessing(true)

    const jobId = createId()
    activeJobIdRef.current = jobId
    const worker = ensureWorker()
    const cleanInputBase = extractBaseName(outputFileName, mode === 'all' ? 'zip' : 'pdf')
    const effectiveBaseName = sanitizeFilenameBase(cleanInputBase, { fallbackBase })

    setProgress({
      current: 0,
      total: mode === 'range' && parsedRange?.valid ? parsedRange.pages.length : pdf.pageCount,
      label: tr('Memproses dokumen PDF…', 'Processing the PDF…'),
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
        activeJobIdRef.current = null
        const blob = new Blob([msg.pdfBytes], { type: 'application/pdf' })
        const completedAt = Date.now()
        setResult({
          kind: 'pdf',
          blob,
          pageCount: msg.pageCount,
          outputSize: blob.size,
          completedAt,
          fileName: sanitizeFilename(effectiveBaseName, 'pdf', {
            fallbackBase,
            includeTimestamp: autoTimestamp,
            timestampDate: new Date(completedAt),
          }),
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
          label: tr(`Mengemas ${msg.pages.length} file PDF ke dalam .zip…`, `Packing ${msg.pages.length} PDF files into a .zip…`),
        })
        const completedAt = Date.now()
        const entries = msg.pages.map((p) => ({
          name: formatBatchFilename(effectiveBaseName, p.pageNumber, msg.pages.length, 'pdf', {
            fallbackBase,
            suffixLabel: 'halaman',
            includeTimestamp: autoTimestamp,
            timestampDate: new Date(completedAt),
          }),
          data: new Uint8Array(p.bytes),
        }))
        createZipBlob(entries, 0)
          .then((zipBlob) => {
            if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
            activeJobIdRef.current = null
            setResult({
              kind: 'zip',
              blob: zipBlob,
              pageCount: msg.pages.length,
              outputSize: zipBlob.size,
              completedAt,
              fileName: sanitizeFilename(effectiveBaseName, 'zip', {
                fallbackBase,
                includeTimestamp: autoTimestamp,
                timestampDate: new Date(completedAt),
              }),
            })
            setIsProcessing(false)
            setProgress(null)
          })
          .catch((zipErr: unknown) => {
            if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
            activeJobIdRef.current = null
            setError(
              zipErr instanceof Error && zipErr.message
                ? zipErr.message
                : tr('Gagal membuat arsip ZIP.', 'The ZIP archive could not be created.'),
            )
            setIsProcessing(false)
            setProgress(null)
          })
        return
      }

      if (msg.type === 'cancelled') {
        cleanup()
        activeJobIdRef.current = null
        setIsProcessing(false)
        setProgress(null)
        return
      }

      if (msg.type === 'error') {
        cleanup()
        activeJobIdRef.current = null
        setError(msg.message)
        setIsProcessing(false)
        setProgress(null)
      }
    }

    const handleError = () => {
      cleanup()
      if (!isMountedRef.current) return
      setError(tr('PDF tidak bisa diproses. Muat ulang halaman lalu coba lagi.', 'The PDF could not be processed. Reload the page and try again.'))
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
        locale: getActiveLocale(),
        jobId,
        file: pdf.file,
        pages: parsedRange.pages,
      }
      worker.postMessage(request)
    } else {
      const request: PdfToolsWorkerRequest = {
        type: 'split-all',
        locale: getActiveLocale(),
        jobId,
        file: pdf.file,
      }
      worker.postMessage(request)
    }
  }, [autoTimestamp, ensureWorker, fallbackBase, isProcessing, mode, outputFileName, parsedRange, pdf, terminateWorker])

  const downloadResult = useCallback(() => {
    if (!result) return
    downloadGenericBlob(result.blob, safeOutputFileName)
  }, [result, safeOutputFileName])

  return {
    pdf,
    mode,
    rangeExpression,
    outputFileName,
    fallbackBase,
    safeOutputFileName,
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

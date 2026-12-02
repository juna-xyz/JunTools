import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  downloadGenericBlob,
  getDefaultStampedFileName,
  swapFileExtension,
} from '../../../core/download'
import { validateUniversalImageFile } from '../../../core/file-validator'
import { decodeHeicToFile } from '../../../core/heic'
import { createDownscaledThumbnail, ObjectUrlRegistry } from '../../../core/memory'
import { createZipBlob } from '../../../core/zip'
import type {
  ImageProcessTaskItem,
  ImageProcessWorkerRequest,
  ImageProcessWorkerResponse,
  OutputImageMime,
} from '../../../workers/image-process.types'
import {
  DEFAULT_CONVERTER_SETTINGS,
  type ConverterQueueItem,
  type ConverterRejectedFile,
  type ImageConverterSettings,
  type ResizeOption,
} from '../types'

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function mimeToExt(mime: OutputImageMime): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

function resizeToMaxDimension(resize: ResizeOption): number | null {
  if (resize === '1920') return 1920
  if (resize === '1280') return 1280
  return null
}

export function useImageConverter() {
  const [items, setItems] = useState<ConverterQueueItem[]>([])
  const [rejectedFiles, setRejectedFiles] = useState<ConverterRejectedFile[]>([])
  const [settings, setSettings] = useState<ImageConverterSettings>(DEFAULT_CONVERTER_SETTINGS)
  const [isImporting, setIsImporting] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isZipping, setIsZipping] = useState(false)
  const [progress, setProgress] = useState<{
    current: number
    total: number
    fileName: string
  } | null>(null)
  const [workerError, setWorkerError] = useState<string | null>(null)

  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const workerRef = useRef<Worker | null>(null)
  const activeJobIdRef = useRef<string | null>(null)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
      registry.revokeAll()
    }
  }, [])

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
    activeJobIdRef.current = null
  }, [])

  const addFiles = useCallback(async (incoming: File[]) => {
    if (incoming.length === 0) return

    setIsImporting(true)
    setWorkerError(null)

    const valid: ConverterQueueItem[] = []
    const rejected: ConverterRejectedFile[] = []

    for (const file of incoming) {
      if (!isMountedRef.current) break

      const validation = await validateUniversalImageFile(file)
      if (!validation.valid) {
        rejected.push({
          id: createId(),
          fileName: file.name || 'file-tanpa-nama',
          size: file.size,
          reason: validation.reason,
        })
        continue
      }

      try {
        let decodableFile: File = file
        let thumbMime: string = validation.mimeType

        if (validation.mimeType === 'image/heic') {
          // Decode HEIC to lossless PNG once so subsequent JPG/PNG/WebP conversions keep full fidelity
          decodableFile = await decodeHeicToFile(file, 'image/png')
          thumbMime = 'image/png'
        }

        const thumb = await createDownscaledThumbnail(
          decodableFile,
          thumbMime,
          urlRegistryRef.current,
          320,
        )

        if (!isMountedRef.current) {
          urlRegistryRef.current.revoke(thumb.thumbnailUrl)
          break
        }

        valid.push({
          id: createId(),
          file: decodableFile,
          name: file.name || `gambar.${validation.formatLabel.toLowerCase()}`,
          size: file.size,
          sourceMime: validation.mimeType,
          formatLabel: validation.formatLabel,
          thumbnailUrl: thumb.thumbnailUrl,
          naturalWidth: thumb.naturalWidth,
          naturalHeight: thumb.naturalHeight,
          output: null,
          error: null,
        })
      } catch (err) {
        rejected.push({
          id: createId(),
          fileName: file.name || 'file-tanpa-nama',
          size: file.size,
          reason:
            err instanceof Error && err.message
              ? err.message
              : 'Gambar tidak dapat didekode. File kemungkinan korup.',
        })
      }
    }

    if (!isMountedRef.current) return

    if (valid.length > 0) {
      setItems((prev) => [...prev, ...valid])
    }
    if (rejected.length > 0) {
      setRejectedFiles((prev) => [...rejected, ...prev])
    }
    setIsImporting(false)
  }, [])

  const removeItem = useCallback((id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id)
      if (target) {
        urlRegistryRef.current.revoke(target.thumbnailUrl)
      }
      return prev.filter((item) => item.id !== id)
    })
  }, [])

  const updateSettings = useCallback((partial: Partial<ImageConverterSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }))
    // Clear stale outputs when settings change
    setItems((prev) => prev.map((item) => ({ ...item, output: null, error: null })))
  }, [])

  const dismissRejected = useCallback((id: string) => {
    setRejectedFiles((prev) => prev.filter((r) => r.id !== id))
  }, [])

  const clearRejected = useCallback(() => {
    setRejectedFiles([])
  }, [])

  const cancelProcessing = useCallback(() => {
    if (!isProcessing) return
    terminateWorker()
    setIsProcessing(false)
    setProgress(null)
  }, [isProcessing, terminateWorker])

  const clearAll = useCallback(() => {
    terminateWorker()
    urlRegistryRef.current.revokeAll()
    setItems([])
    setRejectedFiles([])
    setWorkerError(null)
    setIsProcessing(false)
    setProgress(null)
  }, [terminateWorker])

  const convertAll = useCallback(() => {
    if (items.length === 0 || isProcessing) return

    terminateWorker()
    setWorkerError(null)
    setIsProcessing(true)
    setItems((prev) => prev.map((item) => ({ ...item, output: null, error: null })))

    const jobId = createId()
    activeJobIdRef.current = jobId

    const tasks: ImageProcessTaskItem[] = items.map((item) => ({
      id: item.id,
      file: item.file,
      fileName: item.name,
      outputMime: settings.outputMime,
    }))

    setProgress({ current: 0, total: tasks.length, fileName: '' })

    const worker = new Worker(
      new URL('../../../workers/image-process.worker.ts', import.meta.url),
      { type: 'module' },
    )
    workerRef.current = worker

    worker.onmessage = (event: MessageEvent<ImageProcessWorkerResponse>) => {
      if (!isMountedRef.current) return
      const msg = event.data
      if (msg.jobId !== activeJobIdRef.current) return

      if (msg.type === 'progress') {
        setProgress({
          current: msg.current,
          total: msg.total,
          fileName: msg.fileName,
        })
        return
      }

      if (msg.type === 'item-complete') {
        const blob = new Blob([msg.outputBytes], { type: msg.outputMime })
        const ext = mimeToExt(msg.outputMime)
        setItems((prev) =>
          prev.map((item) =>
            item.id === msg.id
              ? {
                  ...item,
                  error: null,
                  output: {
                    blob,
                    fileName: swapFileExtension(item.name, ext),
                    mime: msg.outputMime,
                    size: blob.size,
                    width: msg.outputWidth,
                    height: msg.outputHeight,
                  },
                }
              : item,
          ),
        )
        return
      }

      if (msg.type === 'item-error') {
        setItems((prev) =>
          prev.map((item) =>
            item.id === msg.id ? { ...item, output: null, error: msg.reason } : item,
          ),
        )
        return
      }

      if (msg.type === 'complete' || msg.type === 'cancelled') {
        setIsProcessing(false)
        setProgress(null)
        terminateWorker()
        return
      }

      if (msg.type === 'error') {
        setWorkerError(msg.message)
        setIsProcessing(false)
        setProgress(null)
        terminateWorker()
      }
    }

    worker.onerror = (err: ErrorEvent) => {
      if (!isMountedRef.current) return
      setWorkerError(err.message || 'Worker mengalami kesalahan saat mengonversi gambar.')
      setIsProcessing(false)
      setProgress(null)
      terminateWorker()
    }

    const request: ImageProcessWorkerRequest = {
      type: 'process',
      jobId,
      items: tasks,
      options: {
        quality: settings.qualityPercent / 100,
        maxDimension: resizeToMaxDimension(settings.resize),
      },
    }
    worker.postMessage(request)
  }, [isProcessing, items, settings, terminateWorker])

  const downloadSingle = useCallback((item: ConverterQueueItem) => {
    if (!item.output) return
    downloadGenericBlob(item.output.blob, item.output.fileName)
  }, [])

  const completedItems = useMemo(
    () => items.filter((item) => item.output !== null),
    [items],
  )

  const totals = useMemo(() => {
    const inputBytes = items.reduce((sum, item) => sum + item.size, 0)
    const completedInputBytes = completedItems.reduce((sum, item) => sum + item.size, 0)
    const completedOutputBytes = completedItems.reduce(
      (sum, item) => sum + (item.output?.size ?? 0),
      0,
    )
    return { inputBytes, completedInputBytes, completedOutputBytes }
  }, [completedItems, items])

  const downloadAllZip = useCallback(async () => {
    if (completedItems.length === 0 || isZipping) return
    setIsZipping(true)
    try {
      const entries = await Promise.all(
        completedItems.map(async (item) => ({
          name: item.output!.fileName,
          data: new Uint8Array(await item.output!.blob.arrayBuffer()),
        })),
      )
      const zipBlob = await createZipBlob(entries, 0)
      const zipName = getDefaultStampedFileName('juntools-converted', 'zip')
      downloadGenericBlob(zipBlob, zipName)
    } catch (err) {
      setWorkerError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membuat arsip ZIP.',
      )
    } finally {
      if (isMountedRef.current) {
        setIsZipping(false)
      }
    }
  }, [completedItems, isZipping])

  return {
    items,
    completedItems,
    rejectedFiles,
    settings,
    totals,
    isImporting,
    isProcessing,
    isZipping,
    progress,
    workerError,
    addFiles,
    removeItem,
    updateSettings,
    dismissRejected,
    clearRejected,
    clearAll,
    convertAll,
    cancelProcessing,
    downloadSingle,
    downloadAllZip,
  }
}

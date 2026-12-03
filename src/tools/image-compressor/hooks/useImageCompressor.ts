import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { classifyImageDecodeError } from '../../../core/bitmap-utils'
import {
  downloadGenericBlob,
  getDefaultStampedFileName,
  swapFileExtension,
} from '../../../core/download'
import { validateUniversalImageFile } from '../../../core/file-validator'
import {
  canUseImageWorker,
  decodeHeicSafariSafe,
  encodeImageOnMainThread,
} from '../../../core/image-decoder'
import { createDownscaledThumbnail, ObjectUrlRegistry } from '../../../core/memory'
import { filterMixedSystemJunk } from '../../../core/platform'
import { createZipBlob } from '../../../core/zip'
import type {
  ImageProcessTaskItem,
  ImageProcessWorkerRequest,
  ImageProcessWorkerResponse,
  OutputImageMime,
} from '../../../workers/image-process.types'
import {
  DEFAULT_COMPRESSOR_SETTINGS,
  resolveCompressorParams,
  type CompressorFormatStrategy,
  type CompressorQueueItem,
  type CompressorRejectedFile,
  type ImageCompressorSettings,
} from '../types'

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function chooseOutputMime(
  sourceMime: string,
  strategy: CompressorFormatStrategy,
): OutputImageMime {
  if (strategy !== 'auto') return strategy
  if (sourceMime === 'image/png' || sourceMime === 'image/webp' || sourceMime === 'image/avif') {
    return 'image/webp'
  }
  return 'image/jpeg'
}

function mimeToExt(mime: OutputImageMime): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

export function useImageCompressor() {
  const [items, setItems] = useState<CompressorQueueItem[]>([])
  const [rejectedFiles, setRejectedFiles] = useState<CompressorRejectedFile[]>([])
  const [settings, setSettings] = useState<ImageCompressorSettings>(DEFAULT_COMPRESSOR_SETTINGS)
  const [isImporting, setIsImporting] = useState(false)
  const [isCompressing, setIsCompressing] = useState(false)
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
      activeJobIdRef.current = null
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

    const valid: CompressorQueueItem[] = []
    const rejected: CompressorRejectedFile[] = []

    const filesToProcess = filterMixedSystemJunk(incoming)

    for (const file of filesToProcess) {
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
          decodableFile = await decodeHeicSafariSafe(file, 'image/jpeg', 0.94)
          thumbMime = decodableFile.type || 'image/jpeg'
        }

        const thumb = await createDownscaledThumbnail(
          decodableFile,
          thumbMime,
          urlRegistryRef.current,
          320,
          validation.formatLabel,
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
          needsMainThreadFallback: thumb.usedMainThreadFallback,
        })
      } catch (err) {
        const classified = classifyImageDecodeError(err, {
          isHeic: validation.mimeType === 'image/heic',
          formatLabel: validation.formatLabel,
        })
        rejected.push({
          id: createId(),
          fileName: file.name || 'file-tanpa-nama',
          size: file.size,
          reason: classified.message,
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

  const updateSettings = useCallback((partial: Partial<ImageCompressorSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }))
    setItems((prev) => prev.map((item) => ({ ...item, output: null, error: null })))
  }, [])

  const dismissRejected = useCallback((id: string) => {
    setRejectedFiles((prev) => prev.filter((r) => r.id !== id))
  }, [])

  const clearRejected = useCallback(() => {
    setRejectedFiles([])
  }, [])

  const cancelCompression = useCallback(() => {
    if (!isCompressing) return
    terminateWorker()
    setIsCompressing(false)
    setProgress(null)
  }, [isCompressing, terminateWorker])

  const clearAll = useCallback(() => {
    terminateWorker()
    urlRegistryRef.current.revokeAll()
    setItems([])
    setRejectedFiles([])
    setWorkerError(null)
    setIsCompressing(false)
    setProgress(null)
  }, [terminateWorker])

  const runMainThreadBatch = useCallback(
    async (
      jobId: string,
      tasks: ImageProcessTaskItem[],
      quality: number,
      maxDimension: number | null,
    ) => {
      try {
        for (let i = 0; i < tasks.length; i += 1) {
          if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
          const task = tasks[i]
          setProgress({ current: i + 1, total: tasks.length, fileName: task.fileName })

          await new Promise((resolve) => window.setTimeout(resolve, 0))
          if (!isMountedRef.current || activeJobIdRef.current !== jobId) return

          try {
            const encoded = await encodeImageOnMainThread(task.file, {
              outputMime: task.outputMime,
              quality,
              maxDimension,
            })
            if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
            const ext = mimeToExt(encoded.mime)
            setItems((prev) =>
              prev.map((item) =>
                item.id === task.id
                  ? {
                      ...item,
                      error: null,
                      output: {
                        blob: encoded.blob,
                        fileName: swapFileExtension(item.name, ext),
                        mime: encoded.mime,
                        size: encoded.blob.size,
                        width: encoded.width,
                        height: encoded.height,
                      },
                    }
                  : item,
              ),
            )
          } catch (err) {
            if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
            const classified = classifyImageDecodeError(err)
            setItems((prev) =>
              prev.map((item) =>
                item.id === task.id ? { ...item, output: null, error: classified.message } : item,
              ),
            )
          }
        }
      } finally {
        if (isMountedRef.current && activeJobIdRef.current === jobId) {
          activeJobIdRef.current = null
          setIsCompressing(false)
          setProgress(null)
        }
      }
    },
    [],
  )

  const compressAll = useCallback(() => {
    if (items.length === 0 || isCompressing) return

    terminateWorker()
    setWorkerError(null)
    setIsCompressing(true)
    setItems((prev) => prev.map((item) => ({ ...item, output: null, error: null })))

    const jobId = createId()
    activeJobIdRef.current = jobId
    const resolved = resolveCompressorParams(settings)

    const tasks: ImageProcessTaskItem[] = items.map((item) => ({
      id: item.id,
      file: item.file,
      fileName: item.name,
      outputMime: chooseOutputMime(item.sourceMime, settings.formatStrategy),
    }))

    setProgress({ current: 0, total: tasks.length, fileName: '' })

    const shouldUseMainThread =
      !canUseImageWorker() || items.some((item) => item.needsMainThreadFallback)

    if (shouldUseMainThread) {
      void runMainThreadBatch(jobId, tasks, resolved.quality, resolved.maxDimension)
      return
    }

    let worker: Worker
    try {
      worker = new Worker(
        new URL('../../../workers/image-process.worker.ts', import.meta.url),
        { type: 'module' },
      )
    } catch {
      void runMainThreadBatch(jobId, tasks, resolved.quality, resolved.maxDimension)
      return
    }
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

    worker.onerror = () => {
      if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
      void runMainThreadBatch(jobId, tasks, resolved.quality, resolved.maxDimension)
    }

    const request: ImageProcessWorkerRequest = {
      type: 'process',
      jobId,
      items: tasks,
      options: {
        quality: resolved.quality,
        maxDimension: resolved.maxDimension,
      },
    }
    worker.postMessage(request)
  }, [isCompressing, items, runMainThreadBatch, settings, terminateWorker])

  const downloadSingle = useCallback((item: CompressorQueueItem) => {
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
    const savedBytes = Math.max(0, completedInputBytes - completedOutputBytes)
    const savingsPercent =
      completedInputBytes > 0
        ? Math.round(((completedInputBytes - completedOutputBytes) / completedInputBytes) * 100)
        : 0
    return {
      inputBytes,
      completedInputBytes,
      completedOutputBytes,
      savedBytes,
      savingsPercent,
    }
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
      const zipName = getDefaultStampedFileName('juntools-compressed', 'zip')
      downloadGenericBlob(zipBlob, zipName)
    } catch (err) {
      setWorkerError(
        err instanceof Error && err.message ? err.message : 'Gagal membuat arsip ZIP.',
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
    isCompressing,
    isZipping,
    progress,
    workerError,
    addFiles,
    removeItem,
    updateSettings,
    dismissRejected,
    clearRejected,
    clearAll,
    compressAll,
    cancelCompression,
    downloadSingle,
    downloadAllZip,
  }
}

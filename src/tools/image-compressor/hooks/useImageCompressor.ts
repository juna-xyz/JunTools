import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { classifyImageDecodeError } from '../../../core/bitmap-utils'
import {
  downloadGenericBlob,
  swapFileExtension,
} from '../../../core/download'
import {
  extractBaseName,
  formatBatchFilename,
  sanitizeFilename,
} from '../../../core/filename'
import { validateUniversalImageFile } from '../../../core/file-validator'
import {
  canUseImageWorker,
  decodeHeicSafariSafe,
  encodeImageOnMainThread,
} from '../../../core/image-decoder'
import { createDownscaledThumbnail, ObjectUrlRegistry } from '../../../core/memory'
import { filterMixedSystemJunk } from '../../../core/platform'
import { useAutoTimestamp } from '../../../core/preferences'
import { createZipBlob, type ZipEntryInput } from '../../../core/zip'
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
  targetBytes: number | null,
): OutputImageMime {
  if (strategy !== 'auto') return strategy
  // Size limits come from upload forms, which almost always want a plain JPG
  if (targetBytes !== null) return 'image/jpeg'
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
  const { autoTimestamp } = useAutoTimestamp()
  const [items, setItems] = useState<CompressorQueueItem[]>([])
  const [rejectedFiles, setRejectedFiles] = useState<CompressorRejectedFile[]>([])
  const [settings, setSettings] = useState<ImageCompressorSettings>(DEFAULT_COMPRESSOR_SETTINGS)
  const [customBaseName, setCustomBaseName] = useState<string | null>(null)
  const [completedAt, setCompletedAt] = useState<number | null>(null)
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
  const itemsRef = useRef<CompressorQueueItem[]>([])
  const customBaseNameRef = useRef<string | null>(null)
  const importCounterRef = useRef(0)
  const queueEpochRef = useRef(0)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      queueEpochRef.current += 1
      activeJobIdRef.current = null
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
      registry.revokeAll()
    }
  }, [])

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  useEffect(() => {
    customBaseNameRef.current = customBaseName
  }, [customBaseName])

  const outputBaseName = useMemo(() => {
    if (items.length === 0) return ''
    if (customBaseName !== null) return customBaseName
    if (items.length === 1) {
      return extractBaseName(items[0].name) || 'juntools-compressed'
    }
    return ''
  }, [customBaseName, items])

  const hasCustomBaseName = useMemo(() => {
    if (items.length === 0 || customBaseName === null) return false
    if (items.length > 1) return customBaseName.trim().length > 0
    return true
  }, [customBaseName, items.length])

  const setOutputBaseName = useCallback((nextValue: string) => {
    if (itemsRef.current.length > 1 && nextValue.trim().length === 0) {
      customBaseNameRef.current = null
      setCustomBaseName(null)
      return
    }
    customBaseNameRef.current = nextValue
    setCustomBaseName(nextValue)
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

    const epoch = queueEpochRef.current
    importCounterRef.current += 1
    setIsImporting(true)
    setWorkerError(null)

    const valid: CompressorQueueItem[] = []
    const rejected: CompressorRejectedFile[] = []

    try {
      const filesToProcess = filterMixedSystemJunk(incoming)

      for (const file of filesToProcess) {
        if (!isMountedRef.current || queueEpochRef.current !== epoch) break

        const validation = await validateUniversalImageFile(file)
        if (!isMountedRef.current || queueEpochRef.current !== epoch) break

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

          if (!isMountedRef.current || queueEpochRef.current !== epoch) {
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

      if (!isMountedRef.current || queueEpochRef.current !== epoch) {
        for (const item of valid) {
          urlRegistryRef.current.revoke(item.thumbnailUrl)
        }
        return
      }

      if (valid.length > 0) {
        if (
          customBaseNameRef.current !== null &&
          customBaseNameRef.current.trim().length === 0 &&
          itemsRef.current.length + valid.length > 1
        ) {
          customBaseNameRef.current = null
          setCustomBaseName(null)
        }
        itemsRef.current = [...itemsRef.current, ...valid]
        setItems((prev) => [...prev, ...valid])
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
  }, [])

  const removeItem = useCallback((id: string) => {
    const target = itemsRef.current.find((item) => item.id === id)
    if (target) {
      urlRegistryRef.current.revoke(target.thumbnailUrl)
    }
    const remaining = itemsRef.current.filter((item) => item.id !== id)
    itemsRef.current = remaining
    if (remaining.length === 0) {
      customBaseNameRef.current = null
      setCustomBaseName(null)
    }
    setItems((prev) => prev.filter((item) => item.id !== id))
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
    queueEpochRef.current += 1
    terminateWorker()
    urlRegistryRef.current.revokeAll()
    itemsRef.current = []
    customBaseNameRef.current = null
    setCustomBaseName(null)
    setItems([])
    setCompletedAt(null)
    setRejectedFiles([])
    setWorkerError(null)
    setIsCompressing(false)
    setProgress(null)
  }, [terminateWorker])

  const runMainThreadBatch = useCallback(
    async (
      jobId: string,
      tasks: ImageProcessTaskItem[],
      params: ReturnType<typeof resolveCompressorParams>,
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
              ...params,
              isCancelled: () => !isMountedRef.current || activeJobIdRef.current !== jobId,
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
                        metTarget: encoded.metTarget,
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
        if (isMountedRef.current && activeJobIdRef.current === jobId) {
          setCompletedAt(Date.now())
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
    setCompletedAt(null)
    setIsCompressing(true)
    setItems((prev) => prev.map((item) => ({ ...item, output: null, error: null })))

    const jobId = createId()
    activeJobIdRef.current = jobId
    const resolved = resolveCompressorParams(settings)

    const tasks: ImageProcessTaskItem[] = items.map((item) => ({
      id: item.id,
      file: item.file,
      fileName: item.name,
      outputMime: chooseOutputMime(item.sourceMime, settings.formatStrategy, resolved.targetBytes),
    }))

    setProgress({ current: 0, total: tasks.length, fileName: '' })

    const shouldUseMainThread =
      !canUseImageWorker() || items.some((item) => item.needsMainThreadFallback)

    if (shouldUseMainThread) {
      void runMainThreadBatch(jobId, tasks, resolved)
      return
    }

    let worker: Worker
    try {
      worker = new Worker(
        new URL('../../../workers/image-process.worker.ts', import.meta.url),
        { type: 'module' },
      )
    } catch {
      void runMainThreadBatch(jobId, tasks, resolved)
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
                    metTarget: msg.metTarget,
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

      if (msg.type === 'complete') {
        setCompletedAt(Date.now())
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

    worker.onerror = () => {
      if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
      void runMainThreadBatch(jobId, tasks, resolved)
    }

    const request: ImageProcessWorkerRequest = {
      type: 'process',
      jobId,
      items: tasks,
      options: {
        quality: resolved.quality,
        maxDimension: resolved.maxDimension,
        targetBytes: resolved.targetBytes,
        minQuality: resolved.minQuality,
      },
    }
    worker.postMessage(request)
  }, [isCompressing, items, runMainThreadBatch, settings, terminateWorker])

  const completedItems = useMemo(
    () => items.filter((item) => item.output !== null),
    [items],
  )

  const completedDate = useMemo(
    () => (completedAt ? new Date(completedAt) : undefined),
    [completedAt],
  )

  const getPredictedItemExt = useCallback(
    (item: CompressorQueueItem): string => {
      if (item.output) {
        return mimeToExt(item.output.mime)
      }
      return mimeToExt(chooseOutputMime(item.sourceMime, settings.formatStrategy, settings.targetBytes))
    },
    [settings.formatStrategy, settings.targetBytes],
  )

  const getOutputFileName = useCallback(
    (item: CompressorQueueItem): string => {
      const itemExt = getPredictedItemExt(item)
      if (!item.output) {
        return swapFileExtension(item.name, itemExt)
      }
      if (items.length <= 1) {
        const fallbackBase = extractBaseName(item.name) || 'juntools-compressed'
        return sanitizeFilename(outputBaseName, itemExt, {
          fallbackBase,
          includeTimestamp: autoTimestamp,
          timestampDate: completedDate,
        })
      }
      if (hasCustomBaseName && outputBaseName.trim().length > 0) {
        const completedIdx = completedItems.findIndex((c) => c.id === item.id)
        const index1Based = completedIdx >= 0 ? completedIdx + 1 : 1
        return formatBatchFilename(
          outputBaseName,
          index1Based,
          Math.max(1, completedItems.length),
          itemExt,
          {
            fallbackBase: 'juntools-compressed',
            includeTimestamp: autoTimestamp,
            timestampDate: completedDate,
          },
        )
      }
      if (autoTimestamp) {
        const fallbackBase = extractBaseName(item.name) || 'juntools-compressed'
        return sanitizeFilename(extractBaseName(item.output.fileName, itemExt), itemExt, {
          fallbackBase,
          includeTimestamp: true,
          timestampDate: completedDate,
        })
      }
      return item.output.fileName
    },
    [
      autoTimestamp,
      completedDate,
      completedItems,
      getPredictedItemExt,
      hasCustomBaseName,
      items.length,
      outputBaseName,
    ],
  )

  const downloadSingle = useCallback(
    (item: CompressorQueueItem) => {
      if (!item.output) return
      downloadGenericBlob(item.output.blob, getOutputFileName(item))
    },
    [getOutputFileName],
  )

  const totals = useMemo(() => {
    const inputBytes = items.reduce((sum, item) => sum + item.size, 0)
    const completedInputBytes = completedItems.reduce((sum, item) => sum + item.size, 0)
    const completedOutputBytes = completedItems.reduce(
      (sum, item) => sum + (item.output?.size ?? 0),
      0,
    )
    const missedTargetCount = completedItems.filter((item) => item.output?.metTarget === false).length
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
      missedTargetCount,
    }
  }, [completedItems, items])

  const downloadAllZip = useCallback(async () => {
    if (completedItems.length === 0 || isZipping) return
    setIsZipping(true)
    try {
      const entries: ZipEntryInput[] = []
      for (let i = 0; i < completedItems.length; i += 1) {
        const item = completedItems[i]
        const output = item.output
        if (!output) continue
        const buffer = await output.blob.arrayBuffer()
        entries.push({
          name: getOutputFileName(item),
          data: new Uint8Array(buffer),
        })
      }
      const zipBlob = await createZipBlob(entries, 0)
      if (!isMountedRef.current) return
      const zipBase =
        hasCustomBaseName && outputBaseName.trim().length > 0
          ? outputBaseName
          : 'juntools-compressed'
      const zipName = sanitizeFilename(zipBase, 'zip', {
        fallbackBase: 'juntools-compressed',
        includeTimestamp: autoTimestamp,
        timestampDate: completedDate,
      })
      downloadGenericBlob(zipBlob, zipName)
    } catch (err) {
      if (isMountedRef.current) {
        setWorkerError(
          err instanceof Error && err.message ? err.message : 'Gagal membuat arsip ZIP.',
        )
      }
    } finally {
      if (isMountedRef.current) {
        setIsZipping(false)
      }
    }
  }, [
    autoTimestamp,
    completedDate,
    completedItems,
    getOutputFileName,
    hasCustomBaseName,
    isZipping,
    outputBaseName,
  ])

  return {
    items,
    completedItems,
    completedAt,
    rejectedFiles,
    settings,
    outputBaseName,
    setOutputBaseName,
    hasCustomBaseName,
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
    getPredictedItemExt,
    getOutputFileName,
    downloadSingle,
    downloadAllZip,
  }
}

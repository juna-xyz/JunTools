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
  if (resize === '1600') return 1600
  if (resize === '1280') return 1280
  return null
}

export function useImageConverter() {
  const { autoTimestamp } = useAutoTimestamp()
  const [items, setItems] = useState<ConverterQueueItem[]>([])
  const [rejectedFiles, setRejectedFiles] = useState<ConverterRejectedFile[]>([])
  const [settings, setSettings] = useState<ImageConverterSettings>(DEFAULT_CONVERTER_SETTINGS)
  const [customBaseName, setCustomBaseName] = useState<string | null>(null)
  const [completedAt, setCompletedAt] = useState<number | null>(null)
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
  const itemsRef = useRef<ConverterQueueItem[]>([])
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
      return extractBaseName(items[0].name) || 'juntools-converted'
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

    const valid: ConverterQueueItem[] = []
    const rejected: ConverterRejectedFile[] = []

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
            // Decode HEIC via heic-to/csp with native Safari <img> fallback
            decodableFile = await decodeHeicSafariSafe(file, 'image/png')
            thumbMime = decodableFile.type || 'image/png'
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

  const updateSettings = useCallback((partial: Partial<ImageConverterSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }))
    setCompletedAt(null)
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
    setIsProcessing(false)
    setProgress(null)
  }, [terminateWorker])

  const runMainThreadBatch = useCallback(
    async (
      jobId: string,
      tasks: ImageProcessTaskItem[],
      params: {
        quality: number
        maxDimension: number | null
        targetBytes: number | null
        minQuality: number | undefined
      },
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
          setIsProcessing(false)
          setProgress(null)
        }
      }
    },
    [],
  )

  const convertAll = useCallback(() => {
    if (items.length === 0 || isProcessing) return

    terminateWorker()
    setWorkerError(null)
    setCompletedAt(null)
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
    const params = {
      quality: settings.qualityPercent / 100,
      maxDimension: resizeToMaxDimension(settings.resize),
      targetBytes: settings.targetBytes,
      minQuality: settings.minQuality,
    }

    setProgress({ current: 0, total: tasks.length, fileName: '' })

    const shouldUseMainThread =
      !canUseImageWorker() || items.some((item) => item.needsMainThreadFallback)

    if (shouldUseMainThread) {
      void runMainThreadBatch(jobId, tasks, params)
      return
    }

    let worker: Worker
    try {
      worker = new Worker(
        new URL('../../../workers/image-process.worker.ts', import.meta.url),
        { type: 'module' },
      )
    } catch {
      void runMainThreadBatch(jobId, tasks, params)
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
        setIsProcessing(false)
        setProgress(null)
        terminateWorker()
        return
      }

      if (msg.type === 'cancelled') {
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

    worker.onerror = () => {
      if (!isMountedRef.current || activeJobIdRef.current !== jobId) return
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
      void runMainThreadBatch(jobId, tasks, params)
    }

    const request: ImageProcessWorkerRequest = {
      type: 'process',
      jobId,
      items: tasks,
      options: params,
    }
    worker.postMessage(request)
  }, [isProcessing, items, runMainThreadBatch, settings, terminateWorker])

  const completedItems = useMemo(
    () => items.filter((item) => item.output !== null),
    [items],
  )

  const completedDate = useMemo(
    () => (completedAt ? new Date(completedAt) : undefined),
    [completedAt],
  )

  const getOutputFileName = useCallback(
    (item: ConverterQueueItem): string => {
      if (!item.output) {
        return swapFileExtension(item.name, mimeToExt(settings.outputMime))
      }
      const itemExt = mimeToExt(item.output.mime)
      if (items.length <= 1) {
        const fallbackBase = extractBaseName(item.name) || 'juntools-converted'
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
            fallbackBase: 'juntools-converted',
            includeTimestamp: autoTimestamp,
            timestampDate: completedDate,
          },
        )
      }
      if (autoTimestamp) {
        const fallbackBase = extractBaseName(item.name) || 'juntools-converted'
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
      hasCustomBaseName,
      items.length,
      outputBaseName,
      settings.outputMime,
    ],
  )

  const downloadSingle = useCallback(
    (item: ConverterQueueItem) => {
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
    return { inputBytes, completedInputBytes, completedOutputBytes, missedTargetCount }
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
          : 'juntools-converted'
      const zipName = sanitizeFilename(zipBase, 'zip', {
        fallbackBase: 'juntools-converted',
        includeTimestamp: autoTimestamp,
        timestampDate: completedDate,
      })
      downloadGenericBlob(zipBlob, zipName)
    } catch (err) {
      if (isMountedRef.current) {
        setWorkerError(
          err instanceof Error && err.message
            ? err.message
            : 'Gagal membuat arsip ZIP.',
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
    getOutputFileName,
    downloadSingle,
    downloadAllZip,
  }
}

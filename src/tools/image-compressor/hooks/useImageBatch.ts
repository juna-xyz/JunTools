import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { classifyImageDecodeError } from '../../../core/bitmap-utils'
import { downloadGenericBlob, swapFileExtension } from '../../../core/download'
import type { UniversalImageMime } from '../../../core/file-validator'
import {
  extractBaseName,
  formatBatchFilename,
  sanitizeFilename,
  withNameSuffix,
} from '../../../core/filename'
import { tr } from '../../../core/locale'
import { ObjectUrlRegistry } from '../../../core/memory'
import { filterMixedSystemJunk } from '../../../core/platform'
import { useAutoTimestamp, useT } from '../../../core/preferences'
import { createZipBlob, type ZipEntryInput } from '../../../core/zip'
import type { ImageProcessOptions, OutputImageMime } from '../../../workers/image-process.types'
import { importImage, runImageBatch, type EncodedImage, type ImportedImage } from '../image-batch'

export interface BatchOutput {
  blob: Blob
  fileName: string
  mime: UniversalImageMime
  size: number
  width: number
  height: number
  /** Set only when a size limit was requested: false = smallest result is still above it. */
  metTarget?: boolean
  /** Quality (0–1) actually used, set only when it had to drop below the chosen one. */
  loweredQuality?: number
  /** The user's own file, untouched, because encoding it again would not make it smaller. */
  keptOriginal?: boolean
  /** Fewer pixels than asked for, because this browser's canvas holds no more. */
  limitedByCanvas?: boolean
}

export interface BatchItem extends ImportedImage {
  id: string
  output: BatchOutput | null
  error: string | null
}

export interface RejectedFile {
  id: string
  fileName: string
  reason: string
}

type FinishedImage = Omit<BatchOutput, 'fileName' | 'size' | 'limitedByCanvas'>

export interface ImageBatchConfig<S> {
  /** Name of the ZIP that holds several results, in Indonesian and English. */
  zipName: readonly [id: string, en: string]
  /** Sets a single result apart from an original of the same format. */
  nameSuffix?: readonly [id: string, en: string]
  /** Intermediate format for HEIC, which no canvas API opens directly. */
  heicMime: 'image/jpeg' | 'image/png'
  defaultSettings: S
  resolveOptions: (settings: S) => ImageProcessOptions
  /** Output format for one photo, and the size its result should stay below (if any). */
  planItem: (item: BatchItem, settings: S) => { outputMime: OutputImageMime; belowBytes?: number }
  /** Last word on a finished encode, e.g. to hand back the original instead. */
  finishItem?: (item: BatchItem, image: EncodedImage, settings: S) => Promise<FinishedImage>
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function mimeToExt(mime: UniversalImageMime): string {
  return mime === 'image/jpeg' ? 'jpg' : mime.slice('image/'.length)
}

/** Queue, import, batch run and downloads shared by Image Compressor and Image Converter. */
export function useImageBatch<S extends object>(config: ImageBatchConfig<S>) {
  const { pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const [items, setItems] = useState<BatchItem[]>([])
  const [rejectedFiles, setRejectedFiles] = useState<RejectedFile[]>([])
  const [settings, setSettings] = useState<S>(config.defaultSettings)
  const [customBaseName, setCustomBaseName] = useState<string | null>(null)
  const [completedAt, setCompletedAt] = useState<number | null>(null)
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isZipping, setIsZipping] = useState(false)
  const [progress, setProgress] = useState<{
    current: number
    total: number
    fileName: string
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const runRef = useRef<AbortController | null>(null)
  const itemsRef = useRef<BatchItem[]>([])
  const customBaseNameRef = useRef<string | null>(null)
  const importsRef = useRef({ active: 0, done: 0, total: 0 })
  const queueEpochRef = useRef(0)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      queueEpochRef.current += 1
      runRef.current?.abort()
      registry.revokeAll()
    }
  }, [])

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  useEffect(() => {
    customBaseNameRef.current = customBaseName
  }, [customBaseName])

  const singleBase = extractBaseName(items[0]?.name ?? '') || pick('foto', 'photo')
  const singleName = config.nameSuffix ? withNameSuffix(singleBase, pick(...config.nameSuffix)) : singleBase
  /** Suggested name: the photo's own for one photo, the ZIP's for several. */
  const fallbackBase = items.length > 1 ? pick(...config.zipName) : singleName

  const outputBaseName = useMemo(() => {
    if (items.length === 0) return ''
    if (customBaseName !== null) return customBaseName
    return items.length === 1 ? fallbackBase : ''
  }, [customBaseName, fallbackBase, items.length])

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

  const addFiles = useCallback(
    async (incoming: File[]) => {
      const files = filterMixedSystemJunk(incoming)
      if (files.length === 0) return

      const epoch = queueEpochRef.current
      const isStale = () => !isMountedRef.current || queueEpochRef.current !== epoch
      const registry = urlRegistryRef.current
      const imports = importsRef.current
      imports.active += 1
      imports.total += files.length
      setError(null)
      setImportProgress({ done: imports.done, total: imports.total })

      // Photos join the queue as soon as each one is ready: a HEIC can take seconds
      for (const file of files) {
        try {
          const image = await importImage(file, registry, config.heicMime)
          if (isStale()) {
            registry.revoke(image.thumbnailUrl)
            return
          }
          if (customBaseNameRef.current?.trim() === '' && itemsRef.current.length > 0) {
            customBaseNameRef.current = null
            setCustomBaseName(null)
          }
          const item: BatchItem = { ...image, id: createId(), output: null, error: null }
          itemsRef.current = [...itemsRef.current, item]
          setItems((prev) => [...prev, item])
        } catch (err) {
          if (isStale()) return
          const rejected: RejectedFile = {
            id: createId(),
            fileName: file.name || tr('file-tanpa-nama', 'unnamed-file'),
            reason: classifyImageDecodeError(err).message,
          }
          setRejectedFiles((prev) => [...prev, rejected])
        }
        imports.done += 1
        setImportProgress({ done: imports.done, total: imports.total })
      }

      imports.active -= 1
      if (imports.active === 0) {
        importsRef.current = { active: 0, done: 0, total: 0 }
        setImportProgress(null)
      }
    },
    [config],
  )

  const removeItem = useCallback((id: string) => {
    const target = itemsRef.current.find((item) => item.id === id)
    if (target) {
      urlRegistryRef.current.revoke(target.thumbnailUrl)
    }
    const remaining = itemsRef.current.filter((item) => item.id !== id)
    itemsRef.current = remaining
    if (remaining.length === 0) {
      setCompletedAt(null)
    }
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const updateSettings = useCallback(
    (partial: Partial<S>) => {
      // Tapping the option that is already active must not throw finished results away
      const keys = Object.keys(partial) as Array<keyof S>
      if (keys.every((key) => Object.is(settings[key], partial[key]))) return
      setSettings((prev) => ({ ...prev, ...partial }))
      setCompletedAt(null)
      setItems((prev) => prev.map((item) => ({ ...item, output: null, error: null })))
    },
    [settings],
  )

  const dismissRejected = useCallback((id: string) => {
    setRejectedFiles((prev) => prev.filter((r) => r.id !== id))
  }, [])

  const clearRejected = useCallback(() => {
    setRejectedFiles([])
  }, [])

  const cancelProcessing = useCallback(() => {
    runRef.current?.abort()
    runRef.current = null
    setIsProcessing(false)
    setProgress(null)
  }, [])

  const clearAll = useCallback(() => {
    queueEpochRef.current += 1
    cancelProcessing()
    urlRegistryRef.current.revokeAll()
    itemsRef.current = []
    importsRef.current = { active: 0, done: 0, total: 0 }
    customBaseNameRef.current = null
    setCustomBaseName(null)
    setItems([])
    setImportProgress(null)
    setCompletedAt(null)
    setRejectedFiles([])
    setError(null)
  }, [cancelProcessing])

  const completedItems = useMemo(() => items.filter((item) => item.output !== null), [items])

  /** What the start button works on: photos without a result, or everything once all have one. */
  const targetItems = useMemo(() => {
    const unfinished = items.filter((item) => item.output === null)
    return unfinished.length > 0 ? unfinished : items
  }, [items])

  /** Photos no run has tried yet (failed ones are not pending). */
  const pendingCount = useMemo(
    () => items.filter((item) => item.output === null && item.error === null).length,
    [items],
  )

  const processAll = useCallback(async () => {
    if (targetItems.length === 0 || isProcessing) return

    const run = new AbortController()
    runRef.current = run
    const targets = new Map(targetItems.map((item) => [item.id, item]))
    const options = config.resolveOptions(settings)
    const setResult = (id: string, result: Pick<BatchItem, 'output' | 'error'>) =>
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...result } : item)))

    setError(null)
    setIsProcessing(true)
    setProgress({ current: 0, total: targets.size, fileName: '' })
    setItems((prev) =>
      prev.map((item) => (targets.has(item.id) ? { ...item, output: null, error: null } : item)),
    )

    const finishing: Promise<void>[] = []
    const finish = async (item: BatchItem, encoded: EncodedImage) => {
      try {
        const image: FinishedImage = (await config.finishItem?.(item, encoded, settings)) ?? encoded
        if (run.signal.aborted) return
        const wantedEdge = Math.min(
          Math.max(item.naturalWidth, item.naturalHeight),
          options.maxDimension ?? Infinity,
        )
        const output: BatchOutput = {
          ...image,
          fileName: swapFileExtension(item.name, mimeToExt(image.mime)),
          size: image.blob.size,
          // With a size limit, fewer pixels are expected and explained by that limit
          limitedByCanvas: !options.targetBytes && Math.max(image.width, image.height) < wantedEdge - 1,
        }
        setResult(item.id, { output, error: null })
      } catch (err) {
        if (run.signal.aborted) return
        setResult(item.id, { output: null, error: classifyImageDecodeError(err).message })
      }
    }

    await runImageBatch(
      targetItems.map((item) => ({
        id: item.id,
        file: item.file,
        fileName: item.name,
        needsMainThread: item.needsMainThread,
        ...config.planItem(item, settings),
      })),
      options,
      {
        onProgress: (current, total, fileName) => setProgress({ current, total, fileName }),
        onEncoded: (id, image) => {
          const item = targets.get(id)
          if (item) finishing.push(finish(item, image))
        },
        onFailed: (id, reason) => setResult(id, { output: null, error: reason }),
      },
      run.signal,
    )
    await Promise.all(finishing)
    if (run.signal.aborted) return

    runRef.current = null
    setCompletedAt(Date.now())
    setIsProcessing(false)
    setProgress(null)
  }, [config, isProcessing, settings, targetItems])

  const completedDate = useMemo(
    () => (completedAt ? new Date(completedAt) : undefined),
    [completedAt],
  )

  /** Real format of a finished photo, planned format of any other. */
  const getItemMime = useCallback(
    (item: BatchItem): UniversalImageMime =>
      item.output?.mime ?? config.planItem(item, settings).outputMime,
    [config, settings],
  )

  const getItemExt = useCallback((item: BatchItem) => mimeToExt(getItemMime(item)), [getItemMime])

  const getOutputFileName = useCallback(
    (item: BatchItem): string => {
      const itemExt = getItemExt(item)
      if (!item.output) {
        return swapFileExtension(item.name, itemExt)
      }
      if (items.length <= 1) {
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
            fallbackBase,
            includeTimestamp: autoTimestamp,
            timestampDate: completedDate,
          },
        )
      }
      if (autoTimestamp) {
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
      fallbackBase,
      getItemExt,
      hasCustomBaseName,
      items.length,
      outputBaseName,
    ],
  )

  const downloadSingle = useCallback(
    (item: BatchItem) => {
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

  /** One photo downloads as itself, several as a ZIP. */
  const downloadResults = useCallback(async () => {
    if (completedItems.length === 0 || isZipping) return
    if (completedItems.length === 1) {
      downloadSingle(completedItems[0])
      return
    }
    setIsZipping(true)
    try {
      const entries: ZipEntryInput[] = []
      for (const item of completedItems) {
        if (!item.output) continue
        entries.push({
          name: getOutputFileName(item),
          data: new Uint8Array(await item.output.blob.arrayBuffer()),
        })
      }
      const zipBlob = await createZipBlob(entries, 0)
      if (!isMountedRef.current) return
      const zipBase = hasCustomBaseName && outputBaseName.trim().length > 0 ? outputBaseName : fallbackBase
      const zipName = sanitizeFilename(zipBase, 'zip', {
        fallbackBase,
        includeTimestamp: autoTimestamp,
        timestampDate: completedDate,
      })
      downloadGenericBlob(zipBlob, zipName)
    } catch {
      if (isMountedRef.current) {
        setError(
          tr(
            'Gagal membuat arsip ZIP, kemungkinan karena memori browser penuh. Unduh fotonya satu per satu.',
            'The ZIP archive could not be created, probably because browser memory is full. Download the photos one by one.',
          ),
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
    downloadSingle,
    fallbackBase,
    getOutputFileName,
    hasCustomBaseName,
    isZipping,
    outputBaseName,
  ])

  return {
    items,
    completedItems,
    targetItems,
    pendingCount,
    completedAt,
    rejectedFiles,
    settings,
    outputBaseName,
    fallbackBase,
    setOutputBaseName,
    totals,
    importProgress,
    isProcessing,
    isZipping,
    progress,
    error,
    addFiles,
    removeItem,
    updateSettings,
    dismissRejected,
    clearRejected,
    clearAll,
    processAll,
    cancelProcessing,
    getItemMime,
    getItemExt,
    getOutputFileName,
    downloadSingle,
    downloadResults,
  }
}

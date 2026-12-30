import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadGenericBlob } from '../../../core/download'
import {
  extractBaseName,
  formatBatchFilename,
  sanitizeFilename,
} from '../../../core/filename'
import { toolErrorMessage } from '../../../components/pdf/pdf-error'
import { validatePdfFile } from '../../../core/file-validator'
import { clampPdfRenderScale } from '../../../core/limits'
import { tr } from '../../../core/locale'
import { createDownscaledThumbnail, ObjectUrlRegistry } from '../../../core/memory'
import { parsePageRangeExpression } from '../../../core/page-range'
import { useAutoTimestamp, useT } from '../../../core/preferences'
import { useSuggestedName } from '../../../core/useSuggestedName'
import {
  canvasToBlob,
  findRenderGap,
  openPdfJsDocument,
  type OpenedPdfJs,
  type PdfJsPage,
} from '../../../core/pdf-render'
import { createZipBlob, type ZipEntryInput } from '../../../core/zip'
import {
  DEFAULT_PDF_TO_IMAGE_SETTINGS,
  type LoadedPdfInfo,
  type PdfToImageSettings,
  type RenderedPageItem,
} from '../types'

export function usePdfToImage() {
  const { pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const [pdfInfo, setPdfInfo] = useState<LoadedPdfInfo | null>(null)
  const [settings, setSettings] = useState<PdfToImageSettings>(DEFAULT_PDF_TO_IMAGE_SETTINGS)
  const [renderedPages, setRenderedPages] = useState<RenderedPageItem[]>([])
  const [completedAt, setCompletedAt] = useState<number | null>(null)
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [isLoadingPdf, setIsLoadingPdf] = useState(false)
  const [isRendering, setIsRendering] = useState(false)
  const [isZipping, setIsZipping] = useState(false)
  const [progress, setProgress] = useState<{
    current: number
    total: number
    pageNumber: number
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const openedRef = useRef<OpenedPdfJs | null>(null)
  const activeRenderTaskRef = useRef<ReturnType<PdfJsPage['render']> | null>(null)
  /** The run in progress; a cancelled run keeps its own object, so it can never come back to life. */
  const runRef = useRef<{ cancelled: boolean } | null>(null)
  const loadSeqRef = useRef(0)
  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const isMountedRef = useRef(true)

  const stopRun = useCallback(() => {
    if (runRef.current) runRef.current.cancelled = true
    runRef.current = null
    activeRenderTaskRef.current?.cancel()
    activeRenderTaskRef.current = null
  }, [])

  const destroyPdfDoc = useCallback(() => {
    stopRun()
    openedRef.current?.close()
    openedRef.current = null
  }, [stopRun])

  useEffect(() => {
    isMountedRef.current = true
    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      loadSeqRef.current += 1
      destroyPdfDoc()
      registry.revokeAll()
    }
  }, [destroyPdfDoc])

  const loadFile = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file || isRendering) return

      const loadSeq = ++loadSeqRef.current
      setIsLoadingPdf(true)
      setError(null)

      const validation = await validatePdfFile(file)
      if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return
      if (!validation.valid) {
        setError(validation.reason)
        setIsLoadingPdf(false)
        return
      }

      // Clear previous PDF & rendered URLs only after validation passes
      destroyPdfDoc()
      urlRegistryRef.current.revokeAll()
      setRenderedPages([])
      setSettingsDirty(false)

      try {
        const buffer = await file.arrayBuffer()
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return

        const opened = await openPdfJsDocument(new Uint8Array(buffer))
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) {
          opened.close()
          return
        }
        openedRef.current = opened
        const pageCount = opened.doc.numPages
        const resolvedName = file.name || tr('dokumen.pdf', 'document.pdf')
        setPdfInfo({
          file,
          name: resolvedName,
          size: file.size,
          pageCount,
        })
        setSettings((prev) => ({
          ...prev,
          rangeExpression: pageCount > 1 ? `1-${Math.min(3, pageCount)}` : '1',
        }))
      } catch (err) {
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return
        const message = toolErrorMessage(err, tr)
        setPdfInfo(null)
        setError(message)
      } finally {
        if (isMountedRef.current && loadSeqRef.current === loadSeq) {
          setIsLoadingPdf(false)
        }
      }
    },
    [destroyPdfDoc, isRendering],
  )

  const parsedRange = useMemo(() => {
    if (!pdfInfo || settings.selectionMode !== 'range') return null
    return parsePageRangeExpression(settings.rangeExpression, pdfInfo.pageCount)
  }, [pdfInfo, settings.rangeExpression, settings.selectionMode])

  const targetPageNumbers = useMemo(() => {
    if (!pdfInfo) return []
    if (settings.selectionMode === 'all') {
      return Array.from({ length: pdfInfo.pageCount }, (_, i) => i + 1)
    }
    return parsedRange?.valid ? parsedRange.pages : []
  }, [parsedRange, pdfInfo, settings.selectionMode])

  const fallbackBase = extractBaseName(pdfInfo?.name ?? '', 'pdf') || pick('dokumen', 'document')
  const pageLabel = pick('halaman', 'page')
  const { name: outputBaseName, setName: setOutputBaseName } = useSuggestedName(fallbackBase)

  const updateSettings = useCallback(
    (partial: Partial<PdfToImageSettings>) => {
      if (renderedPages.length > 0) setSettingsDirty(true)
      setSettings((prev) => ({ ...prev, ...partial }))
    },
    [renderedPages.length],
  )

  const cancelRender = useCallback(() => {
    if (!isRendering) return
    stopRun()
    setIsRendering(false)
    setProgress(null)
  }, [isRendering, stopRun])

  const reset = useCallback(() => {
    loadSeqRef.current += 1
    destroyPdfDoc()
    urlRegistryRef.current.revokeAll()
    setPdfInfo(null)
    setRenderedPages([])
    setCompletedAt(null)
    setSettingsDirty(false)
    setError(null)
    setIsRendering(false)
    setProgress(null)
    setSettings(DEFAULT_PDF_TO_IMAGE_SETTINGS)
  }, [destroyPdfDoc])

  const renderPages = useCallback(async () => {
    const doc = openedRef.current?.doc
    if (!doc || !pdfInfo || isRendering) return

    if (targetPageNumbers.length === 0) {
      setError(tr('Rentang halaman tidak valid atau kosong.', 'The page range is empty or invalid.'))
      return
    }

    const run = { cancelled: false }
    runRef.current = run
    const isStopped = () => run.cancelled || !isMountedRef.current
    urlRegistryRef.current.revokeAll()
    setRenderedPages([])
    setCompletedAt(null)
    setSettingsDirty(false)
    setError(null)
    setIsRendering(true)

    const total = targetPageNumbers.length
    const ext = settings.format === 'image/png' ? 'png' : 'jpg'
    const stem = fallbackBase
    const maxTargetPage = targetPageNumbers.reduce((max, n) => Math.max(max, n), 1)
    const totalCount = Math.max(total, maxTargetPage)

    try {
      for (let idx = 0; idx < total; idx += 1) {
        if (isStopped()) break

        const pageNumber = targetPageNumbers[idx]
        setProgress({ current: idx + 1, total, pageNumber })

        const page = await doc.getPage(pageNumber)
        const baseViewport = page.getViewport({ scale: 1 })
        const safeScale = clampPdfRenderScale(
          baseViewport.width,
          baseViewport.height,
          settings.scale,
        )
        const viewport = page.getViewport({ scale: safeScale })
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.floor(viewport.width))
        canvas.height = Math.max(1, Math.floor(viewport.height))

        try {
          const ctx = canvas.getContext('2d', { alpha: settings.format === 'image/png' })
          if (!ctx) {
            throw new RangeError('Canvas memory is full')
          }

          // Fill solid white behind JPEG outputs so transparent PDF pages never render black
          if (settings.format === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
          }

          const renderTask = page.render({ canvas, canvasContext: ctx, viewport })
          activeRenderTaskRef.current = renderTask
          await renderTask.promise
          activeRenderTaskRef.current = null

          if (isStopped()) break
          // pdf.js only logs what it could not draw; a page with a hole must not look finished
          const gap = findRenderGap(doc, page)
          if (gap) throw gap

          const blob = await canvasToBlob(canvas, settings.format, 0.9)
          const thumb = await createDownscaledThumbnail(
            blob,
            settings.format,
            urlRegistryRef.current,
            320,
          )

          if (isStopped()) {
            urlRegistryRef.current.revoke(thumb.thumbnailUrl)
            break
          }

          const fileName = formatBatchFilename(
            outputBaseName || stem,
            pageNumber,
            totalCount,
            ext,
            { fallbackBase: stem, suffixLabel: pageLabel },
          )

          const renderedItem: RenderedPageItem = {
            pageNumber,
            fileName,
            blob,
            thumbnailUrl: thumb.thumbnailUrl,
            width: canvas.width,
            height: canvas.height,
            size: blob.size,
            format: settings.format,
          }

          setRenderedPages((prev) => [...prev, renderedItem])
        } finally {
          // Immediately free canvas GPU/RAM allocation after every single page
          canvas.width = 0
          canvas.height = 0
          page.cleanup()
        }
      }
      if (!isStopped() && total > 0) {
        setCompletedAt(Date.now())
      }
    } catch (err) {
      if (!isStopped()) setError(toolErrorMessage(err, tr))
    } finally {
      if (!isStopped()) {
        runRef.current = null
        activeRenderTaskRef.current = null
        setIsRendering(false)
        setProgress(null)
      }
    }
  }, [fallbackBase, isRendering, outputBaseName, pageLabel, pdfInfo, settings.format, settings.scale, targetPageNumbers])

  const completedDate = useMemo(
    () => (completedAt ? new Date(completedAt) : undefined),
    [completedAt],
  )

  const getPageOutputFileName = useCallback(
    (item: RenderedPageItem): string => {
      const stem = fallbackBase
      const itemExt = item.format === 'image/png' ? 'png' : 'jpg'
      const maxRenderedPage = renderedPages.reduce((max, p) => Math.max(max, p.pageNumber), 1)
      const totalCount = Math.max(renderedPages.length, maxRenderedPage, item.pageNumber)
      return formatBatchFilename(
        outputBaseName || stem,
        item.pageNumber,
        totalCount,
        itemExt,
        {
          fallbackBase: stem,
          suffixLabel: pageLabel,
          includeTimestamp: autoTimestamp,
          timestampDate: completedDate,
        },
      )
    },
    [autoTimestamp, completedDate, fallbackBase, outputBaseName, pageLabel, renderedPages],
  )

  const downloadSingle = useCallback(
    (item: RenderedPageItem) => {
      downloadGenericBlob(item.blob, getPageOutputFileName(item))
    },
    [getPageOutputFileName],
  )

  const downloadAllZip = useCallback(async () => {
    if (!pdfInfo || renderedPages.length === 0 || isZipping) return
    setIsZipping(true)
    try {
      const entries: ZipEntryInput[] = []
      for (let i = 0; i < renderedPages.length; i += 1) {
        const item = renderedPages[i]
        const buffer = await item.blob.arrayBuffer()
        entries.push({
          name: getPageOutputFileName(item),
          data: new Uint8Array(buffer),
        })
      }
      const zipBlob = await createZipBlob(entries, 0)
      if (!isMountedRef.current) return
      const zipFileName = sanitizeFilename(outputBaseName || fallbackBase, 'zip', {
        fallbackBase,
        includeTimestamp: autoTimestamp,
        timestampDate: completedDate,
      })
      downloadGenericBlob(zipBlob, zipFileName)
    } catch {
      if (isMountedRef.current) {
        setError(
          tr(
            'Gagal membuat arsip ZIP, kemungkinan memori browser penuh. Unduh halamannya satu per satu.',
            'The ZIP archive could not be created, browser memory is probably full. Download the pages one by one.',
          ),
        )
      }
    } finally {
      if (isMountedRef.current) {
        setIsZipping(false)
      }
    }
  }, [autoTimestamp, completedDate, fallbackBase, getPageOutputFileName, isZipping, outputBaseName, pdfInfo, renderedPages])

  const totalRenderedBytes = useMemo(
    () => renderedPages.reduce((sum, item) => sum + item.size, 0),
    [renderedPages],
  )

  return {
    pdfInfo,
    settings,
    outputBaseName,
    fallbackBase,
    pageLabel,
    setOutputBaseName,
    parsedRange,
    targetPageNumbers,
    renderedPages,
    completedAt,
    hasStaleResult: renderedPages.length > 0 && settingsDirty,
    totalRenderedBytes,
    isLoadingPdf,
    isRendering,
    isZipping,
    progress,
    error,
    loadFile,
    updateSettings,
    renderPages,
    cancelRender,
    reset,
    getPageOutputFileName,
    downloadSingle,
    downloadAllZip,
  }
}

import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadGenericBlob } from '../../../core/download'
import {
  extractBaseName,
  formatBatchFilename,
  sanitizeFilename,
} from '../../../core/filename'
import { validatePdfFile } from '../../../core/file-validator'
import { clampPdfRenderScale, MAX_IMAGE_PIXELS } from '../../../core/limits'
import { createDownscaledThumbnail, ObjectUrlRegistry } from '../../../core/memory'
import { parsePageRangeExpression } from '../../../core/page-range'
import { useAutoTimestamp } from '../../../core/preferences'
import { createZipBlob, type ZipEntryInput } from '../../../core/zip'
import {
  DEFAULT_PDF_TO_IMAGE_SETTINGS,
  type LoadedPdfInfo,
  type PdfToImageSettings,
  type RenderedPageItem,
} from '../types'

// Bind PDF.js worker URL resolved through Vite so bundled asset paths work seamlessly
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/jpeg' | 'image/png',
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal menghasilkan gambar dari kanvas halaman PDF.'))
          return
        }
        resolve(blob)
      },
      mime,
      mime === 'image/jpeg' ? quality : undefined,
    )
  })
}

export function usePdfToImage() {
  const { autoTimestamp } = useAutoTimestamp()
  const [pdfInfo, setPdfInfo] = useState<LoadedPdfInfo | null>(null)
  const [settings, setSettings] = useState<PdfToImageSettings>(DEFAULT_PDF_TO_IMAGE_SETTINGS)
  const [outputBaseName, setOutputBaseName] = useState('')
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

  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null)
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null)
  const activeRenderTaskRef = useRef<pdfjsLib.RenderTask | null>(null)
  const cancelledRef = useRef(false)
  const loadSeqRef = useRef(0)
  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const isMountedRef = useRef(true)

  const destroyPdfDoc = useCallback(() => {
    if (activeRenderTaskRef.current) {
      try {
        activeRenderTaskRef.current.cancel()
      } catch {
        // Ignore already-completed render task cancel
      }
      activeRenderTaskRef.current = null
    }
    if (pdfDocRef.current) {
      void pdfDocRef.current.cleanup().catch(() => {})
      pdfDocRef.current = null
    }
    if (loadingTaskRef.current) {
      void loadingTaskRef.current.destroy().catch(() => {})
      loadingTaskRef.current = null
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      loadSeqRef.current += 1
      cancelledRef.current = true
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
      cancelledRef.current = true
      destroyPdfDoc()
      urlRegistryRef.current.revokeAll()
      setRenderedPages([])
      setSettingsDirty(false)

      try {
        const buffer = await file.arrayBuffer()
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return

        // pdfjs-dist v6+ has completely removed eval()/new Function() glyph compilation;
        // enforce embedded image pixel cap & disable XFA forms as defense-in-depth.
        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(buffer),
          maxImageSize: MAX_IMAGE_PIXELS,
          enableXfa: false,
        })
        loadingTaskRef.current = loadingTask
        const doc = await loadingTask.promise

        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) {
          void loadingTask.destroy().catch(() => {})
          return
        }

        const pageCount = doc.numPages
        if (pageCount <= 0) {
          void loadingTask.destroy().catch(() => {})
          loadingTaskRef.current = null
          setPdfInfo(null)
          setOutputBaseName('')
          setError('Dokumen PDF tidak memiliki halaman untuk dirender.')
          return
        }

        pdfDocRef.current = doc
        const resolvedName = file.name || 'document.pdf'
        const initialBase = extractBaseName(resolvedName, 'pdf') || 'document'
        setPdfInfo({
          file,
          name: resolvedName,
          size: file.size,
          pageCount,
        })
        setOutputBaseName(initialBase)
        setSettings((prev) => ({
          ...prev,
          rangeExpression: pageCount > 1 ? `1-${Math.min(3, pageCount)}` : '1',
        }))
      } catch (err) {
        if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return
        const isPasswordError =
          err instanceof Error &&
          (err.name === 'PasswordException' || /password|encrypt/i.test(err.message))
        const message = isPasswordError
          ? 'Dokumen PDF dilindungi kata sandi (terenkripsi) dan tidak dapat dirender secara lokal.'
          : 'Gagal memuat dokumen PDF. Pastikan file tidak korup.'
        setPdfInfo(null)
        setOutputBaseName('')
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

  const fallbackBase = useMemo(
    () => (pdfInfo ? extractBaseName(pdfInfo.name, 'pdf') || 'document' : 'document'),
    [pdfInfo],
  )

  const updateSettings = useCallback(
    (partial: Partial<PdfToImageSettings>) => {
      if (renderedPages.length > 0) setSettingsDirty(true)
      setSettings((prev) => ({ ...prev, ...partial }))
    },
    [renderedPages.length],
  )

  const cancelRender = useCallback(() => {
    if (!isRendering) return
    cancelledRef.current = true
    if (activeRenderTaskRef.current) {
      try {
        activeRenderTaskRef.current.cancel()
      } catch {
        // Ignore
      }
      activeRenderTaskRef.current = null
    }
    setIsRendering(false)
    setProgress(null)
  }, [isRendering])

  const reset = useCallback(() => {
    loadSeqRef.current += 1
    cancelledRef.current = true
    destroyPdfDoc()
    urlRegistryRef.current.revokeAll()
    setPdfInfo(null)
    setOutputBaseName('')
    setRenderedPages([])
    setCompletedAt(null)
    setSettingsDirty(false)
    setError(null)
    setIsRendering(false)
    setProgress(null)
    setSettings(DEFAULT_PDF_TO_IMAGE_SETTINGS)
  }, [destroyPdfDoc])

  const renderPages = useCallback(async () => {
    const doc = pdfDocRef.current
    if (!doc || !pdfInfo || isRendering) return

    if (targetPageNumbers.length === 0) {
      setError('Rentang halaman tidak valid atau kosong.')
      return
    }

    cancelledRef.current = false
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
        if (cancelledRef.current || !isMountedRef.current) break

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
            throw new Error('Konteks 2D kanvas tidak tersedia.')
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

          if (cancelledRef.current || !isMountedRef.current) break

          const blob = await canvasToBlob(canvas, settings.format, 0.9)
          const thumb = await createDownscaledThumbnail(
            blob,
            settings.format,
            urlRegistryRef.current,
            320,
          )

          if (cancelledRef.current || !isMountedRef.current) {
            urlRegistryRef.current.revoke(thumb.thumbnailUrl)
            break
          }

          const fileName = formatBatchFilename(
            outputBaseName || stem,
            pageNumber,
            totalCount,
            ext,
            { fallbackBase: stem, suffixLabel: 'halaman' },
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
      if (!cancelledRef.current && isMountedRef.current && total > 0) {
        setCompletedAt(Date.now())
      }
    } catch (err) {
      if (!cancelledRef.current && isMountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Terjadi kesalahan saat merender halaman PDF.',
        )
      }
    } finally {
      activeRenderTaskRef.current = null
      if (isMountedRef.current) {
        setIsRendering(false)
        setProgress(null)
      }
    }
  }, [fallbackBase, isRendering, outputBaseName, pdfInfo, settings.format, settings.scale, targetPageNumbers])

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
          suffixLabel: 'halaman',
          includeTimestamp: autoTimestamp,
          timestampDate: completedDate,
        },
      )
    },
    [autoTimestamp, completedDate, fallbackBase, outputBaseName, renderedPages],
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
    } catch (err) {
      if (isMountedRef.current) {
        setError(
          err instanceof Error && err.message ? err.message : 'Gagal membuat arsip ZIP.',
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

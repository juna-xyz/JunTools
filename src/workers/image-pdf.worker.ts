import type { PDFDocument, PDFImage } from 'pdf-lib'
import { classifyImageDecodeError, safeCreateImageBitmap } from '../core/bitmap-utils'
import { assertSafeImageDimensions, clampCanvasDimensions } from '../core/limits'
import type {
  CompressionPreset,
  MarginOption,
  OrientationOption,
  PageSizeOption,
  PdfConversionSettings,
  RotationDegrees,
  WorkerImageInput,
  WorkerRequest,
  WorkerResponse,
} from './image-pdf.types'

interface WorkerGlobal {
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
}

const workerScope = self as unknown as WorkerGlobal

const MM_TO_PT = 72 / 25.4

const MARGIN_POINTS: Record<MarginOption, number> = {
  none: 0,
  thin: 10 * MM_TO_PT,
  normal: 20 * MM_TO_PT,
}

const PAGE_DIMENSIONS: Record<Exclude<PageSizeOption, 'fit'>, { short: number; long: number }> = {
  a4: { short: 595.28, long: 841.89 },
  // F4 / Folio, the Indonesian office paper: 215 x 330 mm
  f4: { short: 609.45, long: 935.43 },
  letter: { short: 612, long: 792 },
}

const COMPRESSION_CONFIG: Record<
  Exclude<CompressionPreset, 'original'>,
  { maxDimension: number; quality: number }
> = {
  balanced: { maxDimension: 2000, quality: 0.8 },
  small: { maxDimension: 1400, quality: 0.65 },
}

const cancelledJobIds = new Set<string>()
let activeJobId: string | null = null

/**
 * Reads JPEG EXIF Orientation tag (0x0112) from APP1 header.
 * Returns 1 (normal) if no EXIF orientation tag is found.
 */
async function readJpegExifOrientation(file: File): Promise<number> {
  try {
    const slice = await file.slice(0, 65_536).arrayBuffer()
    const view = new DataView(slice)
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return 1
    }

    let offset = 2
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset, false)
      offset += 2

      // Stop at Start of Scan (SOS) or End of Image (EOI)
      if (marker === 0xffda || marker === 0xffd9) {
        break
      }

      // Standalone markers without length
      if (marker >= 0xffd0 && marker <= 0xffd7) {
        continue
      }

      const segmentLength = view.getUint16(offset, false)
      if (segmentLength < 2 || offset + segmentLength > view.byteLength) {
        break
      }

      // APP1 Exif header: "Exif\0\0" (0x45786966 0x0000)
      if (
        marker === 0xffe1 &&
        offset + 14 <= view.byteLength &&
        view.getUint32(offset + 2, false) === 0x45786966 &&
        view.getUint16(offset + 6, false) === 0x0000
      ) {
        const tiffStart = offset + 8
        const byteOrder = view.getUint16(tiffStart, false)
        const littleEndian = byteOrder === 0x4949
        if (!littleEndian && byteOrder !== 0x4d4d) {
          return 1
        }

        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian)
        const ifdStart = tiffStart + firstIfdOffset
        if (ifdStart + 2 > view.byteLength) {
          return 1
        }

        const entries = view.getUint16(ifdStart, littleEndian)
        for (let i = 0; i < entries; i += 1) {
          const entryOffset = ifdStart + 2 + i * 12
          if (entryOffset + 12 > view.byteLength) break
          const tag = view.getUint16(entryOffset, littleEndian)
          if (tag === 0x0112) {
            return view.getUint16(entryOffset + 8, littleEndian)
          }
        }
        return 1
      }

      offset += segmentLength
    }
  } catch {
    // Default safely if header parsing encounters malformed segment
  }
  return 1
}

interface ProcessedImagePayload {
  bytes: Uint8Array
  format: 'jpeg' | 'png'
}

/**
 * Decodes via `safeCreateImageBitmap` (`from-image` → no-options Safari fallback),
 * applies user rotation & optional downscale/JPEG compression on an `OffscreenCanvas`
 * (clamped safely for iOS Safari canvas limits and filling `#FFFFFF` behind transparent PNGs),
 * and cleans up bitmap & canvas memory immediately in `finally`.
 */
async function renderNormalizedImage(
  item: WorkerImageInput,
  compression: CompressionPreset,
): Promise<ProcessedImagePayload> {
  const bitmap = await safeCreateImageBitmap(item.file)

  try {
    const srcWidth = bitmap.width
    const srcHeight = bitmap.height

    assertSafeImageDimensions(srcWidth, srcHeight)

    const rotation: RotationDegrees = item.rotation
    const swapsAxes = rotation === 90 || rotation === 270
    const rotatedWidth = swapsAxes ? srcHeight : srcWidth
    const rotatedHeight = swapsAxes ? srcWidth : srcHeight

    const isCompressedJpeg = compression !== 'original'
    const maxDimension = isCompressedJpeg
      ? COMPRESSION_CONFIG[compression].maxDimension
      : Number.POSITIVE_INFINITY
    const longestSide = Math.max(rotatedWidth, rotatedHeight)
    const scale = longestSide > maxDimension ? maxDimension / longestSide : 1

    const rawTargetWidth = Math.max(1, Math.round(rotatedWidth * scale))
    const rawTargetHeight = Math.max(1, Math.round(rotatedHeight * scale))
    const { width: targetWidth, height: targetHeight } = clampCanvasDimensions(
      rawTargetWidth,
      rawTargetHeight,
    )

    const outputFormat: 'jpeg' | 'png' =
      isCompressedJpeg || item.mimeType === 'image/jpeg' ? 'jpeg' : 'png'
    const outputMime = outputFormat === 'jpeg' ? 'image/jpeg' : 'image/png'
    const quality = isCompressedJpeg ? COMPRESSION_CONFIG[compression].quality : 0.94

    const canvas = new OffscreenCanvas(targetWidth, targetHeight)
    try {
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('Context 2D OffscreenCanvas tidak tersedia di browser ini.')
      }

      // Fill pure white before drawing when outputting JPEG so transparent PNG areas never turn black
      if (outputFormat === 'jpeg') {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, targetWidth, targetHeight)
      }

      ctx.save()
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.translate(targetWidth / 2, targetHeight / 2)
      if (rotation !== 0) {
        ctx.rotate((rotation * Math.PI) / 180)
      }
      const drawWidth = swapsAxes ? targetHeight : targetWidth
      const drawHeight = swapsAxes ? targetWidth : targetHeight
      ctx.drawImage(bitmap, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight)
      ctx.restore()

      const blob =
        outputFormat === 'jpeg'
          ? await canvas.convertToBlob({ type: outputMime, quality })
          : await canvas.convertToBlob({ type: outputMime })

      const bytes = new Uint8Array(await blob.arrayBuffer())
      return { bytes, format: outputFormat }
    } finally {
      // Immediately release GPU/RAM backing store
      canvas.width = 0
      canvas.height = 0
    }
  } finally {
    bitmap.close()
  }
}

async function embedImageIntoPdf(
  pdfDoc: PDFDocument,
  item: WorkerImageInput,
  compression: CompressionPreset,
): Promise<PDFImage> {
  // Fast zero-reencode path for Original preset on native PDF-embeddable JPG/PNG
  // when no user rotation and no non-standard EXIF orientation is present.
  // WebP is always normalized through OffscreenCanvas since pdf-lib embeds JPEG/PNG natively.
  if (
    compression === 'original' &&
    item.rotation === 0 &&
    (item.mimeType === 'image/jpeg' || item.mimeType === 'image/png')
  ) {
    const exifOrientation =
      item.mimeType === 'image/jpeg' ? await readJpegExifOrientation(item.file) : 1

    if (exifOrientation === 1) {
      try {
        const rawBytes = new Uint8Array(await item.file.arrayBuffer())
        const direct =
          item.mimeType === 'image/png'
            ? await pdfDoc.embedPng(rawBytes)
            : await pdfDoc.embedJpg(rawBytes)
        assertSafeImageDimensions(direct.width, direct.height)
        return direct
      } catch {
        // Fallback to OffscreenCanvas normalization for exotic/oversized encodings
      }
    }
  }

  const processed = await renderNormalizedImage(item, compression)
  return processed.format === 'png'
    ? await pdfDoc.embedPng(processed.bytes)
    : await pdfDoc.embedJpg(processed.bytes)
}

function computePageLayout(
  imgWidth: number,
  imgHeight: number,
  pageSize: PageSizeOption,
  orientation: OrientationOption,
  margin: MarginOption,
): { pageWidth: number; pageHeight: number; x: number; y: number; drawWidth: number; drawHeight: number } {
  const safeImgW = Math.max(1, imgWidth)
  const safeImgH = Math.max(1, imgHeight)
  const marginPt = MARGIN_POINTS[margin]

  if (pageSize === 'fit') {
    return {
      pageWidth: safeImgW + marginPt * 2,
      pageHeight: safeImgH + marginPt * 2,
      x: marginPt,
      y: marginPt,
      drawWidth: safeImgW,
      drawHeight: safeImgH,
    }
  }

  const dim = PAGE_DIMENSIONS[pageSize]
  const isLandscape =
    orientation === 'landscape'
      ? true
      : orientation === 'portrait'
        ? false
        : safeImgW > safeImgH

  const pageWidth = isLandscape ? dim.long : dim.short
  const pageHeight = isLandscape ? dim.short : dim.long

  const availableWidth = Math.max(1, pageWidth - marginPt * 2)
  const availableHeight = Math.max(1, pageHeight - marginPt * 2)
  const scale = Math.min(availableWidth / safeImgW, availableHeight / safeImgH)

  const drawWidth = safeImgW * scale
  const drawHeight = safeImgH * scale
  const x = (pageWidth - drawWidth) / 2
  const y = (pageHeight - drawHeight) / 2

  return { pageWidth, pageHeight, x, y, drawWidth, drawHeight }
}

async function handleConvert(
  jobId: string,
  items: WorkerImageInput[],
  settings: PdfConversionSettings,
): Promise<void> {
  const isCancelled = () => cancelledJobIds.has(jobId) || activeJobId !== jobId

  const total = items.length
  if (total === 0) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: 'Tidak ada gambar valid untuk dikonversi.',
    })
    return
  }

  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: 0,
    total,
    fileName: '',
    stage: 'loading-engine',
  })

  // Lazy-import pdf-lib inside worker to keep the main application bundle minimal
  const { PDFDocument: PdfLibDocument } = await import('pdf-lib')

  if (isCancelled()) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const pdfDoc = await PdfLibDocument.create()
  pdfDoc.setCreator('JunTools (tools.junspace.dev)')
  pdfDoc.setProducer('JunTools Client-Side PDF Engine')
  pdfDoc.setCreationDate(new Date())

  let pageCount = 0
  let skippedCount = 0

  // Strict sequential loop (1 image at a time) to bound peak RAM on mobile devices
  for (let index = 0; index < total; index += 1) {
    if (isCancelled()) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    const item = items[index]
    workerScope.postMessage({
      type: 'progress',
      jobId,
      current: index + 1,
      total,
      fileName: item.fileName,
      stage: 'processing-image',
    })

    try {
      const embedded = await embedImageIntoPdf(pdfDoc, item, settings.compression)
      if (isCancelled()) {
        workerScope.postMessage({ type: 'cancelled', jobId })
        return
      }

      const layout = computePageLayout(
        embedded.width,
        embedded.height,
        settings.pageSize,
        settings.orientation,
        settings.margin,
      )

      const page = pdfDoc.addPage([layout.pageWidth, layout.pageHeight])
      page.drawImage(embedded, {
        x: layout.x,
        y: layout.y,
        width: layout.drawWidth,
        height: layout.drawHeight,
      })
      pageCount += 1
    } catch (err) {
      if (isCancelled()) {
        workerScope.postMessage({ type: 'cancelled', jobId })
        return
      }
      skippedCount += 1
      const classified = classifyImageDecodeError(err)
      workerScope.postMessage({
        type: 'skipped-file',
        jobId,
        id: item.id,
        fileName: item.fileName,
        reason: classified.message,
      })
    }
  }

  if (isCancelled()) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  if (pageCount === 0) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: 'Semua gambar gagal diproses. Pastikan file JPG/PNG tidak rusak.',
    })
    return
  }

  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: total,
    total,
    fileName: '',
    stage: 'saving-pdf',
  })

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true })
  if (isCancelled()) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  // Copy into a tightly sized ArrayBuffer before transferring zero-copy back to main thread
  const buffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength,
  ) as ArrayBuffer

  workerScope.postMessage(
    {
      type: 'complete',
      jobId,
      pdfBytes: buffer,
      pageCount,
      skippedCount,
    },
    [buffer],
  )
}

workerScope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data

  if (message.type === 'cancel') {
    cancelledJobIds.add(message.jobId)
    if (activeJobId === message.jobId) {
      activeJobId = null
    }
    return
  }

  if (message.type === 'convert') {
    activeJobId = message.jobId
    cancelledJobIds.delete(message.jobId)
    handleConvert(message.jobId, message.items, message.settings)
      .catch((err: unknown) => {
        if (cancelledJobIds.has(message.jobId)) {
          workerScope.postMessage({ type: 'cancelled', jobId: message.jobId })
          return
        }
        const errorMessage =
          err instanceof Error && err.message
            ? err.message
            : 'Terjadi kesalahan tak terduga saat membangun PDF.'
        workerScope.postMessage({
          type: 'error',
          jobId: message.jobId,
          message: errorMessage,
        })
      })
      .finally(() => {
        cancelledJobIds.delete(message.jobId)
      })
  }
}

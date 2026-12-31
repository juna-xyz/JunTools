import type { PDFDocument, PDFImage } from 'pdf-lib'
import {
  assertDecodableImageHeader,
  classifyImageDecodeError,
  safeCreateImageBitmap,
} from '../core/bitmap-utils'
import { computePdfPageLayout } from '../core/image-decoder'
import { withoutJpegMetadata } from '../core/jpeg-metadata'
import { assertSafeImageDimensions, clampCanvasDimensions } from '../core/limits'
import { setWorkerLocale, tr } from '../core/locale'
import type {
  CompressionPreset,
  PdfConversionSettings,
  RotationDegrees,
  WorkerImageInput,
  WorkerRequest,
  WorkerResponse,
} from './image-pdf.types'
import { SITE_HOST } from '../core/site'

interface WorkerGlobal {
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
}

const workerScope = self as unknown as WorkerGlobal

const COMPRESSION_CONFIG: Record<
  Exclude<CompressionPreset, 'original'>,
  { maxDimension: number; quality: number }
> = {
  balanced: { maxDimension: 2000, quality: 0.8 },
  small: { maxDimension: 1400, quality: 0.65 },
}

const cancelledJobIds = new Set<string>()
let activeJobId: string | null = null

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
        throw new Error('Canvas memory is full')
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
    const header = await assertDecodableImageHeader(item.file)

    if ((header?.orientation ?? 1) === 1) {
      try {
        const original = new Uint8Array(await item.file.arrayBuffer())
        // The photo's GPS position and camera data have no place in a PDF that gets shared
        const rawBytes = item.mimeType === 'image/jpeg' ? withoutJpegMetadata(original) : original
        if (!rawBytes) throw new Error('Unusual JPEG layout')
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
      message: tr('Tidak ada gambar valid untuk dikonversi.', 'There are no valid images to convert.'),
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
  pdfDoc.setCreator(`JunTools (${SITE_HOST})`)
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

      const layout = computePdfPageLayout(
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
      message: tr(
        'Semua gambar gagal diproses. Pastikan filenya tidak rusak.',
        'None of the images could be processed. Check that the files are not damaged.',
      ),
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
    setWorkerLocale(message.locale)
    activeJobId = message.jobId
    cancelledJobIds.delete(message.jobId)
    handleConvert(message.jobId, message.items, message.settings)
      .catch((err: unknown) => {
        if (cancelledJobIds.has(message.jobId)) {
          workerScope.postMessage({ type: 'cancelled', jobId: message.jobId })
          return
        }
        const errorMessage =
          err instanceof RangeError
            ? tr('Memori browser tidak cukup. Pilih kompresi Seimbang atau Kecil.', 'Not enough browser memory. Choose the Balanced or Small compression.')
            : tr('PDF gagal dibuat. Coba lagi dengan lebih sedikit gambar.', 'The PDF could not be created. Try again with fewer images.')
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

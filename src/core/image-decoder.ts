import type {
  CompressionPreset,
  MarginOption,
  OrientationOption,
  PageSizeOption,
  PdfConversionSettings,
  RotationDegrees,
  WorkerImageInput,
  WorkerStage,
} from '../workers/image-pdf.types'
import type { OutputImageMime } from '../workers/image-process.types'
import {
  assertDecodableImageHeader,
  classifyImageDecodeError,
  closeJpeg,
  createEncodeError,
  fitOutputSize,
  ImageDecodeError,
  safeCreateImageBitmap,
} from './bitmap-utils'
import { convertDisplayP3ToSrgb, decodeHeicToBitmap } from './heic'
import { assertSafeImageDimensions, clampCanvasDimensions } from './limits'
import { tr } from './locale'
import type { ObjectUrlRegistry } from './memory'
import { encodeWithinLimits } from './target-size'
import { SITE_HOST } from './site'

export interface DecodedImageHandle {
  source: ImageBitmap | HTMLImageElement
  width: number
  height: number
  /** True when Layer 3 (`HTMLImageElement`) was needed because `createImageBitmap` failed/unavailable. */
  usedHtmlFallback: boolean
  dispose: () => void
}

export interface SafariThumbnailResult {
  thumbnailUrl: string
  naturalWidth: number
  naturalHeight: number
  /** True when WebKit lacked `OffscreenCanvas` or `createImageBitmap` failed on this image. */
  usedMainThreadFallback: boolean
  hasTransparency: boolean
  /** Not a single pixel was drawn. */
  isEmpty: boolean
}

export interface HeicDecodeResult {
  file: File
  /** Size of the photo itself; `file` is smaller when the photo exceeds this browser's canvas. */
  originalWidth: number
  originalHeight: number
}

export interface MainThreadEncodeOptions {
  outputMime: OutputImageMime
  quality: number
  maxDimension?: number | null
  rotation?: RotationDegrees
  formatLabel?: string
  /** Optional hard ceiling in bytes (same search as the image worker). */
  targetBytes?: number | null
  minQuality?: number
  /** Lower the quality (never the pixels) when the result would not be smaller than this. */
  belowBytes?: number
  isCancelled?: () => boolean
}

export interface MainThreadEncodeResult {
  blob: Blob
  mime: OutputImageMime
  width: number
  height: number
  /** Present only when `targetBytes` was requested. */
  metTarget?: boolean
  /** Present only when the quality had to drop to stay under `belowBytes`. */
  loweredQuality?: number
}

const DEFAULT_THUMBNAIL_MAX_WIDTH = 320

function supportsAlphaChannel(mime: string): boolean {
  return (
    mime === 'image/png' ||
    mime === 'image/webp' ||
    mime === 'image/gif' ||
    mime === 'image/avif'
  )
}

/**
 * Returns true when the current browser environment appears capable of running
 * OffscreenCanvas + createImageBitmap inside a dedicated Web Worker.
 */
export function canUseImageWorker(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function'
  )
}

/**
 * Layer 3 universal main-thread decoder: loads any browser-supported image Blob
 * (including native HEIC on iOS/macOS Safari and iPhone UUID JPEGs) via
 * `HTMLImageElement` + `URL.createObjectURL(blob)`, revoking the object URL on dispose.
 */
export async function decodeViaHtmlImage(blob: Blob): Promise<DecodedImageHandle> {
  if (typeof Image === 'undefined' || typeof URL === 'undefined') {
    throw new ImageDecodeError(
      'UNSUPPORTED_FORMAT',
      tr('Browser ini tidak bisa membuka gambar.', 'This browser cannot open images.'),
    )
  }
  const header = await assertDecodableImageHeader(blob)

  const objectUrl = URL.createObjectURL(closeJpeg(blob, header))
  const img = new Image()
  img.decoding = 'async'

  let disposed = false
  const dispose = () => {
    if (disposed) return
    disposed = true
    img.onload = null
    img.onerror = null
    img.src = ''
    URL.revokeObjectURL(objectUrl)
  }

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () =>
        reject(new Error('HTMLImageElement could not load or decode the image data'))
      img.src = objectUrl
    })

    // Ensure raster frames are decoded before drawImage (avoiding Safari blank-draw races)
    if (typeof img.decode === 'function') {
      try {
        await img.decode()
      } catch {
        // `onload` already succeeded with valid dimensions; ignore WebKit decode() quirks on GIFs
      }
    }

    const width = img.naturalWidth || img.width
    const height = img.naturalHeight || img.height
    if (!width || !height) {
      throw new Error('Image loaded with a size of 0×0')
    }

    return {
      source: img,
      width,
      height,
      usedHtmlFallback: true,
      dispose,
    }
  } catch (err) {
    dispose()
    throw err
  }
}

/**
 * Layer 2 → Layer 3 unified decoder:
 * 1) Tries `safeCreateImageBitmap` (`from-image` → no-options fallback).
 * 2) If `createImageBitmap` is unavailable or fails (common iOS Safari WebKit issue),
 *    automatically falls back to Layer 3 (`HTMLImageElement`).
 */
export async function decodeImageSource(
  blob: Blob,
  context: { isHeic?: boolean; formatLabel?: string } = {},
): Promise<DecodedImageHandle> {
  // Layer 2: Safe createImageBitmap
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await safeCreateImageBitmap(blob)
      let closed = false
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        usedHtmlFallback: false,
        dispose: () => {
          if (closed) return
          closed = true
          bitmap.close()
        },
      }
    } catch (err) {
      // Too large or unreadable: Layer 3 would only refuse it again
      if (err instanceof ImageDecodeError) throw err
      // Escalate silently to Layer 3 HTMLImageElement fallback
    }
  }

  // Layer 3: Universal HTMLImageElement fallback
  try {
    return await decodeViaHtmlImage(blob)
  } catch (htmlErr) {
    throw classifyImageDecodeError(htmlErr, context)
  }
}

function renderToHtmlCanvasBlob(
  source: CanvasImageSource,
  targetWidth: number,
  targetHeight: number,
  outputMime: OutputImageMime,
  quality: number,
  rotation: RotationDegrees = 0,
  /** Reads or changes the finished pixels before they are encoded. */
  onDrawn?: (ctx: CanvasRenderingContext2D) => void,
): Promise<{ blob: Blob; mime: OutputImageMime }> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const cleanup = () => {
      canvas.width = 0
      canvas.height = 0
    }

    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: onDrawn !== undefined })
      if (!ctx) {
        cleanup()
        reject(createEncodeError())
        return
      }

      const drawToCanvas = (fillWhite: boolean) => {
        ctx.clearRect(0, 0, targetWidth, targetHeight)
        if (fillWhite) {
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
        const swapsAxes = rotation === 90 || rotation === 270
        const drawW = swapsAxes ? targetHeight : targetWidth
        const drawH = swapsAxes ? targetWidth : targetHeight
        ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH)
        ctx.restore()
        onDrawn?.(ctx)
      }

      drawToCanvas(outputMime === 'image/jpeg')

      const clampedQuality = Math.min(1, Math.max(0.1, quality))
      const qualityArg = outputMime === 'image/png' ? undefined : clampedQuality

      canvas.toBlob(
        (blob) => {
          if (blob && (outputMime !== 'image/webp' || blob.type === 'image/webp')) {
            cleanup()
            resolve({ blob, mime: outputMime })
            return
          }

          // Fallback to JPEG if Safari's HTMLCanvasElement.toBlob doesn't encode image/webp
          if (outputMime === 'image/webp') {
            try {
              drawToCanvas(true)
              canvas.toBlob(
                (fallbackBlob) => {
                  cleanup()
                  if (!fallbackBlob) {
                    reject(createEncodeError())
                    return
                  }
                  resolve({ blob: fallbackBlob, mime: 'image/jpeg' })
                },
                'image/jpeg',
                clampedQuality,
              )
              return
            } catch (fallbackErr) {
              cleanup()
              reject(fallbackErr)
              return
            }
          }

          cleanup()
          reject(createEncodeError())
        },
        outputMime,
        qualityArg,
      )
    } catch (err) {
      cleanup()
      reject(err)
    }
  })
}

interface AlphaSummary {
  hasTransparency: boolean
  isEmpty: boolean
}

function readAlpha(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
): AlphaSummary {
  const { data } = ctx.getImageData(0, 0, width, height)
  let min = 255
  let max = 0
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < min) min = data[i]
    if (data[i] > max) max = data[i]
  }
  return { hasTransparency: min < 255, isEmpty: max === 0 }
}

async function renderThumbnailBlob(
  decoded: DecodedImageHandle,
  targetWidth: number,
  targetHeight: number,
  sourceMime: string,
): Promise<{ blob: Blob; usedHtmlCanvas: boolean; alpha: AlphaSummary }> {
  const preserveAlpha = supportsAlphaChannel(sourceMime)
  const preferredMime: OutputImageMime = preserveAlpha ? 'image/webp' : 'image/jpeg'
  const fallbackMime: OutputImageMime = preserveAlpha ? 'image/png' : 'image/jpeg'
  let alpha: AlphaSummary = { hasTransparency: false, isEmpty: false }

  if (!decoded.usedHtmlFallback && typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(targetWidth, targetHeight)
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: preserveAlpha })
      if (ctx) {
        if (!preserveAlpha) {
          ctx.fillStyle = '#FFFFFF'
          ctx.fillRect(0, 0, targetWidth, targetHeight)
        }
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight)
        if (preserveAlpha) alpha = readAlpha(ctx, targetWidth, targetHeight)

        try {
          const blob = await canvas.convertToBlob({ type: preferredMime, quality: 0.78 })
          return { blob, usedHtmlCanvas: false, alpha }
        } catch {
          const blob = await canvas.convertToBlob({ type: fallbackMime, quality: 0.8 })
          return { blob, usedHtmlCanvas: false, alpha }
        }
      }
    } catch {
      // Fall through cleanly to HTML <canvas> below
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  }

  const { blob } = await renderToHtmlCanvasBlob(
    decoded.source,
    targetWidth,
    targetHeight,
    fallbackMime,
    0.8,
    0,
    preserveAlpha
      ? (ctx) => {
          alpha = readAlpha(ctx, targetWidth, targetHeight)
        }
      : undefined,
  )
  return { blob, usedHtmlCanvas: true, alpha }
}

/** False when a browser reports a picture as loaded but draws nothing. */
function drawsPixels(source: CanvasImageSource): boolean {
  const canvas = document.createElement('canvas')
  canvas.width = 8
  canvas.height = 8
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return true
  ctx.drawImage(source, 0, 0, 8, 8)
  return ctx.getImageData(0, 0, 8, 8).data.some((value) => value > 0)
}

/** Safari 17+ opens HEIC by itself; `null` in every browser that cannot. */
async function openNativeHeic(file: File): Promise<DecodedImageHandle | null> {
  try {
    const decoded = await decodeViaHtmlImage(file)
    if (drawsPixels(decoded.source)) return decoded
    decoded.dispose()
  } catch (err) {
    // Too large or unreadable: the WASM decoder would fail as well, only slower
    if (err instanceof ImageDecodeError) throw err
  }
  return null
}

/**
 * Layer 1 (HEIC Safari-Safe Decoder), returning a JPEG or PNG every other step can open:
 * 1) Native `HTMLImageElement` where the browser has it (Safari): right colours, far less memory
 *    for 24/48 MP iPhone photos, and no 3 MB decoder download.
 * 2) `heic-to/csp` (CSP-safe libheif without `unsafe-eval`) everywhere else, with the
 *    Display P3 pixels of iPhone photos converted to the canvas's sRGB.
 * 3) If both fail, throws a truthful classified `ImageDecodeError`.
 */
export async function decodeHeic(
  file: File,
  targetMime: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality: number = 0.92,
): Promise<HeicDecodeResult> {
  let source: CanvasImageSource
  let width: number
  let height: number
  let dispose: () => void
  let onDrawn: ((ctx: CanvasRenderingContext2D) => void) | undefined
  let size = { width: 0, height: 0 }

  try {
    const native = await openNativeHeic(file)
    if (native) {
      ;({ source, width, height, dispose } = native)
    } else {
      const header = await assertDecodableImageHeader(file)
      const bitmap = await decodeHeicToBitmap(file)
      source = bitmap
      width = bitmap.width
      height = bitmap.height
      dispose = () => bitmap.close()
      if (header?.displayP3) onDrawn = (ctx) => convertDisplayP3ToSrgb(ctx, size.width, size.height)
    }
  } catch (err) {
    throw classifyImageDecodeError(err, { isHeic: true, formatLabel: 'HEIC' })
  }

  try {
    size = fitOutputSize(width, height, { outputMime: targetMime })
    const { blob, mime } = await renderToHtmlCanvasBlob(
      source,
      size.width,
      size.height,
      targetMime,
      quality,
      0,
      onDrawn,
    )
    const ext = mime === 'image/png' ? 'png' : 'jpg'
    const stem = file.name.replace(/\.(heic|heif)$/i, '') || 'heic-image'
    return {
      file: new File([blob], `${stem}.${ext}`, {
        type: mime,
        lastModified: file.lastModified || Date.now(),
      }),
      originalWidth: width,
      originalHeight: height,
    }
  } catch (err) {
    throw classifyImageDecodeError(err, { isHeic: true, formatLabel: 'HEIC' })
  } finally {
    dispose()
  }
}

/** `decodeHeic` for callers that only need the decodable file. */
export async function decodeHeicSafariSafe(
  file: File,
  targetMime: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality: number = 0.92,
): Promise<File> {
  return (await decodeHeic(file, targetMime, quality)).file
}

/**
 * Multi-tier Safari-safe thumbnail generator:
 * Layer 2 (`safeCreateImageBitmap`) → Layer 3 (`HTMLImageElement` + `<canvas>`),
 * enforcing dimension ceilings and deterministic memory cleanup in `finally`.
 */
export async function createSafariSafeThumbnail(
  file: Blob,
  sourceMime: string,
  registry: ObjectUrlRegistry,
  maxWidth: number = DEFAULT_THUMBNAIL_MAX_WIDTH,
  formatLabel?: string,
  /** For tools that shrink what does not fit one canvas; the pre-decode size guard still applies. */
  allowOversized: boolean = false,
): Promise<SafariThumbnailResult> {
  const decoded = await decodeImageSource(file, { formatLabel })

  try {
    const naturalWidth = decoded.width
    const naturalHeight = decoded.height

    if (!allowOversized) assertSafeImageDimensions(naturalWidth, naturalHeight)

    const scale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1
    const target = clampCanvasDimensions(naturalWidth * scale, naturalHeight * scale)

    const { blob: thumbnailBlob, usedHtmlCanvas, alpha } = await renderThumbnailBlob(
      decoded,
      target.width,
      target.height,
      sourceMime,
    )
    const thumbnailUrl = registry.create(thumbnailBlob)

    return {
      thumbnailUrl,
      naturalWidth,
      naturalHeight,
      usedMainThreadFallback: decoded.usedHtmlFallback || usedHtmlCanvas || !canUseImageWorker(),
      ...alpha,
    }
  } catch (err) {
    throw classifyImageDecodeError(err, { formatLabel })
  } finally {
    decoded.dispose()
  }
}

/**
 * Universal main-thread Safari-safe image encoder using Layer 2 → Layer 3 (`HTMLImageElement`
 * + `<canvas>`), kept within what this browser's canvas can hold, with white JPEG background
 * fill, rotation, and guaranteed resource cleanup.
 */
export async function encodeImageOnMainThread(
  file: Blob,
  options: MainThreadEncodeOptions,
): Promise<MainThreadEncodeResult> {
  const decoded = await decodeImageSource(file, { formatLabel: options.formatLabel })

  try {
    const rotation: RotationDegrees = options.rotation ?? 0
    const swapsAxes = rotation === 90 || rotation === 270
    const base = fitOutputSize(
      swapsAxes ? decoded.height : decoded.width,
      swapsAxes ? decoded.width : decoded.height,
      options,
    )

    let mime: OutputImageMime = options.outputMime
    const result = await encodeWithinLimits(
      async (pixelScale, quality) => {
        const width = Math.max(1, Math.round(base.width * pixelScale))
        const height = Math.max(1, Math.round(base.height * pixelScale))
        const out = await renderToHtmlCanvasBlob(decoded.source, width, height, options.outputMime, quality, rotation)
        mime = out.mime
        return { blob: out.blob, width, height }
      },
      { ...options, lossless: options.outputMime === 'image/png' },
    )
    return { ...result, mime }
  } catch (err) {
    throw classifyImageDecodeError(err, { formatLabel: options.formatLabel })
  } finally {
    decoded.dispose()
  }
}

// ---------------------------------------------------------------------------
// Main-thread Safari-safe PDF builder fallback (lazy-imports `pdf-lib`)
// ---------------------------------------------------------------------------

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

/** Longest page side the PDF format allows, in points. */
const MAX_PDF_PAGE_POINTS = 14_400

export function computePdfPageLayout(
  imgWidth: number,
  imgHeight: number,
  pageSize: PageSizeOption,
  orientation: OrientationOption,
  margin: MarginOption,
) {
  const marginPt = MARGIN_POINTS[margin]
  if (pageSize === 'fit') {
    // Very long screenshots would exceed what PDF readers can open
    const fit = Math.min(1, (MAX_PDF_PAGE_POINTS - marginPt * 2) / Math.max(imgWidth, imgHeight))
    return {
      pageWidth: imgWidth * fit + marginPt * 2,
      pageHeight: imgHeight * fit + marginPt * 2,
      x: marginPt,
      y: marginPt,
      drawWidth: imgWidth * fit,
      drawHeight: imgHeight * fit,
    }
  }

  const dim = PAGE_DIMENSIONS[pageSize]
  const isLandscape =
    orientation === 'landscape'
      ? true
      : orientation === 'portrait'
        ? false
        : imgWidth > imgHeight

  const pageWidth = isLandscape ? dim.long : dim.short
  const pageHeight = isLandscape ? dim.short : dim.long
  const availW = Math.max(1, pageWidth - marginPt * 2)
  const availH = Math.max(1, pageHeight - marginPt * 2)
  const scale = Math.min(availW / imgWidth, availH / imgHeight)
  const drawWidth = imgWidth * scale
  const drawHeight = imgHeight * scale

  return {
    pageWidth,
    pageHeight,
    x: (pageWidth - drawWidth) / 2,
    y: (pageHeight - drawHeight) / 2,
    drawWidth,
    drawHeight,
  }
}

export interface MainThreadPdfCallbacks {
  isCancelled: () => boolean
  onProgress: (info: { current: number; total: number; fileName: string; stage: WorkerStage }) => void
  onSkippedFile: (info: { id: string; fileName: string; reason: string }) => void
}

/**
 * Safari/WebKit main-thread PDF assembly fallback when `OffscreenCanvas` or `createImageBitmap`
 * cannot run inside a Web Worker. Lazily imports `pdf-lib` and processes 1 image at a time.
 */
export async function buildPdfOnMainThread(
  items: readonly WorkerImageInput[],
  settings: PdfConversionSettings,
  callbacks: MainThreadPdfCallbacks,
): Promise<{ pdfBlob: Blob; pageCount: number; skippedCount: number } | null> {
  const total = items.length
  if (total === 0) {
    throw new Error(
      tr('Tidak ada gambar valid untuk dikonversi.', 'There are no valid images to convert.'),
    )
  }

  callbacks.onProgress({ current: 0, total, fileName: '', stage: 'loading-engine' })
  const { PDFDocument } = await import('pdf-lib')

  if (callbacks.isCancelled()) return null

  const pdfDoc = await PDFDocument.create()
  pdfDoc.setCreator(`JunTools (${SITE_HOST})`)
  pdfDoc.setProducer('JunTools Client-Side PDF Engine')
  pdfDoc.setCreationDate(new Date())

  let pageCount = 0
  let skippedCount = 0
  const compCfg =
    settings.compression === 'original' ? null : COMPRESSION_CONFIG[settings.compression]

  for (let i = 0; i < total; i += 1) {
    if (callbacks.isCancelled()) return null

    const item = items[i]
    callbacks.onProgress({
      current: i + 1,
      total,
      fileName: item.fileName,
      stage: 'processing-image',
    })

    // Yield one macrotask so mobile Safari UI stays responsive during sequential encoding
    await new Promise((resolve) => window.setTimeout(resolve, 0))
    if (callbacks.isCancelled()) return null

    try {
      const outputMime: OutputImageMime =
        compCfg !== null || item.mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png'
      const encoded = await encodeImageOnMainThread(item.file, {
        outputMime,
        quality: compCfg ? compCfg.quality : 0.94,
        maxDimension: compCfg ? compCfg.maxDimension : null,
        rotation: item.rotation,
      })

      const bytes = new Uint8Array(await encoded.blob.arrayBuffer())
      const embedded =
        encoded.mime === 'image/png' ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes)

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
      skippedCount += 1
      const classified = classifyImageDecodeError(err)
      callbacks.onSkippedFile({
        id: item.id,
        fileName: item.fileName,
        reason: classified.message,
      })
    }
  }

  if (callbacks.isCancelled()) return null
  if (pageCount === 0) {
    throw new Error(
      tr(
        'Semua gambar gagal diproses. Periksa pesan detail pada daftar file dilewati.',
        'None of the images could be processed. See the details in the list of skipped files.',
      ),
    )
  }

  callbacks.onProgress({ current: total, total, fileName: '', stage: 'saving-pdf' })
  const pdfBytes = await pdfDoc.save({ useObjectStreams: true })
  const buffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength,
  ) as ArrayBuffer

  return {
    pdfBlob: new Blob([buffer], { type: 'application/pdf' }),
    pageCount,
    skippedCount,
  }
}

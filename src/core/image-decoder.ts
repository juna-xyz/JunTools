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
  ImageDecodeError,
  safeCreateImageBitmap,
} from './bitmap-utils'
import { decodeHeicToFile } from './heic'
import { assertSafeImageDimensions, clampCanvasDimensions } from './limits'
import type { ObjectUrlRegistry } from './memory'
import { encodeToFitBytes } from './target-size'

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
  isCancelled?: () => boolean
}

export interface MainThreadEncodeResult {
  blob: Blob
  mime: OutputImageMime
  width: number
  height: number
  /** Present only when `targetBytes` was requested. */
  metTarget?: boolean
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
      'Lingkungan browser tidak mendukung dekode HTMLImageElement.',
    )
  }
  await assertDecodableImageHeader(blob)

  const objectUrl = URL.createObjectURL(blob)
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
        reject(new Error('HTMLImageElement gagal memuat atau mendekode data gambar.'))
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
      throw new Error('Gambar berhasil dimuat tetapi memiliki dimensi 0×0.')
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
    } catch {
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
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        cleanup()
        reject(
          new ImageDecodeError(
            'MEMORY_OR_RESOLUTION_LIMIT',
            'Tidak dapat menginisialisasi konteks 2D Canvas. Memori tab browser mungkin penuh.',
          ),
        )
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
                    reject(
                      new ImageDecodeError(
                        'MEMORY_OR_RESOLUTION_LIMIT',
                        'Gagal mengekspor gambar dari kanvas browser. Resolusi mungkin terlalu besar untuk memori perangkat.',
                      ),
                    )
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
          reject(
            new ImageDecodeError(
              'MEMORY_OR_RESOLUTION_LIMIT',
              'Gagal mengekspor gambar dari kanvas browser. Resolusi mungkin terlalu besar untuk memori perangkat.',
            ),
          )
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

async function renderThumbnailBlob(
  decoded: DecodedImageHandle,
  targetWidth: number,
  targetHeight: number,
  sourceMime: string,
): Promise<{ blob: Blob; usedHtmlCanvas: boolean }> {
  const preserveAlpha = supportsAlphaChannel(sourceMime)
  const preferredMime: OutputImageMime = preserveAlpha ? 'image/webp' : 'image/jpeg'
  const fallbackMime: OutputImageMime = preserveAlpha ? 'image/png' : 'image/jpeg'

  if (!decoded.usedHtmlFallback && typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(targetWidth, targetHeight)
    try {
      const ctx = canvas.getContext('2d')
      if (ctx) {
        if (!preserveAlpha) {
          ctx.fillStyle = '#FFFFFF'
          ctx.fillRect(0, 0, targetWidth, targetHeight)
        }
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight)

        try {
          const blob = await canvas.convertToBlob({ type: preferredMime, quality: 0.78 })
          return { blob, usedHtmlCanvas: false }
        } catch {
          const blob = await canvas.convertToBlob({ type: fallbackMime, quality: 0.8 })
          return { blob, usedHtmlCanvas: false }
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
  )
  return { blob, usedHtmlCanvas: true }
}

/**
 * Layer 1 (HEIC Safari-Safe Decoder):
 * 1) Attempts `heic-to/csp` (CSP-safe libheif without `unsafe-eval`).
 * 2) If `heic-to/csp` fails (e.g., 24MP/48MP iPhone HEIC exceeding canvas ceiling inside heic-to,
 *    10-bit Apple HDR HEIC, or WASM memory pressure), automatically falls back to native Safari
 *    `HTMLImageElement` + `<canvas>` downscaled safely to <= 4096px / <= 16 MP!
 * 3) If both fail, throws a truthful classified `ImageDecodeError`.
 */
export async function decodeHeicSafariSafe(
  file: File,
  targetMime: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality: number = 0.92,
): Promise<File> {
  let heicError: unknown = null

  try {
    return await decodeHeicToFile(file, targetMime, quality)
  } catch (err) {
    heicError = err
  }

  // Fallback for iOS Safari / macOS Safari where WebKit natively decodes HEIC via <img>
  try {
    const decoded = await decodeViaHtmlImage(file)
    try {
      assertSafeImageDimensions(decoded.width, decoded.height)
      const safeDim = clampCanvasDimensions(decoded.width, decoded.height, true)
      const { blob, mime } = await renderToHtmlCanvasBlob(
        decoded.source,
        safeDim.width,
        safeDim.height,
        targetMime,
        quality,
      )
      const ext = mime === 'image/png' ? 'png' : 'jpg'
      const stem = file.name.replace(/\.(heic|heif)$/i, '') || 'heic-image'
      return new File([blob], `${stem}.${ext}`, {
        type: mime,
        lastModified: file.lastModified || Date.now(),
      })
    } finally {
      decoded.dispose()
    }
  } catch {
    // Native <img> could not decode HEIC either; surface the classified primary error
    throw classifyImageDecodeError(heicError, { isHeic: true, formatLabel: 'HEIC' })
  }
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
): Promise<SafariThumbnailResult> {
  const decoded = await decodeImageSource(file, { formatLabel })

  try {
    const naturalWidth = decoded.width
    const naturalHeight = decoded.height

    assertSafeImageDimensions(naturalWidth, naturalHeight)

    const scale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale))
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale))

    const { blob: thumbnailBlob, usedHtmlCanvas } = await renderThumbnailBlob(
      decoded,
      targetWidth,
      targetHeight,
      sourceMime,
    )
    const thumbnailUrl = registry.create(thumbnailBlob)

    return {
      thumbnailUrl,
      naturalWidth,
      naturalHeight,
      usedMainThreadFallback: decoded.usedHtmlFallback || usedHtmlCanvas || !canUseImageWorker(),
    }
  } catch (err) {
    throw classifyImageDecodeError(err, { formatLabel })
  } finally {
    decoded.dispose()
  }
}

/**
 * Universal main-thread Safari-safe image encoder using Layer 2 → Layer 3 (`HTMLImageElement`
 * + `<canvas>`) with automatic iOS-safe downscaling (`<= 4096px` / `<= 16 MP`), white JPEG
 * background fill, rotation, and guaranteed resource cleanup.
 */
export async function encodeImageOnMainThread(
  file: Blob,
  options: MainThreadEncodeOptions,
): Promise<MainThreadEncodeResult> {
  const decoded = await decodeImageSource(file, { formatLabel: options.formatLabel })

  try {
    assertSafeImageDimensions(decoded.width, decoded.height)

    const rotation: RotationDegrees = options.rotation ?? 0
    const swapsAxes = rotation === 90 || rotation === 270
    const rotatedW = swapsAxes ? decoded.height : decoded.width
    const rotatedH = swapsAxes ? decoded.width : decoded.height

    let targetW = rotatedW
    let targetH = rotatedH

    if (options.maxDimension && options.maxDimension > 0) {
      const longest = Math.max(targetW, targetH)
      if (longest > options.maxDimension) {
        const scale = options.maxDimension / longest
        targetW = Math.max(1, Math.round(targetW * scale))
        targetH = Math.max(1, Math.round(targetH * scale))
      }
    }

    // Clamp to iOS-safe canvas backing-store limits (<= 4096px / <= 16 MP)
    const safeDim = clampCanvasDimensions(targetW, targetH, true)

    const targetBytes =
      typeof options.targetBytes === 'number' && options.targetBytes > 0 ? options.targetBytes : null
    if (targetBytes === null) {
      const { blob, mime } = await renderToHtmlCanvasBlob(
        decoded.source,
        safeDim.width,
        safeDim.height,
        options.outputMime,
        options.quality,
        rotation,
      )
      return { blob, mime, width: safeDim.width, height: safeDim.height }
    }

    let lastMime: OutputImageMime = options.outputMime
    const fitted = await encodeToFitBytes(
      async (pixelScale, quality) => {
        const w = Math.max(1, Math.round(safeDim.width * pixelScale))
        const h = Math.max(1, Math.round(safeDim.height * pixelScale))
        const out = await renderToHtmlCanvasBlob(decoded.source, w, h, options.outputMime, quality, rotation)
        lastMime = out.mime
        return { blob: out.blob, width: w, height: h }
      },
      {
        targetBytes,
        startQuality: options.quality,
        minQuality: options.minQuality,
        lossless: options.outputMime === 'image/png',
        isCancelled: options.isCancelled,
      },
    )
    return {
      blob: fitted.blob,
      mime: lastMime,
      width: fitted.width,
      height: fitted.height,
      metTarget: fitted.metTarget,
    }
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

function computePdfPageLayout(
  imgWidth: number,
  imgHeight: number,
  pageSize: PageSizeOption,
  orientation: OrientationOption,
  margin: MarginOption,
) {
  const marginPt = MARGIN_POINTS[margin]
  if (pageSize === 'fit') {
    return {
      pageWidth: imgWidth + marginPt * 2,
      pageHeight: imgHeight + marginPt * 2,
      x: marginPt,
      y: marginPt,
      drawWidth: imgWidth,
      drawHeight: imgHeight,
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
    throw new Error('Tidak ada gambar valid untuk dikonversi.')
  }

  callbacks.onProgress({ current: 0, total, fileName: '', stage: 'loading-engine' })
  const { PDFDocument } = await import('pdf-lib')

  if (callbacks.isCancelled()) return null

  const pdfDoc = await PDFDocument.create()
  pdfDoc.setCreator('JunTools (tools.junspace.dev)')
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
    throw new Error('Semua gambar gagal diproses. Periksa pesan detail pada daftar file dilewati.')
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

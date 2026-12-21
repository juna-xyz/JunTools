import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PDFDocument as PdfLibDocument } from 'pdf-lib'
import { validatePdfFile } from './file-validator'
import {
  IOS_SAFE_CANVAS_PIXELS,
  isIosOrWebKitMobile,
  MAX_IMAGE_PIXELS,
  MAX_PDF_RENDER_PIXELS,
} from './limits'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export type PdfJsDocument = pdfjsLib.PDFDocumentProxy
export type PdfJsPage = pdfjsLib.PDFPageProxy

export type PdfToolErrorCode = 'encrypted' | 'invalid' | 'aborted' | 'too-large' | 'not-pdf'

/** Error with a stable `code` so pages can show bilingual, plain-language messages. */
export class PdfToolError extends Error {
  readonly code: PdfToolErrorCode
  constructor(code: PdfToolErrorCode, message: string) {
    super(message)
    this.name = code === 'aborted' ? 'AbortError' : 'PdfToolError'
    this.code = code
  }
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new PdfToolError('aborted', 'Proses dibatalkan.')
}

export function isAbortError(err: unknown): boolean {
  return err instanceof Error && (err.name === 'AbortError' || (err as PdfToolError).code === 'aborted')
}

/** Size cap + `%PDF-` magic-byte check, then the bytes. */
export async function readPdfFile(file: File, maxBytes: number): Promise<Uint8Array> {
  if (file.size > maxBytes) throw new PdfToolError('too-large', 'PDF terlalu besar.')
  const validation = await validatePdfFile(file)
  if (!validation.valid) throw new PdfToolError('not-pdf', validation.reason)
  return new Uint8Array(await file.arrayBuffer())
}

/** Lets the browser paint (progress, Cancel) between heavy synchronous steps. */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

export interface OpenedPdfJs {
  doc: PdfJsDocument
  /** Frees the pdf.js worker transport (pdf.js v6 destroys documents via their loading task). */
  close: () => void
}

/** Opens a PDF with pdf.js. `bytes` is copied: pdf.js transfers (detaches) the buffer it receives. */
export async function openPdfJsDocument(bytes: Uint8Array): Promise<OpenedPdfJs> {
  const task = pdfjsLib.getDocument({
    data: bytes.slice(),
    maxImageSize: MAX_IMAGE_PIXELS,
    enableXfa: false,
  })
  try {
    const doc = await task.promise
    return { doc, close: () => void task.destroy().catch(() => undefined) }
  } catch (err) {
    void task.destroy().catch(() => undefined)
    const isPassword =
      err instanceof Error && (err.name === 'PasswordException' || /password|encrypt/i.test(err.message))
    throw isPassword
      ? new PdfToolError('encrypted', 'PDF dikunci kata sandi.')
      : new PdfToolError('invalid', 'PDF rusak atau tidak bisa dibaca.')
  }
}

/** Loads a PDF with pdf-lib (lazy), mapping encryption/parse failures to `PdfToolError`. */
export async function loadPdfLibDocument(bytes: Uint8Array): Promise<PdfLibDocument> {
  const { PDFDocument } = await import('pdf-lib')
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (err) {
    if (err instanceof Error && /encrypt/i.test(`${err.name} ${err.message}`)) {
      throw new PdfToolError('encrypted', 'PDF dikunci kata sandi.')
    }
    throw new PdfToolError('invalid', 'PDF rusak atau tidak bisa dibaca.')
  }
}

/** Page size in PDF points as displayed (crop box with /Rotate applied). */
export function getDisplayedPageSize(page: PdfJsPage): { width: number; height: number } {
  const viewport = page.getViewport({ scale: 1 })
  return { width: viewport.width, height: viewport.height }
}

/** Largest render scale that stays inside the canvas memory budget (stricter on iOS WebKit). */
export function safeRenderScale(widthPt: number, heightPt: number, desiredScale: number): number {
  const maxPixels = isIosOrWebKitMobile() ? IOS_SAFE_CANVAS_PIXELS : MAX_PDF_RENDER_PIXELS
  const area = widthPt * heightPt * desiredScale * desiredScale
  if (area <= maxPixels) return desiredScale
  return Math.max(0.1, Math.sqrt(maxPixels / (widthPt * heightPt)))
}

/** Renders one page on a white canvas; the caller frees it (`canvas.width = 0`). */
export async function renderPdfPage(
  page: PdfJsPage,
  scale: number,
  signal?: AbortSignal,
): Promise<HTMLCanvasElement> {
  throwIfAborted(signal)
  const base = getDisplayedPageSize(page)
  const viewport = page.getViewport({ scale: safeRenderScale(base.width, base.height, scale) })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) {
    canvas.width = 0
    canvas.height = 0
    throw new Error('Kanvas tidak tersedia (memori browser penuh).')
  }
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const task = page.render({ canvas, canvasContext: ctx, viewport })
  const onAbort = () => task.cancel()
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    await task.promise
  } catch (err) {
    canvas.width = 0
    canvas.height = 0
    if (signal?.aborted) throw new PdfToolError('aborted', 'Proses dibatalkan.')
    throw err
  } finally {
    signal?.removeEventListener('abort', onAbort)
  }
  return canvas
}

/** pdf-lib output never uses a SharedArrayBuffer, so it's a valid BlobPart. */
export function pdfBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: 'image/jpeg' | 'image/png',
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Gagal menyimpan gambar dari kanvas.'))),
      type,
      type === 'image/jpeg' ? quality : undefined,
    )
  })
}

export interface RasterizePdfOptions {
  dpi: number
  quality: number
  /** Draw on top of each rendered page (display orientation, canvas pixels) before encoding. */
  decorate?: (ctx: CanvasRenderingContext2D, width: number, height: number, pageIndex: number) => void
  signal?: AbortSignal
  onPage?: (done: number, total: number) => void
}

/**
 * Re-builds a PDF where every page is one JPEG at `dpi` (same physical page size). Text becomes
 * pixels — used by "Target Ukuran Ketat" and the locked (flattened) watermark.
 */
export async function rasterizePdf(doc: PdfJsDocument, options: RasterizePdfOptions): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib')
  const out = await PDFDocument.create()
  out.setProducer('JunTools')
  out.setCreator('JunTools')
  const title = await doc
    .getMetadata()
    .then((meta) => (meta.info as { Title?: unknown } | undefined)?.Title)
    .catch(() => undefined)
  if (typeof title === 'string' && title.trim()) out.setTitle(title.trim().slice(0, 200))
  const total = doc.numPages
  for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
    throwIfAborted(options.signal)
    options.onPage?.(pageNumber - 1, total)
    const page = await doc.getPage(pageNumber)
    const size = getDisplayedPageSize(page)
    const canvas = await renderPdfPage(page, options.dpi / 72, options.signal)
    try {
      const ctx = canvas.getContext('2d')
      if (ctx && options.decorate) options.decorate(ctx, canvas.width, canvas.height, pageNumber - 1)
      const jpeg = await canvasToBlob(canvas, 'image/jpeg', options.quality)
      const image = await out.embedJpg(new Uint8Array(await jpeg.arrayBuffer()))
      out.addPage([size.width, size.height]).drawImage(image, {
        x: 0,
        y: 0,
        width: size.width,
        height: size.height,
      })
    } finally {
      canvas.width = 0
      canvas.height = 0
      page.cleanup()
    }
    await yieldToBrowser()
  }
  throwIfAborted(options.signal)
  options.onPage?.(total, total)
  return out.save({ useObjectStreams: true })
}

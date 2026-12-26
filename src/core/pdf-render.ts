import type { PDFDocument as PdfLibDocument } from 'pdf-lib'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import dingbatsFontUrl from 'pdfjs-dist/standard_fonts/FoxitDingbats.pfb?url&no-inline'
import symbolFontUrl from 'pdfjs-dist/standard_fonts/FoxitSymbol.pfb?url&no-inline'
import jbig2WasmUrl from 'pdfjs-dist/wasm/jbig2.wasm?url&no-inline'
import openjpegWasmUrl from 'pdfjs-dist/wasm/openjpeg.wasm?url&no-inline'
import { validatePdfFile } from './file-validator'
import {
  IOS_SAFE_CANVAS_PIXELS,
  isIosOrWebKitMobile,
  isPhoneScreen,
  MAX_DECODE_PIXELS,
  MAX_IMAGE_PIXELS,
  MAX_PDF_RENDER_PIXELS,
} from './limits'
import { tr } from './locale'

/**
 * The two functions the legacy build needs but does not bring along: Safari has them since 17.4, Firefox
 * since 122. Self-contained, because the worker gets it as source text.
 */
function addMissingBuiltins(): void {
  if (!('withResolvers' in Promise)) {
    Object.assign(Promise, {
      withResolvers() {
        let resolve, reject
        const promise = new Promise((onResolve, onReject) => {
          resolve = onResolve
          reject = onReject
        })
        return { promise, resolve, reject }
      },
    })
  }
  if (!('transferToFixedLength' in ArrayBuffer.prototype)) {
    Object.assign(ArrayBuffer.prototype, {
      transferToFixedLength(this: ArrayBuffer, byteLength: number) {
        const copy = new Uint8Array(byteLength)
        copy.set(new Uint8Array(this).subarray(0, byteLength))
        return copy.buffer
      },
    })
  }
}

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs')
let pdfJs: Promise<PdfJs> | null = null

/** Loads pdf.js with the first PDF, so opening a tool page does not download it. */
function loadPdfJs(): Promise<PdfJs> {
  // The legacy build polyfills APIs (Iterator, Promise.withResolvers, ...) that Safari only has since 18.4
  pdfJs ??= import('pdfjs-dist/legacy/build/pdf.mjs').then(
    (lib) => {
      if ('withResolvers' in Promise && 'transferToFixedLength' in ArrayBuffer.prototype) {
        lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      } else {
        addMissingBuiltins()
        const workerHref = JSON.stringify(new URL(pdfWorkerUrl, window.location.href).href)
        lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(
          new Blob([`(${addMissingBuiltins})();await import(${workerHref})`], { type: 'text/javascript' }),
        )
      }
      return lib
    },
    () => {
      // Offline or an interrupted download: let the next file try again
      pdfJs = null
      throw engineError()
    },
  )
  return pdfJs
}

/** Encodings for Chinese/Japanese/Korean text (second pattern: a hoisted node_modules). */
const cmapUrls = import.meta.glob<string>(
  ['../../node_modules/pdfjs-dist/cmaps/*.bcmap', '../../../node_modules/pdfjs-dist/cmaps/*.bcmap'],
  { query: '?url&no-inline', import: 'default', eager: true, exhaustive: true },
)

/** Files pdf.js requests by name: JBIG2/CCITT and JPEG 2000 decoders (scans), symbol fonts, CMaps. */
const pdfAssetUrls = new Map<string, string>([
  ['jbig2.wasm', jbig2WasmUrl],
  ['openjpeg.wasm', openjpegWasmUrl],
  ['FoxitDingbats.pfb', dingbatsFontUrl],
  ['FoxitSymbol.pfb', symbolFontUrl],
  ...Object.entries(cmapUrls).map(([path, url]): [string, string] => [path.slice(path.lastIndexOf('/') + 1), url]),
])

export type PdfJsDocument = PDFDocumentProxy
export type PdfJsPage = PDFPageProxy

export type PdfToolErrorCode =
  | 'encrypted'
  /** Opens without a password but its owner forbids changes, so pdf-lib cannot edit it. */
  | 'locked'
  | 'invalid'
  /** Displays, but part of it cannot be parsed for editing: saving it again would lose content. */
  | 'unsafe'
  | 'aborted'
  | 'too-large'
  | 'not-pdf'
  /** pdf.js cannot show an image or font of the page. */
  | 'incomplete'
  /** Part of the PDF reader (worker, decoder, font) could not be downloaded. */
  | 'engine'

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
  if (signal?.aborted) throw new PdfToolError('aborted', tr('Proses dibatalkan.', 'Cancelled.'))
}

export function isAbortError(err: unknown): boolean {
  return err instanceof Error && (err.name === 'AbortError' || (err as PdfToolError).code === 'aborted')
}

/** Size cap + `%PDF-` magic-byte check, then the bytes. */
export async function readPdfFile(file: File, maxBytes: number): Promise<Uint8Array> {
  if (file.size > maxBytes) throw new PdfToolError('too-large', tr('PDF terlalu besar.', 'The PDF is too large.'))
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
  /** Opens without a password, but its owner forbids changes: pdf-lib cannot edit it. */
  isLocked: boolean
  /** Holds a digital signature or e-Meterai, which any re-save invalidates. */
  isSigned: boolean
  /** Frees the pdf.js worker transport (pdf.js v6 destroys documents via their loading task). */
  close: () => void
}

/** What pdf.js could not load or left out of a document. It only logs this, so exports must check. */
interface DocumentGaps {
  assetFailed: boolean
  oversizedImage: boolean
}
const documentGaps = new WeakMap<PdfJsDocument, DocumentGaps>()

/**
 * Reads two facts straight from the file: whether an image exceeds `maxImagePixels` (pdf.js leaves those
 * out silently) and whether it is digitally signed. Neither dictionary is ever compressed or encrypted.
 */
function scanPdfBytes(bytes: Uint8Array, maxImagePixels: number): { oversizedImage: boolean; isSigned: boolean } {
  const decoder = new TextDecoder('latin1')
  const windowBytes = 4_194_304
  const overlapBytes = 4096
  let oversizedImage = false
  let isSigned = false
  for (let start = 0; start < bytes.length; start += windowBytes) {
    const text = decoder.decode(bytes.subarray(start, start + windowBytes + overlapBytes))
    isSigned ||= /\/ByteRange\s*\[/.test(text)
    if (oversizedImage) continue
    for (const match of text.matchAll(/\/Width\s+(\d+)/g)) {
      const dictEnd = text.indexOf('stream', match.index)
      const dict = text.slice(text.lastIndexOf('obj', match.index) + 1, dictEnd < 0 ? undefined : dictEnd)
      if (Number(match[1]) * Number(/\/Height\s+(\d+)/.exec(dict)?.[1] ?? 0) > maxImagePixels) oversizedImage = true
    }
  }
  return { oversizedImage, isSigned }
}

/** Opens a PDF with pdf.js. `bytes` is copied: pdf.js transfers (detaches) the buffer it receives. */
export async function openPdfJsDocument(bytes: Uint8Array): Promise<OpenedPdfJs> {
  const { getDocument } = await loadPdfJs()
  const maxImageSize = isPhoneScreen() ? MAX_IMAGE_PIXELS : MAX_DECODE_PIXELS
  const { oversizedImage, isSigned } = scanPdfBytes(bytes, maxImageSize)
  const gaps: DocumentGaps = { assetFailed: false, oversizedImage }
  class PdfAssetFactory {
    async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
      try {
        const url = pdfAssetUrls.get(filename)
        if (!url) throw new Error(`Unknown pdf.js asset: ${filename}`)
        const response = await fetch(url)
        if (!response.ok) throw new Error(`${filename}: HTTP ${response.status}`)
        return new Uint8Array(await response.arrayBuffer())
      } catch (err) {
        gaps.assetFailed = true
        throw err
      }
    }
  }
  const task = getDocument({
    data: bytes.slice(),
    maxImageSize,
    enableXfa: false,
    BinaryDataFactory: PdfAssetFactory,
  })
  try {
    const doc = await task.promise
    documentGaps.set(doc, gaps)
    const info = await doc.getMetadata().then((meta) => meta.info as { EncryptFilterName?: unknown }, () => null)
    return {
      doc,
      isLocked: Boolean(info?.EncryptFilterName),
      isSigned,
      close: () => void task.destroy().catch(() => undefined),
    }
  } catch (err) {
    void task.destroy().catch(() => undefined)
    const reason = err instanceof Error ? `${err.name} ${err.message}` : ''
    if (/password|encrypt/i.test(reason)) {
      throw new PdfToolError('encrypted', tr('PDF dikunci kata sandi.', 'The PDF is password-protected.'))
    }
    // pdf.js retries a worker that will not load on the main thread and calls that a fake worker
    if (/fake worker/i.test(reason)) throw engineError()
    throw new PdfToolError('invalid', tr('PDF rusak atau tidak bisa dibaca.', 'The PDF is damaged or unreadable.'))
  }
}

function engineError(): PdfToolError {
  return new PdfToolError(
    'engine',
    tr('Komponen pembaca PDF gagal dimuat.', 'Part of the PDF reader failed to load.'),
  )
}

/** Why the page that was just rendered lacks content, or `null` when pdf.js could draw everything. */
export function findRenderGap(doc: PdfJsDocument, page: PdfJsPage): PdfToolError | null {
  const gaps = documentGaps.get(doc)
  if (gaps?.assetFailed) return engineError()
  let incomplete = gaps?.oversizedImage ?? false
  // Images pdf.js cannot decode resolve to null; fonts it cannot load resolve to their error text
  for (const [, data] of page.objs) if (data === null) incomplete = true
  for (const [, data] of page.commonObjs) if (data === null || typeof data === 'string') incomplete = true
  return incomplete
    ? new PdfToolError(
        'incomplete',
        tr('Ada gambar atau font yang tidak bisa ditampilkan.', 'An image or font cannot be displayed.'),
      )
    : null
}

/**
 * Loads a PDF with pdf-lib (lazy) for editing, mapping failures to `PdfToolError`. Pages open the file
 * with pdf.js first, so encryption found here means the owner's restrictions, not a missing password.
 */
export async function loadPdfLibDocument(bytes: Uint8Array): Promise<PdfLibDocument> {
  const { PDFDocument, PDFInvalidObject } = await import('pdf-lib')
  let doc: PdfLibDocument
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (err) {
    if (err instanceof Error && /encrypt/i.test(`${err.name} ${err.message}`)) {
      throw new PdfToolError('locked', tr('PDF dikunci pemiliknya dari perubahan.', 'The PDF’s owner has locked it against changes.'))
    }
    throw new PdfToolError('invalid', tr('PDF rusak atau tidak bisa dibaca.', 'The PDF is damaged or unreadable.'))
  }
  // An object pdf-lib cannot parse is saved verbatim, but any object inside that text would be lost
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFInvalidObject)) continue
    const raw = new Uint8Array(object.sizeInBytes())
    object.copyBytesInto(raw, 0)
    if (/\d\s+\d+\s+obj\b|\/ObjStm\b/.test(new TextDecoder('latin1').decode(raw))) {
      throw new PdfToolError('unsafe', tr('Struktur PDF rusak sebagian.', 'Part of the PDF’s structure is damaged.'))
    }
  }
  return doc
}

/** Page size in PDF points as displayed (crop box with /Rotate applied). */
export function getDisplayedPageSize(page: PdfJsPage): { width: number; height: number } {
  const viewport = page.getViewport({ scale: 1 })
  return { width: viewport.width, height: viewport.height }
}

/** Longest canvas side every supported browser can draw (Firefox before version 122 stops here). */
const MAX_CANVAS_EDGE = 32_767

/** Largest render scale that stays inside the canvas memory budget (stricter on iOS WebKit). */
export function safeRenderScale(widthPt: number, heightPt: number, desiredScale: number): number {
  const maxPixels = isIosOrWebKitMobile() ? IOS_SAFE_CANVAS_PIXELS : MAX_PDF_RENDER_PIXELS
  return Math.min(
    desiredScale,
    Math.sqrt(maxPixels / (widthPt * heightPt)),
    MAX_CANVAS_EDGE / Math.max(widthPt, heightPt),
  )
}

const A4_WIDTH_PT = 595
const A4_AREA_PT = 595 * 842

/**
 * Render scale for a DPI chosen with A4 in mind. Smaller pages (ID cards, receipts) get as many pixels
 * as an A4 page would, because they are viewed enlarged.
 */
export function scaleForDpi(widthPt: number, heightPt: number, dpi: number): number {
  return (dpi / 72) * Math.max(1, Math.sqrt(A4_AREA_PT / (widthPt * heightPt)))
}

/** How many times wider than A4 a page is; photo apps often write one point per pixel. */
export function oversizeFactor(widthPt: number, heightPt: number): number {
  return Math.max(1, Math.min(widthPt, heightPt) / A4_WIDTH_PT)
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
    throw new Error(tr('Kanvas tidak tersedia (memori browser penuh).', 'No canvas available (browser memory is full).'))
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
    throwIfAborted(signal)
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
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error(tr('Gagal menyimpan gambar dari kanvas.', 'Could not save the image from the canvas.'))),
      type,
      type === 'image/jpeg' ? quality : undefined,
    )
  })
}

export interface RasterizePdfOptions {
  /** Render scale for a page of this size in points (clamped to what a canvas can hold). */
  scaleFor: (widthPt: number, heightPt: number) => number
  quality: number
  /** Draw on top of each rendered page (display orientation, canvas pixels) before encoding. */
  decorate?: (ctx: CanvasRenderingContext2D, width: number, height: number, pageIndex: number) => void
  signal?: AbortSignal
  onPage?: (done: number, total: number) => void
}

/**
 * Re-builds a PDF where every page is one JPEG (same physical page size). Text becomes pixels — used by
 * "Target Ukuran Ketat" and the locked (flattened) watermark. Rejects rather than leave content out.
 */
export async function rasterizePdf(doc: PdfJsDocument, options: RasterizePdfOptions): Promise<Uint8Array> {
  const { PDFDocument, PDFName, PDFNumber } = await import('pdf-lib')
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
    const canvas = await renderPdfPage(page, options.scaleFor(size.width, size.height), options.signal)
    try {
      const gap = findRenderGap(doc, page)
      if (gap) throw gap
      const ctx = canvas.getContext('2d')
      if (ctx && options.decorate) options.decorate(ctx, canvas.width, canvas.height, pageNumber - 1)
      const jpeg = await canvasToBlob(canvas, 'image/jpeg', options.quality)
      const image = await out.embedJpg(new Uint8Array(await jpeg.arrayBuffer()))
      // Page sizes stop at 14400 units; larger pages only exist with a UserUnit, so keep it
      const unit = page.userUnit || 1
      const width = size.width / unit
      const height = size.height / unit
      const outPage = out.addPage([width, height])
      if (unit !== 1) outPage.node.set(PDFName.of('UserUnit'), PDFNumber.of(unit))
      outPage.drawImage(image, { x: 0, y: 0, width, height })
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

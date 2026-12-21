import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib'
import { MAX_IMAGE_EDGE, MAX_IMAGE_PIXELS } from './limits'
import {
  canvasToBlob,
  getDisplayedPageSize,
  isAbortError,
  loadPdfLibDocument,
  openPdfJsDocument,
  PdfToolError,
  rasterizePdf,
  renderPdfPage,
  throwIfAborted,
  yieldToBrowser,
  type PdfJsDocument,
} from './pdf-render'

export type PhotoQuality = 'high' | 'balanced' | 'small'

/** Embedded-photo re-encode presets for the text-preserving mode (longest edge in px, JPEG quality). */
export const PHOTO_QUALITY_PRESETS: Record<PhotoQuality, { maxEdge: number; quality: number }> = {
  high: { maxEdge: 2400, quality: 0.82 },
  balanced: { maxEdge: 2000, quality: 0.72 },
  small: { maxEdge: 1400, quality: 0.6 },
}

/** Best → smallest. Each step lowers resolution and/or JPEG quality; size shrinks monotonically. */
export const RASTER_LADDER: ReadonlyArray<{ dpi: number; quality: number }> = [
  { dpi: 200, quality: 0.8 },
  { dpi: 170, quality: 0.75 },
  { dpi: 150, quality: 0.72 },
  { dpi: 135, quality: 0.66 },
  { dpi: 120, quality: 0.62 },
  { dpi: 110, quality: 0.56 },
  { dpi: 100, quality: 0.5 },
  { dpi: 90, quality: 0.46 },
  { dpi: 80, quality: 0.42 },
  { dpi: 72, quality: 0.38 },
  { dpi: 60, quality: 0.34 },
  { dpi: 50, quality: 0.3 },
]

export const MAX_COMPRESS_INPUT_BYTES = 150 * 1024 * 1024

export type CompressPhase = 'reading' | 'photos' | 'saving' | 'measuring' | 'rendering'

export interface CompressProgress {
  phase: CompressPhase
  done: number
  total: number
}

export interface CompressPdfOptions {
  mode: 'sharp' | 'target'
  photoQuality: PhotoQuality
  /** Required for `target` mode. */
  targetBytes?: number
  signal?: AbortSignal
  onProgress?: (progress: CompressProgress) => void
}

export interface CompressPdfResult {
  bytes: Uint8Array
  inputBytes: number
  outputBytes: number
  pageCount: number
  /** `original` = nothing smaller was possible/needed, the input is returned untouched. */
  method: 'optimized' | 'raster' | 'original'
  /** `null` in sharp mode. */
  metTarget: boolean | null
  recompressedPhotos: number
  rasterDpi?: number
}

const MIN_PHOTO_STREAM_BYTES = 48 * 1024

// ── Text-preserving optimization ─────────────────────────────────────────────

function nameOf(value: PDFObject | undefined): string | null {
  return value instanceof PDFName ? value.decodeText() : null
}

function isDctFilter(filter: PDFObject | undefined): boolean {
  if (nameOf(filter) === 'DCTDecode') return true
  return filter instanceof PDFArray && filter.size() === 1 && nameOf(filter.lookup(0)) === 'DCTDecode'
}

/** Colour channels of a JPEG image stream, or 0 when it isn't safe to re-encode (CMYK, Lab, …). */
function jpegChannels(dict: PDFDict): number {
  const cs = dict.lookup(PDFName.of('ColorSpace'))
  const name = nameOf(cs)
  if (name === 'DeviceRGB') return 3
  if (name === 'DeviceGray') return 1
  if (cs instanceof PDFArray && nameOf(cs.lookup(0)) === 'ICCBased') {
    const profile = cs.lookup(1)
    const n = profile instanceof PDFStream ? profile.dict.lookup(PDFName.of('N')) : undefined
    return n instanceof PDFNumber && (n.asNumber() === 1 || n.asNumber() === 3) ? n.asNumber() : 0
  }
  return 0
}

/**
 * Removes APP1 (EXIF/XMP) segments so the browser can't auto-rotate the pixels: PDF viewers
 * ignore EXIF orientation, so a rotated decode would rotate the photo on the page.
 */
export function stripJpegApp1(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes
  const parts: Uint8Array[] = [bytes.subarray(0, 2)]
  let pos = 2
  while (pos + 4 <= bytes.length && bytes[pos] === 0xff) {
    const marker = bytes[pos + 1]
    if (marker === 0xda || marker === 0xd9) break // start of scan / end: copy the rest verbatim
    const segmentLength = (bytes[pos + 2] << 8) | bytes[pos + 3]
    if (segmentLength < 2) return bytes
    const end = pos + 2 + segmentLength
    if (end > bytes.length) return bytes
    if (marker !== 0xe1) parts.push(bytes.subarray(pos, end))
    pos = end
  }
  if (parts.length === 1 && pos === 2) return bytes
  parts.push(bytes.subarray(pos))
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

async function reencodePhoto(
  context: PDFContext,
  stream: PDFRawStream,
  channels: number,
  preset: { maxEdge: number; quality: number },
): Promise<PDFRawStream | null> {
  const declaredW = stream.dict.lookup(PDFName.of('Width'))
  const declaredH = stream.dict.lookup(PDFName.of('Height'))
  if (!(declaredW instanceof PDFNumber) || !(declaredH instanceof PDFNumber)) return null

  let bitmap: ImageBitmap
  try {
    // Raw pixel values: the PDF's own colour space (incl. ICC) keeps deciding the final colours
    bitmap = await createImageBitmap(
      new Blob([stripJpegApp1(stream.contents).slice()], { type: 'image/jpeg' }),
      { colorSpaceConversion: 'none' },
    )
  } catch {
    return null // the browser can't decode this JPEG variant: keep the original bytes
  }
  try {
    // A decode that doesn't match the declared grid would misplace pixels on the page
    if (bitmap.width !== declaredW.asNumber() || bitmap.height !== declaredH.asNumber()) return null

    const scale = Math.min(1, preset.maxEdge / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    try {
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) return null
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, width, height)
      const blob = await canvasToBlob(canvas, 'image/jpeg', preset.quality)
      if (blob.size >= stream.contents.length * 0.9) return null

      const dict = stream.dict.clone(context)
      dict.set(PDFName.of('Width'), PDFNumber.of(width))
      dict.set(PDFName.of('Height'), PDFNumber.of(height))
      dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8))
      dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'))
      dict.delete(PDFName.of('DecodeParms'))
      dict.delete(PDFName.of('Length'))
      // Canvas always writes 3-channel JPEG
      if (channels === 1) dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'))
      return PDFRawStream.of(dict, new Uint8Array(await blob.arrayBuffer()))
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  } finally {
    bitmap.close()
  }
}

/** Drops editor-private blobs nobody needs to view the PDF (XMP, Illustrator PieceInfo, thumbnails). */
function stripViewerIrrelevantData(doc: PDFDocument): void {
  doc.catalog.delete(PDFName.of('Metadata'))
  doc.catalog.delete(PDFName.of('PieceInfo'))
  for (const page of doc.getPages()) {
    page.node.delete(PDFName.of('PieceInfo'))
    page.node.delete(PDFName.of('Thumb'))
  }
}

/** Deletes every indirect object not reachable from the trailer (old revisions, orphaned fonts/images). */
export function pruneUnreachableObjects(context: PDFContext): number {
  const reachable = new Set<PDFRef>()
  const stack: PDFObject[] = []
  const { Root, Info, Encrypt } = context.trailerInfo
  for (const root of [Root, Info, Encrypt]) if (root) stack.push(root)
  while (stack.length > 0) {
    const obj = stack.pop() as PDFObject
    if (obj instanceof PDFRef) {
      if (reachable.has(obj)) continue
      reachable.add(obj)
      const target = context.lookup(obj)
      if (target) stack.push(target)
    } else if (obj instanceof PDFDict) {
      for (const [, value] of obj.entries()) stack.push(value)
    } else if (obj instanceof PDFArray) {
      for (let i = 0; i < obj.size(); i += 1) stack.push(obj.get(i))
    } else if (obj instanceof PDFStream) {
      stack.push(obj.dict)
    }
  }
  let removed = 0
  for (const [ref] of context.enumerateIndirectObjects()) {
    if (!reachable.has(ref)) {
      context.delete(ref)
      removed += 1
    }
  }
  return removed
}

async function optimizePreservingText(
  input: Uint8Array,
  photoQuality: PhotoQuality,
  signal: AbortSignal | undefined,
  onProgress: ((p: CompressProgress) => void) | undefined,
): Promise<{ bytes: Uint8Array; pageCount: number; recompressedPhotos: number }> {
  onProgress?.({ phase: 'reading', done: 0, total: 1 })
  const doc = await loadPdfLibDocument(input)
  throwIfAborted(signal)
  const { context } = doc

  // Soft masks must stay DeviceGray, so never touch an image that is used as another image's SMask
  const softMaskRefs = new Set<PDFRef>()
  const candidates: Array<[PDFRef, PDFRawStream, number]> = []
  for (const [, obj] of context.enumerateIndirectObjects()) {
    if (obj instanceof PDFStream) {
      const smask = obj.dict.get(PDFName.of('SMask'))
      if (smask instanceof PDFRef) softMaskRefs.add(smask)
    }
  }
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || softMaskRefs.has(ref)) continue
    const dict = obj.dict
    if (nameOf(dict.lookup(PDFName.of('Subtype'))) !== 'Image') continue
    if (!isDctFilter(dict.lookup(PDFName.of('Filter')))) continue
    if (dict.has(PDFName.of('Decode')) || dict.has(PDFName.of('Mask')) || dict.has(PDFName.of('ImageMask'))) continue
    // A PDF-level ColorTransform overrides the JPEG's own colour model; browsers would decode it differently
    const parms = dict.lookup(PDFName.of('DecodeParms'))
    if (parms instanceof PDFDict && parms.has(PDFName.of('ColorTransform'))) continue
    const bpc = dict.lookup(PDFName.of('BitsPerComponent'))
    if (bpc instanceof PDFNumber && bpc.asNumber() !== 8) continue
    if (obj.contents.length < MIN_PHOTO_STREAM_BYTES) continue
    // Decompression-bomb guard: never decode a declared size the tab can't hold
    const w = dict.lookup(PDFName.of('Width'))
    const h = dict.lookup(PDFName.of('Height'))
    if (!(w instanceof PDFNumber) || !(h instanceof PDFNumber)) continue
    if (w.asNumber() > MAX_IMAGE_EDGE || h.asNumber() > MAX_IMAGE_EDGE || w.asNumber() * h.asNumber() > MAX_IMAGE_PIXELS) continue
    const channels = jpegChannels(dict)
    if (channels > 0) candidates.push([ref, obj, channels])
  }

  let recompressedPhotos = 0
  const preset = PHOTO_QUALITY_PRESETS[photoQuality]
  for (let i = 0; i < candidates.length; i += 1) {
    throwIfAborted(signal)
    onProgress?.({ phase: 'photos', done: i, total: candidates.length })
    const [ref, stream, channels] = candidates[i]
    const replacement = await reencodePhoto(context, stream, channels, preset)
    if (replacement) {
      context.assign(ref, replacement)
      recompressedPhotos += 1
    }
    await yieldToBrowser()
  }

  stripViewerIrrelevantData(doc)
  pruneUnreachableObjects(context)
  throwIfAborted(signal)
  onProgress?.({ phase: 'saving', done: 0, total: 1 })
  const bytes = await doc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    updateFieldAppearances: false,
  })
  throwIfAborted(signal)
  return { bytes, pageCount: doc.getPageCount(), recompressedPhotos }
}

// ── Strict target size (rasterized) ──────────────────────────────────────────

function samplePageNumbers(pageCount: number, max = 3): number[] {
  if (pageCount <= max) return Array.from({ length: pageCount }, (_, i) => i + 1)
  const picks = new Set<number>([1, Math.ceil(pageCount / 2), pageCount])
  return [...picks].slice(0, max)
}

const PDF_BASE_OVERHEAD = 2048
const PDF_PAGE_OVERHEAD = 420

/** Estimates the rasterized PDF size at a ladder level by encoding a few sample pages. */
async function estimateRasterBytes(
  doc: PdfJsDocument,
  level: { dpi: number; quality: number },
  samples: number[],
  totalArea: number,
  signal?: AbortSignal,
): Promise<number> {
  let sampleBytes = 0
  let sampleArea = 0
  for (const pageNumber of samples) {
    throwIfAborted(signal)
    const page = await doc.getPage(pageNumber)
    const size = getDisplayedPageSize(page)
    const canvas = await renderPdfPage(page, level.dpi / 72, signal)
    try {
      sampleBytes += (await canvasToBlob(canvas, 'image/jpeg', level.quality)).size
      sampleArea += size.width * size.height
    } finally {
      canvas.width = 0
      canvas.height = 0
      page.cleanup()
    }
  }
  const pageCount = doc.numPages
  return (sampleBytes / Math.max(1, sampleArea)) * totalArea + PDF_BASE_OVERHEAD + PDF_PAGE_OVERHEAD * pageCount
}

async function rasterizeToTarget(
  input: Uint8Array,
  targetBytes: number,
  signal: AbortSignal | undefined,
  onProgress: ((p: CompressProgress) => void) | undefined,
): Promise<{ bytes: Uint8Array; pageCount: number; dpi: number; metTarget: boolean }> {
  const { doc, close } = await openPdfJsDocument(input)
  try {
    const pageCount = doc.numPages
    let totalArea = 0
    for (let n = 1; n <= pageCount; n += 1) {
      const page = await doc.getPage(n)
      const size = getDisplayedPageSize(page)
      totalArea += size.width * size.height
      page.cleanup()
    }
    const samples = samplePageNumbers(pageCount)

    // Binary search: the best (lowest index) level whose estimate fits with a safety margin
    const estimates = new Map<number, number>()
    const estimateAt = async (index: number): Promise<number> => {
      const cached = estimates.get(index)
      if (cached !== undefined) return cached
      onProgress?.({ phase: 'measuring', done: estimates.size, total: 4 })
      const value = await estimateRasterBytes(doc, RASTER_LADDER[index], samples, totalArea, signal)
      estimates.set(index, value)
      return value
    }
    const budget = targetBytes * 0.92
    let lo = 0
    let hi = RASTER_LADDER.length - 1
    let chosen = hi
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if ((await estimateAt(mid)) <= budget) {
        chosen = mid
        hi = mid - 1
      } else {
        lo = mid + 1
      }
    }

    // Render for real; step down when the estimate was optimistic (max 3 full passes)
    let smallest: { bytes: Uint8Array; dpi: number } | null = null
    for (let pass = 0; pass < 3 && chosen < RASTER_LADDER.length; pass += 1) {
      const level = RASTER_LADDER[chosen]
      const bytes = await rasterizePdf(doc, {
        dpi: level.dpi,
        quality: level.quality,
        signal,
        onPage: (done, total) => onProgress?.({ phase: 'rendering', done, total }),
      })
      if (!smallest || bytes.length < smallest.bytes.length) smallest = { bytes, dpi: level.dpi }
      if (bytes.length <= targetBytes) {
        return { bytes, pageCount, dpi: level.dpi, metTarget: true }
      }
      const overshoot = bytes.length / targetBytes
      chosen += overshoot > 1.35 ? 2 : 1
    }
    const best = smallest as { bytes: Uint8Array; dpi: number }
    return { bytes: best.bytes, pageCount, dpi: best.dpi, metTarget: best.bytes.length <= targetBytes }
  } finally {
    close()
  }
}

// ── Public entry ─────────────────────────────────────────────────────────────

export async function compressPdf(input: Uint8Array, options: CompressPdfOptions): Promise<CompressPdfResult> {
  const { signal, onProgress } = options
  const inputBytes = input.length
  const unchanged = (pageCount: number, metTarget: boolean | null): CompressPdfResult => ({
    bytes: input,
    inputBytes,
    outputBytes: inputBytes,
    pageCount,
    method: 'original',
    metTarget,
    recompressedPhotos: 0,
  })

  if (options.mode === 'sharp') {
    const optimized = await optimizePreservingText(input, options.photoQuality, signal, onProgress)
    if (optimized.bytes.length >= inputBytes) return unchanged(optimized.pageCount, null)
    return {
      bytes: optimized.bytes,
      inputBytes,
      outputBytes: optimized.bytes.length,
      pageCount: optimized.pageCount,
      method: 'optimized',
      metTarget: null,
      recompressedPhotos: optimized.recompressedPhotos,
    }
  }

  const targetBytes = Math.max(10_000, Math.floor(options.targetBytes ?? 0))
  if (inputBytes <= targetBytes) {
    const { doc, close } = await openPdfJsDocument(input)
    const pageCount = doc.numPages
    close()
    return unchanged(pageCount, true)
  }

  // Keep text selectable whenever the gentle path already fits the target
  let optimized: Awaited<ReturnType<typeof optimizePreservingText>> | null = null
  try {
    optimized = await optimizePreservingText(input, options.photoQuality, signal, onProgress)
  } catch (err) {
    if (isAbortError(err) || (err instanceof PdfToolError && err.code === 'encrypted')) throw err
    // pdf-lib couldn't rewrite this file; pdf.js may still render it below
  }
  if (optimized && optimized.bytes.length <= targetBytes) {
    return {
      bytes: optimized.bytes,
      inputBytes,
      outputBytes: optimized.bytes.length,
      pageCount: optimized.pageCount,
      method: 'optimized',
      metTarget: true,
      recompressedPhotos: optimized.recompressedPhotos,
    }
  }

  const raster = await rasterizeToTarget(input, targetBytes, signal, onProgress)
  return {
    bytes: raster.bytes,
    inputBytes,
    outputBytes: raster.bytes.length,
    pageCount: raster.pageCount,
    method: 'raster',
    metTarget: raster.metTarget,
    recompressedPhotos: 0,
    rasterDpi: raster.dpi,
  }
}

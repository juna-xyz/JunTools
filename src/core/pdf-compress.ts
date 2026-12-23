import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib'
import { IOS_SAFE_CANVAS_PIXELS, isIosOrWebKitMobile, MAX_IMAGE_EDGE, MAX_IMAGE_PIXELS } from './limits'
import {
  canvasToBlob,
  getDisplayedPageSize,
  isAbortError,
  loadPdfLibDocument,
  openPdfJsDocument,
  oversizeFactor,
  PdfToolError,
  rasterizePdf,
  renderPdfPage,
  safeRenderScale,
  scaleForDpi,
  throwIfAborted,
  yieldToBrowser,
  type PdfJsDocument,
} from './pdf-render'

export type PhotoQuality = 'high' | 'balanced' | 'small'

/** Embedded-photo re-encode presets for the text-preserving mode (longest edge in px on an A4 page, JPEG quality). */
export const PHOTO_QUALITY_PRESETS: Record<PhotoQuality, { maxEdge: number; quality: number }> = {
  high: { maxEdge: 2400, quality: 0.82 },
  balanced: { maxEdge: 2000, quality: 0.72 },
  small: { maxEdge: 1400, quality: 0.6 },
}

/** Best → smallest (DPI on an A4 page). Each step lowers resolution and/or JPEG quality; size shrinks monotonically. */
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
  /** `original` = nothing smaller was possible/needed, the input is returned untouched. */
  method: 'optimized' | 'raster' | 'original'
  /** `null` in sharp mode. */
  metTarget: boolean | null
  recompressedPhotos: number
  /** Pixel size of the first page image, for `raster` results. */
  pagePixels?: { width: number; height: number }
  /** Pages stayed as they are because pdf.js cannot show everything on them. */
  rasterBlocked?: boolean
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
    if (!(n instanceof PDFNumber)) return 0
    if (n.asNumber() === 3) return 3
    if (n.asNumber() === 1 && profile instanceof PDFRawStream && hasScreenLikeGamma(profile)) return 1
  }
  return 0
}

/** Gray photos are rewritten as RGB without their profile, so a press "dot gain" curve would shift their tones. */
function hasScreenLikeGamma(profile: PDFRawStream): boolean {
  let icc: Uint8Array
  try {
    icc = decodePDFRawStream(profile).decode()
  } catch {
    return false
  }
  const view = new DataView(icc.buffer, icc.byteOffset, icc.byteLength)
  const tagCount = icc.length > 132 ? Math.min(100, view.getUint32(128)) : 0
  for (let at = 132; at < 132 + tagCount * 12 && at + 12 <= icc.length; at += 12) {
    if (view.getUint32(at) !== 0x6b545243) continue // 'kTRC'
    const offset = view.getUint32(at + 4)
    // 'curv' with one entry is a plain gamma (u8Fixed8); anything else is a custom curve
    if (offset + 14 > icc.length || view.getUint32(offset) !== 0x63757276 || view.getUint32(offset + 8) !== 1) return false
    return Math.abs(view.getUint16(offset + 12) / 256 - 2.2) <= 0.2
  }
  return false
}

export interface BareJpeg {
  bytes: Uint8Array
  /** Colour components in the image data itself. */
  components: number
}

/**
 * Removes the EXIF/XMP (APP1) and ICC (APP2) segments so the browser decodes raw pixels: PDF viewers
 * ignore both, so an auto-rotated or colour-converted decode would change the photo on the page.
 * `null` when the JPEG structure can't be followed.
 */
export function stripJpegMetadata(bytes: Uint8Array): BareJpeg | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  const parts: Uint8Array[] = [bytes.subarray(0, 2)]
  let components = 0
  let pos = 2
  while (pos + 4 <= bytes.length && bytes[pos] === 0xff) {
    const marker = bytes[pos + 1]
    if (marker === 0xff) {
      pos += 1 // fill byte before a marker
      continue
    }
    if (marker === 0xda) {
      parts.push(bytes.subarray(pos)) // start of scan: copy the rest verbatim
      const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
      let offset = 0
      for (const part of parts) {
        out.set(part, offset)
        offset += part.length
      }
      return components > 0 ? { bytes: out, components } : null
    }
    const end = pos + 2 + ((bytes[pos + 2] << 8) | bytes[pos + 3])
    if (end < pos + 4 || end > bytes.length) return null
    // Start-of-frame markers, without the Huffman (C4), JPG (C8) and arithmetic (CC) ones in between
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) components = bytes[pos + 9]
    if (marker !== 0xe1 && marker !== 0xe2) parts.push(bytes.subarray(pos, end))
    pos = end
  }
  return null
}

/**
 * Size a photo is reduced to, or `null` when this device can't hold it. The limit follows the page, so a
 * poster scan keeps the detail of an A4 scan, and the short side counts too, so a long screenshot stays readable.
 */
function reducedPhotoSize(
  width: number,
  height: number,
  maxEdge: number,
  pageSidePt: number,
): { width: number; height: number } | null {
  const long = Math.max(width, height)
  const short = Math.min(width, height)
  // At under ~108 DPI the page size was derived from the photo's pixels, not from paper
  const pageFactor = long / pageSidePt >= 1.5 ? Math.max(1, pageSidePt / 842) : 1
  const limit = maxEdge * pageFactor
  const scale = Math.min(1, Math.max(limit / long, (limit * 0.7) / short))
  const size = { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
  const maxPixels = isIosOrWebKitMobile() ? IOS_SAFE_CANVAS_PIXELS : MAX_IMAGE_PIXELS
  return size.width * size.height <= maxPixels ? size : null
}

async function reencodePhoto(
  context: PDFContext,
  stream: PDFRawStream,
  channels: number,
  preset: { maxEdge: number; quality: number },
  pageSidePt: number,
): Promise<PDFRawStream | null> {
  const declaredW = stream.dict.lookup(PDFName.of('Width'))
  const declaredH = stream.dict.lookup(PDFName.of('Height'))
  if (!(declaredW instanceof PDFNumber) || !(declaredH instanceof PDFNumber)) return null
  const target = reducedPhotoSize(declaredW.asNumber(), declaredH.asNumber(), preset.maxEdge, pageSidePt)
  const jpeg = stripJpegMetadata(stream.contents)
  // Viewers disagree on data that contradicts the declared colour space, so leave such an image alone
  if (!target || !jpeg || jpeg.components !== channels) return null

  let bitmap: ImageBitmap
  try {
    // Raw pixel values: the PDF's own colour space (incl. ICC) keeps deciding the final colours
    bitmap = await createImageBitmap(new Blob([jpeg.bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }), {
      colorSpaceConversion: 'none',
    })
  } catch {
    return null // the browser can't decode this JPEG variant: keep the original bytes
  }
  try {
    // A decode that doesn't match the declared grid would misplace pixels on the page
    if (bitmap.width !== declaredW.asNumber() || bitmap.height !== declaredH.asNumber()) return null

    const { width, height } = target
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    try {
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) return null
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, width, height)
      // Out of canvas memory: keep the original photo instead of failing the whole file
      const blob = await canvasToBlob(canvas, 'image/jpeg', preset.quality).catch(() => null)
      if (!blob || blob.size >= stream.contents.length * 0.9) return null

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
  // An object pdf-lib could not parse hides its references, so nothing can be proven unused
  if (context.enumerateIndirectObjects().some(([, object]) => object instanceof PDFInvalidObject)) return 0
  const reachable = new Set<PDFRef>()
  const stack: PDFObject[] = []
  const { Root, Info, Encrypt, ID } = context.trailerInfo
  for (const root of [Root, Info, Encrypt, ID]) if (root) stack.push(root)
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

/** Longest side (pt) of the largest page that shows each image, form XObjects included. */
function pageSidesByImage(doc: PDFDocument): Map<PDFRef, number> {
  const sides = new Map<PDFRef, number>()
  for (const page of doc.getPages()) {
    const mediaBox = doc.context.lookup(page.node.getInheritableAttribute(PDFName.of('MediaBox')))
    const [x0, y0, x1, y1] = mediaBox instanceof PDFArray
      ? mediaBox.asArray().map((n) => (n instanceof PDFNumber ? n.asNumber() : 0))
      : [0, 0, 595, 842]
    const side = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 842
    const seen = new Set<PDFObject>()
    const visit = (resources: PDFObject | undefined): void => {
      if (!(resources instanceof PDFDict) || seen.has(resources)) return
      seen.add(resources)
      const xObjects = resources.lookup(PDFName.of('XObject'))
      if (!(xObjects instanceof PDFDict)) return
      for (const [, ref] of xObjects.entries()) {
        if (!(ref instanceof PDFRef)) continue
        sides.set(ref, Math.max(sides.get(ref) ?? 0, side))
        const target = doc.context.lookup(ref)
        if (target instanceof PDFStream) visit(target.dict.lookup(PDFName.of('Resources')))
      }
    }
    visit(doc.context.lookup(page.node.getInheritableAttribute(PDFName.of('Resources'))))
  }
  return sides
}

async function optimizePreservingText(
  input: Uint8Array,
  photoQuality: PhotoQuality,
  signal: AbortSignal | undefined,
  onProgress: ((p: CompressProgress) => void) | undefined,
): Promise<{ bytes: Uint8Array; recompressedPhotos: number }> {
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
    // A matte is blended into the pixels and only reversible while photo and mask have the same size
    const softMask = dict.lookup(PDFName.of('SMask'))
    if (softMask instanceof PDFStream && softMask.dict.has(PDFName.of('Matte'))) continue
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
  const pageSides = pageSidesByImage(doc)
  for (let i = 0; i < candidates.length; i += 1) {
    throwIfAborted(signal)
    onProgress?.({ phase: 'photos', done: i, total: candidates.length })
    const [ref, stream, channels] = candidates[i]
    const replacement = await reencodePhoto(context, stream, channels, preset, pageSides.get(ref) ?? 842)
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
  return { bytes, recompressedPhotos }
}

// ── Strict target size (rasterized) ──────────────────────────────────────────

function samplePageNumbers(pageCount: number, max = 3): number[] {
  if (pageCount <= max) return Array.from({ length: pageCount }, (_, i) => i + 1)
  const picks = new Set<number>([1, Math.ceil(pageCount / 2), pageCount])
  return [...picks].slice(0, max)
}

const PDF_BASE_OVERHEAD = 2048
const PDF_PAGE_OVERHEAD = 420

interface PageSize {
  width: number
  height: number
}

/**
 * Oversized pages are pulled towards A4's pixel count as the ladder goes down: phone-photo PDFs with one
 * point per pixel would otherwise stay at 8 megapixels per page even on the last step.
 */
function ladderScale(page: PageSize, index: number): number {
  const shrink = oversizeFactor(page.width, page.height) ** (index / (RASTER_LADDER.length - 1))
  return scaleForDpi(page.width, page.height, RASTER_LADDER[index].dpi) / shrink
}

function pagePixels(page: PageSize, index: number): PageSize {
  const scale = safeRenderScale(page.width, page.height, ladderScale(page, index))
  return { width: Math.max(1, Math.floor(page.width * scale)), height: Math.max(1, Math.floor(page.height * scale)) }
}

/** Estimates the rasterized PDF size at a ladder level by encoding a few sample pages. */
async function estimateRasterBytes(
  doc: PdfJsDocument,
  pages: PageSize[],
  index: number,
  samples: number[],
  signal?: AbortSignal,
): Promise<number> {
  const pixelsOf = (page: PageSize): number => {
    const { width, height } = pagePixels(page, index)
    return width * height
  }
  let sampleBytes = 0
  let samplePixels = 0
  for (const pageNumber of samples) {
    throwIfAborted(signal)
    const page = await doc.getPage(pageNumber)
    const canvas = await renderPdfPage(page, ladderScale(pages[pageNumber - 1], index), signal)
    try {
      sampleBytes += (await canvasToBlob(canvas, 'image/jpeg', RASTER_LADDER[index].quality)).size
      samplePixels += canvas.width * canvas.height
    } finally {
      canvas.width = 0
      canvas.height = 0
      page.cleanup()
    }
  }
  const totalPixels = pages.reduce((sum, page) => sum + pixelsOf(page), 0)
  return (sampleBytes / samplePixels) * totalPixels + PDF_BASE_OVERHEAD + PDF_PAGE_OVERHEAD * pages.length
}

interface RasterResult {
  bytes: Uint8Array
  pagePixels: PageSize
}

/** The sharpest page-image version that fits, or the smallest one when even the last step is too big. */
async function rasterizeToTarget(
  input: Uint8Array,
  targetBytes: number,
  signal: AbortSignal | undefined,
  onProgress: ((p: CompressProgress) => void) | undefined,
): Promise<RasterResult> {
  const { doc, close } = await openPdfJsDocument(input)
  try {
    const pages: PageSize[] = []
    for (let n = 1; n <= doc.numPages; n += 1) {
      throwIfAborted(signal)
      const page = await doc.getPage(n)
      pages.push(getDisplayedPageSize(page))
      page.cleanup()
    }
    const samples = samplePageNumbers(pages.length)
    const lastIndex = RASTER_LADDER.length - 1

    // Real passes correct the sample-based estimate, so each new step is aimed instead of guessed
    let correction = 1
    const estimates = new Map<number, number>()
    const estimateAt = async (index: number): Promise<number> => {
      const cached = estimates.get(index)
      if (cached !== undefined) return cached
      onProgress?.({ phase: 'measuring', done: estimates.size, total: 4 })
      const value = await estimateRasterBytes(doc, pages, index, samples, signal)
      estimates.set(index, value)
      return value
    }
    /** Binary search: the sharpest step from `from` on whose estimate stays under `limit`, else the last one. */
    const findStep = async (from: number, limit: number): Promise<number> => {
      let lo = from
      let hi = lastIndex
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if ((await estimateAt(mid)) * correction <= limit) hi = mid
        else lo = mid + 1
      }
      return lo
    }

    let fitting: RasterResult | null = null
    let firstOpenStep = 0 // sharper ones are known to be too big
    let index = await findStep(firstOpenStep, targetBytes * 0.92)
    for (;;) {
      const step = index
      const bytes = await rasterizePdf(doc, {
        scaleFor: (width, height) => ladderScale({ width, height }, step),
        quality: RASTER_LADDER[step].quality,
        signal,
        onPage: (done, total) => onProgress?.({ phase: 'rendering', done, total }),
      })
      const result: RasterResult = { bytes, pagePixels: pagePixels(pages[0], step) }
      if (bytes.length > targetBytes) {
        if (fitting) return fitting
        if (step === lastIndex) return result
        firstOpenStep = step + 1
        correction = bytes.length / (await estimateAt(step))
        index = await findStep(firstOpenStep, targetBytes * 0.95)
        continue
      }
      // Sample pages heavier than the rest leave room for one sharper pass
      if (fitting || step === firstOpenStep || bytes.length > targetBytes * 0.7) return result
      correction = bytes.length / (await estimateAt(step))
      index = await findStep(firstOpenStep, targetBytes * 0.92)
      if (index >= step) return result
      fitting = result
    }
  } finally {
    close()
  }
}

// ── Public entry ─────────────────────────────────────────────────────────────

export async function compressPdf(input: Uint8Array, options: CompressPdfOptions): Promise<CompressPdfResult> {
  const { signal, onProgress } = options
  const inputBytes = input.length
  const original: CompressPdfResult = {
    bytes: input,
    inputBytes,
    outputBytes: inputBytes,
    method: 'original',
    metTarget: null,
    recompressedPhotos: 0,
  }
  const optimize = async (): Promise<CompressPdfResult> => {
    const optimized = await optimizePreservingText(input, options.photoQuality, signal, onProgress)
    if (optimized.bytes.length >= inputBytes) return original
    return { ...original, ...optimized, outputBytes: optimized.bytes.length, method: 'optimized' }
  }

  if (options.mode === 'sharp') return optimize()

  const targetBytes = Math.floor(options.targetBytes ?? 0)
  if (inputBytes <= targetBytes) return { ...original, metTarget: true }

  // Keep text selectable whenever the gentle path already fits the target
  let textKept: CompressPdfResult = { ...original, metTarget: false }
  try {
    const optimized = await optimize()
    textKept = { ...optimized, metTarget: optimized.outputBytes <= targetBytes }
  } catch (err) {
    if (isAbortError(err)) throw err
    // pdf-lib can't rewrite this file (locked, damaged); pdf.js may still render it below
  }
  if (textKept.metTarget) return textKept

  try {
    const raster = await rasterizeToTarget(input, targetBytes, signal, onProgress)
    // Page images can outgrow a text PDF; losing the text for a bigger file helps nobody
    if (raster.bytes.length >= textKept.outputBytes) return textKept
    return {
      ...original,
      bytes: raster.bytes,
      outputBytes: raster.bytes.length,
      method: 'raster',
      metTarget: raster.bytes.length <= targetBytes,
      pagePixels: raster.pagePixels,
    }
  } catch (err) {
    if (err instanceof PdfToolError && err.code === 'incomplete') return { ...textKept, rasterBlocked: true }
    throw err
  }
}

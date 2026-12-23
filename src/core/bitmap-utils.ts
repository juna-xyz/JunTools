/**
 * Worker-safe (zero-DOM) image decoding helpers and truthful diagnostic error taxonomy
 * shared across the main thread and Web Workers.
 */

import { clampCanvasDimensions, MAX_DECODE_EDGE, MAX_DECODE_PIXELS } from './limits'
import { tr } from './locale'

export type ImageDecodeErrorCode =
  | 'UNSUPPORTED_FORMAT'
  | 'HEIC_DECODER_LOAD_FAILED'
  | 'MEMORY_OR_RESOLUTION_LIMIT'
  | 'CORRUPT_IMAGE'
  | 'FILE_UNREADABLE'
  | 'ENCODE_FAILED'

export class ImageDecodeError extends Error {
  readonly code: ImageDecodeErrorCode

  constructor(code: ImageDecodeErrorCode, message: string, cause?: unknown) {
    super(message, cause !== undefined ? { cause } : undefined)
    this.name = 'ImageDecodeError'
    this.code = code
  }
}

export function createHeicDecoderLoadError(cause?: unknown): ImageDecodeError {
  return new ImageDecodeError(
    'HEIC_DECODER_LOAD_FAILED',
    tr(
      'Decoder HEIC gagal dimuat atau dijalankan. Periksa koneksi internet, muat ulang halaman, lalu coba lagi.',
      'The HEIC decoder could not be loaded or started. Check your connection, reload the page, and try again.',
    ),
    cause,
  )
}

/**
 * Classifies raw browser/WebKit/WASM decode exceptions into truthful, user-friendly
 * diagnostics instead of lumping every failure into "corrupt file".
 */
export function classifyImageDecodeError(
  err: unknown,
  context: { isHeic?: boolean; formatLabel?: string } = {},
): ImageDecodeError {
  if (err instanceof ImageDecodeError) {
    return err
  }

  // DOMException is not an `Error` instance in every engine
  const named = typeof err === 'object' && err !== null ? (err as Partial<Error>) : null
  const rawName = typeof named?.name === 'string' ? named.name : ''
  const rawMessage =
    typeof named?.message === 'string' ? named.message : typeof err === 'string' ? err : ''
  const combined = `${rawName} ${rawMessage}`

  // 1. The file itself went away: moved, edited, or on a disconnected drive since it was picked
  if (rawName === 'NotReadableError' || rawName === 'NotFoundError') {
    return new ImageDecodeError(
      'FILE_UNREADABLE',
      tr(
        'File tidak bisa dibaca. Mungkin sudah dipindah, diubah, atau dihapus sejak dipilih. Pilih ulang filenya.',
        'The file could not be read. It may have been moved, changed, or deleted since you picked it. Pick it again.',
      ),
      err,
    )
  }

  // 2. Memory / canvas / resolution ceiling
  if (
    rawName === 'RangeError' ||
    rawName === 'QuotaExceededError' ||
    /out of memory|\boom\b|memory|allocation|aborted\(|terlalu besar|terlalu ekstrem|batas memori|canvas.*area|exceeds/i.test(
      combined,
    )
  ) {
    const detailed =
      rawMessage && /melebihi batas memori|terlalu besar|terlalu ekstrem|exceeds the browser/i.test(rawMessage)
        ? rawMessage
        : tr(
            'Ukuran atau resolusi gambar melebihi batas memori browser. Coba perkecil resolusi foto atau muat ulang tab.',
            'The image is too large for this browser’s memory. Try a lower-resolution photo or reload the tab.',
          )
    return new ImageDecodeError('MEMORY_OR_RESOLUTION_LIMIT', detailed, err)
  }

  // 3. HEIC / WASM decoder load failure (network, CSP, or WebAssembly instantiation). The decoder
  // reports bad files as text and rejects with nothing at all only when its worker cannot start.
  if (
    context.isHeic &&
    (err === undefined ||
      err === null ||
      /chunkload|failed to fetch|dynamically imported|import\(|webassembly|wasm|content security policy|csp|worker error|networkerror/i.test(
        combined,
      ))
  ) {
    return createHeicDecoderLoadError(err)
  }

  // 4. Unsupported codec / format by current browser
  if (
    rawName === 'NotSupportedError' ||
    /unsupported|not supported|format.*tidak didukung|codec/i.test(combined)
  ) {
    const label = context.formatLabel ? ` ${context.formatLabel}` : ''
    return new ImageDecodeError(
      'UNSUPPORTED_FORMAT',
      tr(
        `Format gambar${label} tidak bisa dibuka di versi browser ini.`,
        `This browser version cannot open${label} images.`,
      ),
      err,
    )
  }

  // 5. Genuine corrupt/truncated image data. Browsers answer the same way to formats they lack,
  // so formats that are not universally supported say so instead of blaming the file alone.
  if (context.isHeic) {
    return new ImageDecodeError(
      'CORRUPT_IMAGE',
      tr(
        'File HEIC/HEIF tidak bisa dibuka. File mungkin rusak, memakai varian HEIC yang tidak didukung, atau terlalu besar untuk memori perangkat ini.',
        'This HEIC/HEIF file could not be opened. It may be damaged, use an unsupported HEIC variant, or be too large for this device’s memory.',
      ),
      err,
    )
  }
  if (context.formatLabel === 'AVIF') {
    return new ImageDecodeError(
      'CORRUPT_IMAGE',
      tr(
        'File AVIF tidak bisa dibuka. File rusak, atau browser ini belum mendukung AVIF; coba perbarui browser.',
        'This AVIF file could not be opened. It is damaged, or this browser does not support AVIF yet; try updating it.',
      ),
      err,
    )
  }

  return new ImageDecodeError(
    'CORRUPT_IMAGE',
    tr(
      'File gambar rusak atau terpotong sehingga tidak dapat didekode.',
      'The image file is damaged or cut off, so it could not be decoded.',
    ),
    err,
  )
}

export interface ImageHeaderInfo {
  isJpeg: boolean
  width: number
  height: number
  /** Several frames or a picture sequence, of which a canvas export keeps one still. */
  animated: boolean
  /** EXIF orientation 1–8 (JPEG only, 1 for everything else). */
  orientation: number
  /** HEIC/AVIF whose colours are tagged Display P3 (every iPhone photo). */
  displayP3: boolean
}

const HEADER_WINDOW_BYTES = 256 * 1024

/** Random access to a file through one cached slice, so nothing behind megabytes of metadata is missed. */
class FileWindow {
  private readonly blob: Blob
  private bytes = new Uint8Array(0)
  private start = 0

  constructor(blob: Blob) {
    this.blob = blob
  }

  /** Makes `length` bytes at `offset` readable; false when the file ends before that. */
  async load(offset: number, length: number): Promise<boolean> {
    if (offset + length > this.blob.size) return false
    if (offset < this.start || offset + length > this.start + this.bytes.length) {
      const end = offset + Math.max(length, HEADER_WINDOW_BYTES)
      this.bytes = new Uint8Array(await this.blob.slice(offset, end).arrayBuffer())
      this.start = offset
    }
    return offset + length <= this.start + this.bytes.length
  }

  u8(offset: number): number {
    return this.bytes[offset - this.start] ?? 0
  }

  u16(offset: number, littleEndian = false): number {
    const a = this.u8(offset)
    const b = this.u8(offset + 1)
    return littleEndian ? a | (b << 8) : (a << 8) | b
  }

  u32(offset: number, littleEndian = false): number {
    const a = this.u16(offset, littleEndian)
    const b = this.u16(offset + 2, littleEndian)
    return littleEndian ? a + b * 0x10000 : a * 0x10000 + b
  }

  ascii(offset: number, length: number): string {
    let out = ''
    for (let i = 0; i < length; i += 1) out += String.fromCharCode(this.u8(offset + i))
    return out
  }

  /**
   * Next JPEG marker at or after `offset` (-1 at the end), resynchronising like libjpeg does: stray
   * bytes, FF fill and stuffed FF 00 are skipped, so none of them can hide the size from the guard.
   */
  async nextJpegMarker(offset: number): Promise<number> {
    let o = offset
    while (await this.load(o, 2)) {
      const { bytes } = this
      const last = bytes.length - 1
      for (let i = bytes.indexOf(0xff, o - this.start); i >= 0 && i < last; i = bytes.indexOf(0xff, i + 1)) {
        if (bytes[i + 1] !== 0xff && bytes[i + 1] !== 0x00) return this.start + i
      }
      // An FF in the last byte still needs its successor from the next slice
      o = this.start + last
    }
    return -1
  }
}

/** TEM, RSTn, SOI and EOI stand alone; every other JPEG marker is followed by a length. */
function isStandaloneJpegMarker(marker: number): boolean {
  return marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)
}

function still(width: number, height: number): ImageHeaderInfo {
  return { isJpeg: false, width, height, animated: false, orientation: 1, displayP3: false }
}

async function readExifOrientation(file: FileWindow, start: number, length: number): Promise<number> {
  if (length < 20 || !(await file.load(start, length)) || file.ascii(start, 6) !== 'Exif\0\0') return 1
  const tiff = start + 6
  const end = start + length
  const le = file.ascii(tiff, 2) === 'II'
  const ifd = tiff + file.u32(tiff + 4, le)
  if (ifd + 2 > end) return 1
  const count = file.u16(ifd, le)
  for (let entry = ifd + 2; entry + 12 <= end && entry < ifd + 2 + count * 12; entry += 12) {
    if (file.u16(entry, le) !== 0x0112) continue
    const value = file.u16(entry + 8, le)
    return value >= 1 && value <= 8 ? value : 1
  }
  return 1
}

async function inspectJpeg(file: FileWindow): Promise<ImageHeaderInfo | null> {
  let orientation = 1
  for (let o = await file.nextJpegMarker(2); o >= 0; o = await file.nextJpegMarker(o)) {
    const marker = file.u8(o + 1)
    o += 2
    if (isStandaloneJpegMarker(marker)) continue
    if (marker === 0xda || !(await file.load(o, 2))) return null
    const length = Math.max(2, file.u16(o))
    // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (!(await file.load(o, 7))) return null
      return { ...still(file.u16(o + 5), file.u16(o + 3)), isJpeg: true, orientation }
    }
    if (marker === 0xe1 && orientation === 1) {
      orientation = await readExifOrientation(file, o + 2, length - 2)
    }
    o += length
  }
  return null
}

async function inspectPng(file: FileWindow): Promise<ImageHeaderInfo> {
  const info = still(file.u32(16), file.u32(20))
  // acTL (APNG) has to come before the image data
  for (let o = 8; await file.load(o, 12); o += 12 + file.u32(o)) {
    const type = file.ascii(o + 4, 4)
    if (type === 'acTL') return { ...info, animated: file.u32(o + 8) > 1 }
    if (type === 'IDAT') break
  }
  return info
}

function gifColorTableBytes(packed: number): number {
  return packed & 0x80 ? 3 << ((packed & 7) + 1) : 0
}

/** Offset behind a run of GIF sub-blocks, or -1 when the file ends inside it. */
async function skipGifSubBlocks(file: FileWindow, offset: number): Promise<number> {
  let o = offset
  while (await file.load(o, 1)) {
    const size = file.u8(o)
    o += 1 + size
    if (size === 0) return o
  }
  return -1
}

async function inspectGif(file: FileWindow): Promise<ImageHeaderInfo> {
  const info = still(file.u16(6, true), file.u16(8, true))
  let frames = 0
  let o = 13 + gifColorTableBytes(file.u8(10))
  while (o > 0 && (await file.load(o, 10))) {
    const block = file.u8(o)
    if (block === 0x21) {
      o = await skipGifSubBlocks(file, o + 2)
    } else if (block === 0x2c) {
      frames += 1
      if (frames > 1) return { ...info, animated: true }
      // Browsers enlarge the picture to a first frame that overflows the declared screen
      info.width = Math.max(info.width, file.u16(o + 1, true) + file.u16(o + 5, true))
      info.height = Math.max(info.height, file.u16(o + 3, true) + file.u16(o + 7, true))
      o = await skipGifSubBlocks(file, o + 11 + gifColorTableBytes(file.u8(o + 9)))
    } else {
      break
    }
  }
  return info
}

function inspectWebp(file: FileWindow): ImageHeaderInfo | null {
  const chunk = file.ascii(12, 4)
  if (chunk === 'VP8X') {
    const u24 = (o: number) => file.u16(o, true) + file.u8(o + 2) * 0x10000
    return { ...still(1 + u24(24), 1 + u24(27)), animated: (file.u8(20) & 0x02) !== 0 }
  }
  if (chunk === 'VP8L' && file.u8(20) === 0x2f) {
    const bits = file.u32(21, true)
    return still(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff))
  }
  if (chunk === 'VP8 ') return still(file.u16(26, true) & 0x3fff, file.u16(28, true) & 0x3fff)
  return null
}

function inspectBmp(file: FileWindow): ImageHeaderInfo {
  // BITMAPCOREHEADER (12 bytes) stores 16-bit dims; all later DIB headers use signed 32-bit
  if (file.u32(14, true) === 12) return still(file.u16(18, true), file.u16(20, true))
  return still(Math.abs(file.u32(18, true) | 0), Math.abs(file.u32(22, true) | 0))
}

/** Where picture sizes and colours live in HEIC/AVIF; only these boxes are ever entered. */
const ISO_CHILDREN: Record<string, readonly string[]> = {
  file: ['meta', 'moov'],
  meta: ['iprp'],
  iprp: ['ipco'],
  ipco: ['ispe', 'colr'],
  moov: ['trak'],
  trak: ['tkhd'],
}

/** Red primary of Display P3 as stored (D50-adapted) in ICC matrix profiles. */
const P3_RED_X = 0.5151
const P3_RED_Y = 0.2412

/** Whether a `colr` box describes Display P3, either by code or by an embedded ICC profile. */
async function isDisplayP3(file: FileWindow, start: number, end: number): Promise<boolean> {
  // Tag table and primaries sit at the front, however large the profile is
  if (end - start < 8 || !(await file.load(start, Math.min(end - start, HEADER_WINDOW_BYTES)))) return false
  const kind = file.ascii(start, 4)
  if (kind === 'nclx') return file.u16(start + 4) === 12
  const icc = start + 4
  const tagCount = Math.min(64, file.u32(icc + 128))
  for (let i = 0; i < tagCount; i += 1) {
    const tag = icc + 132 + i * 12
    if (file.ascii(tag, 4) !== 'rXYZ') continue
    const xyz = icc + file.u32(tag + 4) + 8
    return (
      Math.abs(file.u32(xyz) / 65536 - P3_RED_X) < 0.002 &&
      Math.abs(file.u32(xyz + 4) / 65536 - P3_RED_Y) < 0.002
    )
  }
  return false
}

async function inspectIsoImage(file: FileWindow, size: number): Promise<ImageHeaderInfo | null> {
  const info = still(0, 0)
  let hasColour = false

  const walk = async (parent: string, from: number, to: number): Promise<void> => {
    let o = from
    while (o + 8 <= to && (await file.load(o, 8))) {
      const type = file.ascii(o + 4, 4)
      let boxSize = file.u32(o)
      let body = o + 8
      if (boxSize === 1) {
        if (!(await file.load(o, 16))) return
        boxSize = file.u32(o + 8) * 2 ** 32 + file.u32(o + 12)
        body = o + 16
      }
      const end = boxSize === 0 ? to : Math.min(to, o + boxSize)
      if (end < body) return

      if (ISO_CHILDREN[parent].includes(type)) {
        if (type === 'colr') {
          // The first profile belongs to the photo; later ones to thumbnails and depth maps
          if (!hasColour) info.displayP3 = await isDisplayP3(file, body, end)
          hasColour = true
        } else if (type === 'ispe' || type === 'tkhd') {
          const at = type === 'ispe' ? body + 4 : body + ((await file.load(body, 1)) && file.u8(body) === 1 ? 88 : 76)
          if (await file.load(at, 8)) {
            // Tiles, thumbnails and depth maps are listed too: the largest entry is the photo
            const width = type === 'ispe' ? file.u32(at) : file.u16(at)
            const height = type === 'ispe' ? file.u32(at + 4) : file.u16(at + 4)
            if (width * height > info.width * info.height) {
              info.width = width
              info.height = height
            }
          }
        } else {
          if (type === 'moov') info.animated = true
          await walk(type, type === 'meta' ? body + 4 : body, end)
        }
      }
      o = end
    }
  }

  await walk('file', 0, size)
  return info.width > 0 && info.height > 0 ? info : null
}

/**
 * Reads the pixel size and other facts that matter before decoding from the file header alone.
 * `null` when the format is unknown or the header is damaged; rejects when the file is unreadable.
 */
export async function inspectImageHeader(blob: Blob): Promise<ImageHeaderInfo | null> {
  const file = new FileWindow(blob)
  await file.load(0, Math.min(blob.size, 32))
  const has = (length: number) => blob.size >= length

  if (has(24) && file.u8(0) === 0x89 && file.ascii(1, 3) === 'PNG') return inspectPng(file)
  if (has(13) && file.ascii(0, 3) === 'GIF') return inspectGif(file)
  if (has(26) && file.ascii(0, 2) === 'BM') return inspectBmp(file)
  if (has(30) && file.ascii(0, 4) === 'RIFF' && file.ascii(8, 4) === 'WEBP') return inspectWebp(file)
  if (has(4) && file.u16(0) === 0xffd8) return inspectJpeg(file)
  if (has(16) && file.ascii(4, 4) === 'ftyp') return inspectIsoImage(file, blob.size)
  return null
}

/**
 * True when a JPEG, PNG, WebP or GIF ends before its picture does, as after an interrupted download
 * or copy. Browsers then paint the missing part grey, white, or (Safari) leave the whole picture empty.
 */
export async function isImageCutOff(blob: Blob): Promise<boolean> {
  const file = new FileWindow(blob)
  if (!(await file.load(0, Math.min(blob.size, 32)))) return false

  if (file.u16(0) === 0xffd8) {
    for (let o = await file.nextJpegMarker(2); o >= 0; o = await file.nextJpegMarker(o)) {
      const marker = file.u8(o + 1)
      if (marker === 0xd9) return false
      o += 2
      if (isStandaloneJpegMarker(marker)) continue
      if (!(await file.load(o, 2))) return true
      o += Math.max(2, file.u16(o))
    }
    return true
  }
  if (file.ascii(1, 3) === 'PNG') {
    for (let o = 8; await file.load(o, 8); o += 12 + file.u32(o)) {
      if (file.ascii(o + 4, 4) === 'IEND') return false
    }
    return true
  }
  // One byte of slack: some writers count a padding byte they never wrote
  if (file.ascii(0, 4) === 'RIFF') return file.u32(4, true) + 7 > blob.size
  if (file.ascii(0, 3) === 'GIF') {
    let o = 13 + gifColorTableBytes(file.u8(10))
    while (await file.load(o, 10)) {
      const isFrame = file.u8(o) === 0x2c
      if (!isFrame && file.u8(o) !== 0x21) return true
      o = await skipGifSubBlocks(file, isFrame ? o + 11 + gifColorTableBytes(file.u8(o + 9)) : o + 2)
      if (o < 0) return true
      if (isFrame) return false
    }
    return true
  }
  return false
}

/**
 * Rejects decompression bombs (tiny files declaring e.g. 30,000×30,000 px) BEFORE the browser
 * allocates the full RGBA buffer, which would otherwise crash the tab/worker with OOM.
 */
export async function assertDecodableImageHeader(blob: Blob): Promise<ImageHeaderInfo | null> {
  let info: ImageHeaderInfo | null
  try {
    info = await inspectImageHeader(blob)
  } catch (err) {
    throw classifyImageDecodeError(err)
  }
  if (!info) return null
  const { width, height } = info
  if (width > MAX_DECODE_EDGE || height > MAX_DECODE_EDGE || width * height > MAX_DECODE_PIXELS) {
    throw new ImageDecodeError(
      'MEMORY_OR_RESOLUTION_LIMIT',
      tr(
        `Ukuran/resolusi gambar melebihi batas memori browser (${width}×${height} px). File ditolak sebelum didekode agar tab tidak crash.`,
        `The image exceeds the browser’s memory limit (${width}×${height} px). It was refused before decoding so the tab does not crash.`,
      ),
    )
  }
  return info
}

export function createEncodeError(cause?: unknown): ImageDecodeError {
  return new ImageDecodeError(
    'ENCODE_FAILED',
    tr(
      'Browser gagal menulis gambar hasil. Memori mungkin penuh; coba ukuran lebih kecil, format lain, atau muat ulang tab.',
      'The browser could not write the result. Memory may be full; try a smaller size, another format, or reload the tab.',
    ),
    cause,
  )
}

/**
 * A JPEG that ends early decodes to an empty picture in Safari and to nothing in Chromium's
 * `createImageBitmap`; with an end marker every engine paints the part that is there. Intact files
 * already stopped at their own marker, so the two extra bytes change nothing for them.
 */
export function closeJpeg(blob: Blob, header: ImageHeaderInfo | null): Blob {
  return header?.isJpeg
    ? new Blob([blob, new Uint8Array([0xff, 0xd9])], { type: blob.type })
    : blob
}

/** WebP cannot store a longer side; Firefox and Safari fail instead of shrinking. */
const WEBP_MAX_EDGE = 16_383

/**
 * Pixel size of an export: the user's longest-side limit first, then what the browser's canvas and
 * the output format can hold. `iosCanvas` comes from the page, because iPadOS hides itself in workers.
 */
export function fitOutputSize(
  width: number,
  height: number,
  options: { maxDimension?: number | null; outputMime: string; iosCanvas?: boolean },
): { width: number; height: number } {
  const { maxDimension, outputMime, iosCanvas } = options
  const limit = maxDimension && Number.isFinite(maxDimension) && maxDimension > 0 ? maxDimension : Infinity
  const edge = outputMime === 'image/webp' ? Math.min(limit, WEBP_MAX_EDGE) : limit
  const scale = Math.min(1, edge / Math.max(width, height))
  return clampCanvasDimensions(
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale)),
    iosCanvas,
  )
}

/**
 * Layer 2 Safari-safe `createImageBitmap` wrapper:
 * 1) Attempts `createImageBitmap(blob, { imageOrientation: 'from-image' })`
 * 2) If WebKit / iOS Safari throws `TypeError` / `NotSupportedError` (or any option error),
 *    automatically retries `createImageBitmap(blob)` without options.
 */
export async function safeCreateImageBitmap(blob: Blob): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== 'function') {
    throw new TypeError('createImageBitmap is not available in this browser')
  }
  const header = await assertDecodableImageHeader(blob)
  const source = closeJpeg(blob, header)

  try {
    return await createImageBitmap(source, { imageOrientation: 'from-image' })
  } catch (firstErr) {
    // iOS Safari (especially < 17.4 & specific WebKit builds) rejects `{ imageOrientation: 'from-image' }`
    // and ignores EXIF without it, so a rotated photo has to go on to Layer 3, which applies EXIF.
    if (firstErr instanceof TypeError && header && header.orientation > 1) throw firstErr
    // Retry cleanly without options before escalating to Layer 3 HTMLImageElement fallback.
    try {
      return await createImageBitmap(source)
    } catch (secondErr) {
      throw secondErr ?? firstErr
    }
  }
}

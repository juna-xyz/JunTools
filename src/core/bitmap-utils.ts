/**
 * Worker-safe (zero-DOM) image decoding helpers and truthful diagnostic error taxonomy
 * shared across the main thread and Web Workers.
 */

import { MAX_DECODE_EDGE, MAX_DECODE_PIXELS } from './limits'

export type ImageDecodeErrorCode =
  | 'UNSUPPORTED_FORMAT'
  | 'HEIC_DECODER_LOAD_FAILED'
  | 'MEMORY_OR_RESOLUTION_LIMIT'
  | 'CORRUPT_IMAGE'

export class ImageDecodeError extends Error {
  readonly code: ImageDecodeErrorCode

  constructor(code: ImageDecodeErrorCode, message: string, cause?: unknown) {
    super(message, cause !== undefined ? { cause } : undefined)
    this.name = 'ImageDecodeError'
    this.code = code
  }
}

/**
 * Classifies raw browser/WebKit/WASM decode exceptions into truthful, user-friendly
 * Indonesian diagnostics instead of lumping every failure into "file korup".
 */
export function classifyImageDecodeError(
  err: unknown,
  context: { isHeic?: boolean; formatLabel?: string } = {},
): ImageDecodeError {
  if (err instanceof ImageDecodeError) {
    return err
  }

  const rawName = err instanceof Error ? err.name : ''
  const rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const combined = `${rawName} ${rawMessage}`

  // 1. Memory / canvas / resolution ceiling
  if (
    rawName === 'RangeError' ||
    rawName === 'QuotaExceededError' ||
    /out of memory|oom|memory|allocation|terlalu besar|terlalu ekstrem|batas memori|canvas.*area|exceeds/i.test(
      combined,
    )
  ) {
    const detailed =
      rawMessage && /melebihi batas memori|terlalu besar|terlalu ekstrem/i.test(rawMessage)
        ? rawMessage
        : 'Ukuran atau resolusi gambar melebihi batas memori browser. Coba perkecil resolusi foto atau muat ulang tab.'
    return new ImageDecodeError('MEMORY_OR_RESOLUTION_LIMIT', detailed, err)
  }

  // 2. HEIC / WASM decoder load failure (network, CSP, or WebAssembly instantiation)
  if (
    context.isHeic &&
    /chunkload|failed to fetch|dynamically imported|import\(|webassembly|wasm|content security policy|csp|worker error|networkerror/i.test(
      combined,
    )
  ) {
    return new ImageDecodeError(
      'HEIC_DECODER_LOAD_FAILED',
      'Gagal memuat decoder HEIC/WASM di browser. Periksa koneksi internet atau muat ulang halaman lalu coba lagi.',
      err,
    )
  }

  // 3. Unsupported codec / format by current browser
  if (
    rawName === 'NotSupportedError' ||
    /unsupported|not supported|format.*tidak didukung|codec/i.test(combined)
  ) {
    const label = context.formatLabel ? ` (${context.formatLabel})` : ''
    return new ImageDecodeError(
      'UNSUPPORTED_FORMAT',
      `Format gambar${label} tidak didukung untuk didekode pada versi browser ini.`,
      err,
    )
  }

  // 4. Genuine corrupt/truncated image data
  if (context.isHeic) {
    return new ImageDecodeError(
      'CORRUPT_IMAGE',
      'File HEIC/HEIF tidak dapat didekode. File mungkin rusak, terpotong, atau menggunakan profil HEIC yang tidak didukung.',
      err,
    )
  }

  return new ImageDecodeError(
    'CORRUPT_IMAGE',
    'File gambar rusak atau terpotong sehingga tidak dapat didekode.',
    err,
  )
}

// JPEG SOF can sit behind large EXIF/ICC/MPF APP segments
const HEADER_PROBE_BYTES = 512 * 1024

/**
 * Reads pixel dimensions from PNG, GIF, BMP, WebP or JPEG headers without decoding;
 * `null` when the format is unknown or the header is truncated (HEIC/AVIF are not probed).
 */
export async function readImageHeaderDimensions(
  blob: Blob,
): Promise<{ width: number; height: number } | null> {
  let b: Uint8Array
  try {
    b = new Uint8Array(await blob.slice(0, HEADER_PROBE_BYTES).arrayBuffer())
  } catch {
    return null
  }
  const n = b.length
  const u16be = (o: number) => (b[o] << 8) | b[o + 1]
  const u16le = (o: number) => b[o] | (b[o + 1] << 8)
  const u24le = (o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)
  const u32be = (o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0
  const i32le = (o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)
  const ascii = (o: number, len: number) => String.fromCharCode(...b.subarray(o, o + len))

  if (n >= 24 && b[0] === 0x89 && ascii(1, 3) === 'PNG') {
    return { width: u32be(16), height: u32be(20) }
  }
  if (n >= 10 && ascii(0, 3) === 'GIF') {
    return { width: u16le(6), height: u16le(8) }
  }
  if (n >= 26 && ascii(0, 2) === 'BM') {
    // BITMAPCOREHEADER (12 bytes) stores 16-bit dims; all later DIB headers use signed 32-bit
    if (u24le(14) === 12) return { width: u16le(18), height: u16le(20) }
    return { width: Math.abs(i32le(18)), height: Math.abs(i32le(22)) }
  }
  if (n >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const chunk = ascii(12, 4)
    if (chunk === 'VP8X') return { width: 1 + u24le(24), height: 1 + u24le(27) }
    if (chunk === 'VP8L' && b[20] === 0x2f) {
      return {
        width: 1 + (((b[22] & 0x3f) << 8) | b[21]),
        height: 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6)),
      }
    }
    if (chunk === 'VP8 ') return { width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff }
    return null
  }
  if (n >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let o = 2
    while (o + 9 < n) {
      if (b[o] !== 0xff) return null
      const marker = b[o + 1]
      if (marker === 0xff) {
        o += 1
        continue
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        o += 2
        continue
      }
      // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: u16be(o + 7), height: u16be(o + 5) }
      }
      if (marker === 0xda) return null
      o += 2 + u16be(o + 2)
    }
  }
  return null
}

/**
 * Rejects decompression bombs (tiny files declaring e.g. 30,000×30,000 px) BEFORE the browser
 * allocates the full RGBA buffer, which would otherwise crash the tab/worker with OOM.
 */
export async function assertDecodableImageHeader(blob: Blob): Promise<void> {
  const dims = await readImageHeaderDimensions(blob)
  if (!dims) return
  const { width, height } = dims
  if (width > MAX_DECODE_EDGE || height > MAX_DECODE_EDGE || width * height > MAX_DECODE_PIXELS) {
    throw new ImageDecodeError(
      'MEMORY_OR_RESOLUTION_LIMIT',
      `Ukuran/resolusi gambar melebihi batas memori browser (${width}×${height} px). File ditolak sebelum didekode agar tab tidak crash.`,
    )
  }
}

/**
 * Layer 2 Safari-safe `createImageBitmap` wrapper:
 * 1) Attempts `createImageBitmap(blob, { imageOrientation: 'from-image' })`
 * 2) If WebKit / iOS Safari throws `TypeError` / `NotSupportedError` (or any option error),
 *    automatically retries `createImageBitmap(blob)` without options.
 */
export async function safeCreateImageBitmap(blob: Blob): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== 'function') {
    throw new TypeError('createImageBitmap tidak tersedia di lingkungan browser ini.')
  }
  await assertDecodableImageHeader(blob)

  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch (firstErr) {
    // iOS Safari (especially < 17.4 & specific WebKit builds) rejects `{ imageOrientation: 'from-image' }`.
    // Retry cleanly without options before escalating to Layer 3 HTMLImageElement fallback.
    try {
      return await createImageBitmap(blob)
    } catch (secondErr) {
      throw secondErr ?? firstErr
    }
  }
}

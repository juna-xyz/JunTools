/**
 * Worker-safe (zero-DOM) image decoding helpers and truthful diagnostic error taxonomy
 * shared across the main thread and Web Workers.
 */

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

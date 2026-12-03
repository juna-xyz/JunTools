import { ImageDecodeError } from './bitmap-utils'

const HEIC_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'mif1',
  'msf1',
  'heif',
  'heim',
  'heis',
  'hevm',
  'hevs',
])

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start + length > bytes.length) return ''
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i])
  }
  return out
}

/**
 * Lightweight zero-dependency ISO BMFF `ftyp` magic-byte check for HEIC/HEIF containers.
 * Supports `ftypheic`, `ftypheix`, `ftypmif1`, `ftypmsf1`, `ftyphevc`, `ftypheif`, etc.
 * Allows skipping dynamic `heic-to/csp` import completely for non-HEIC files.
 */
export function isHeicMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false
  if (readAscii(bytes, 4, 4) !== 'ftyp') return false

  const majorBrand = readAscii(bytes, 8, 4).toLowerCase()
  if (HEIC_BRANDS.has(majorBrand)) return true

  // Inspect compatible brands inside the ftyp box header (bytes 16..min(boxSize, bytes.length))
  const boxSize =
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
  const limit = Math.min(bytes.length, boxSize > 16 ? boxSize : bytes.length)

  for (let offset = 16; offset + 4 <= limit; offset += 4) {
    const brand = readAscii(bytes, offset, 4).toLowerCase()
    if (HEIC_BRANDS.has(brand)) return true
  }
  return false
}

async function loadHeicCspModule() {
  try {
    return await import('heic-to/csp')
  } catch (err) {
    throw new ImageDecodeError(
      'HEIC_DECODER_LOAD_FAILED',
      'Gagal memuat decoder HEIC/WASM di browser. Periksa koneksi internet atau muat ulang halaman lalu coba lagi.',
      err,
    )
  }
}

/**
 * Verifies a candidate HEIC/HEIF file using lazily imported `heic-to/csp` (`isHeic`),
 * which runs without `eval`/`new Function` under strict Content-Security-Policy.
 */
export async function verifyHeicFile(file: File): Promise<boolean> {
  try {
    const { isHeic } = await loadHeicCspModule()
    return await isHeic(file)
  } catch {
    return false
  }
}

function replaceExtension(fileName: string, newExt: string): string {
  const base = fileName.replace(/\.(heic|heif)$/i, '')
  return `${base || 'heic-image'}.${newExt}`
}

/**
 * Lazily loads `heic-to/csp` (CSP-safe libheif build without `unsafe-eval`)
 * and converts a HEIC/HEIF file to a standard browser-decodable JPEG or PNG File.
 */
export async function decodeHeicToFile(
  file: File,
  targetMime: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality: number = 0.94,
): Promise<File> {
  const { heicTo } = await loadHeicCspModule()
  const blob = await heicTo({
    blob: file,
    type: targetMime,
    quality: targetMime === 'image/jpeg' ? quality : undefined,
  })
  const ext = targetMime === 'image/png' ? 'png' : 'jpg'
  return new File([blob], replaceExtension(file.name, ext), {
    type: targetMime,
    lastModified: file.lastModified || Date.now(),
  })
}

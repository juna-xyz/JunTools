import { createHeicDecoderLoadError } from './bitmap-utils'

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
  const limit = Math.min(bytes.length, boxSize >= 16 ? boxSize : bytes.length)

  for (let offset = 16; offset + 4 <= limit; offset += 4) {
    const brand = readAscii(bytes, offset, 4).toLowerCase()
    if (HEIC_BRANDS.has(brand)) return true
  }
  return false
}

/**
 * Lazily loads `heic-to/csp` (CSP-safe libheif build without `unsafe-eval`/`new Function`) and
 * decodes the primary picture. Pixels come back as stored: see `convertDisplayP3ToSrgb`.
 */
export async function decodeHeicToBitmap(file: Blob): Promise<ImageBitmap> {
  let heic: typeof import('heic-to/csp')
  try {
    heic = await import('heic-to/csp')
  } catch (err) {
    throw createHeicDecoderLoadError(err)
  }
  return heic.heicTo({ blob: file, type: 'bitmap' })
}

const LINEAR_STEPS = 4096
let toLinear: Float32Array | null = null
let fromLinear: Uint8ClampedArray | null = null

/**
 * libheif ignores the colour profile, and iPhones store Display P3: read as sRGB those numbers look
 * washed out. Converts a canvas in place; only Chromium can do this through `ImageData.colorSpace`.
 */
export function convertDisplayP3ToSrgb(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  if (!toLinear || !fromLinear) {
    toLinear = Float32Array.from({ length: 256 }, (_, i) => {
      const c = i / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    fromLinear = Uint8ClampedArray.from({ length: LINEAR_STEPS + 1 }, (_, i) => {
      const c = i / LINEAR_STEPS
      return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)
    })
  }
  const lin = toLinear
  const srgb = fromLinear
  const encode = (v: number) => srgb[v <= 0 ? 0 : v >= 1 ? LINEAR_STEPS : Math.round(v * LINEAR_STEPS)]

  const rows = 256
  for (let y = 0; y < height; y += rows) {
    const strip = ctx.getImageData(0, y, width, Math.min(rows, height - y))
    const px = strip.data
    for (let i = 0; i < px.length; i += 4) {
      const r = lin[px[i]]
      const g = lin[px[i + 1]]
      const b = lin[px[i + 2]]
      px[i] = encode(1.2249402 * r - 0.2249402 * g)
      px[i + 1] = encode(-0.042057 * r + 1.042057 * g)
      px[i + 2] = encode(-0.0196376 * r - 0.0786361 * g + 1.0982736 * b)
    }
    ctx.putImageData(strip, 0, y)
  }
}

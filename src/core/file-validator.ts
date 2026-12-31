import { isHeicMagicBytes } from './heic'
import { tr } from './locale'

export type SupportedImageMime = 'image/jpeg' | 'image/png'

export type PdfInputImageMime =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/heic'

export type UniversalImageMime =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/avif'
  | 'image/bmp'
  | 'image/gif'
  | 'image/heic'

export type ImageFormatLabel = 'JPG' | 'PNG' | 'WEBP' | 'AVIF' | 'BMP' | 'GIF' | 'HEIC'

export interface FileValidationSuccess<M extends string = SupportedImageMime> {
  valid: true
  mimeType: M
  formatLabel: ImageFormatLabel
}

export interface FileValidationFailure {
  valid: false
  reason: string
  detectedHint?: string
}

export type FileValidationResult<M extends string = SupportedImageMime> =
  | FileValidationSuccess<M>
  | FileValidationFailure

export type PdfValidationResult = { valid: true } | FileValidationFailure

function invalid(idText: string, enText: string, detectedHint?: string): FileValidationFailure {
  return { valid: false, reason: tr(idText, enText), detectedHint }
}

// Magic byte signatures
const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const // %PDF-

const NON_VIDEO_FTYP_BRANDS = new Set([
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
  'avif',
  'avis',
  'm4a ',
  'm4b ',
  'm4p ',
])

const VIDEO_FTYP_BRANDS = new Set([
  'qt  ',
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'hvc1',
  'hev1',
  'm4v ',
  'dash',
  'msnv',
  'ndas',
  'f4v ',
  '3gp4',
  '3gp5',
  '3gp6',
  '3gp7',
  '3g2a',
  'kddi',
  'nvr1',
  'mp71',
])

const VALID_BMP_DIB_SIZES = new Set([12, 16, 40, 52, 56, 64, 108, 124])

function matchesPrefix(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) return false
  }
  return true
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start + length > bytes.length) return ''
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i])
  }
  return out
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.length) return 0
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  )
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.length) return 0
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  )
}

function isAsciiWhitespace(byte: number): boolean {
  return byte === 0x20 || byte === 0x09 || byte === 0x0a || byte === 0x0d
}

/**
 * Detects SVG/HTML/XML/JS markup payloads (including UTF-8 BOM or leading whitespace)
 * disguised with raster image, PDF, or video filenames/MIME types.
 */
function looksLikeMarkupOrScriptPayload(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false
  let offset = 0
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    offset = 3
  }
  while (offset < bytes.length && offset < 32 && isAsciiWhitespace(bytes[offset])) {
    offset += 1
  }
  if (offset >= bytes.length) return false

  const sampleLen = Math.min(96, bytes.length - offset)
  const prefix = readAscii(bytes, offset, sampleLen).toLowerCase()
  return (
    prefix.startsWith('<svg') ||
    prefix.startsWith('<!doctype') ||
    prefix.startsWith('<html') ||
    prefix.startsWith('<head') ||
    prefix.startsWith('<body') ||
    prefix.startsWith('<script') ||
    prefix.startsWith('<iframe') ||
    prefix.startsWith('<object') ||
    prefix.startsWith('<embed') ||
    prefix.startsWith('<?xml') ||
    prefix.startsWith('javascript:')
  )
}

function isSvgFilenameOrMime(file: File): boolean {
  return (
    file.type === 'image/svg+xml' ||
    /\.svgz?$/i.test(file.name)
  )
}

function isJpegBytes(bytes: Uint8Array): boolean {
  return (
    matchesPrefix(bytes, JPEG_MAGIC) &&
    (bytes.length === 3 || bytes[3] >= 0xc0)
  )
}

function isPngBytes(bytes: Uint8Array): boolean {
  if (!matchesPrefix(bytes, PNG_MAGIC)) return false
  if (bytes.length >= 16) {
    return readAscii(bytes, 12, 4) === 'IHDR'
  }
  return true
}

function isWebpBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false
  if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WEBP') {
    return false
  }
  if (bytes.length >= 16) {
    return readAscii(bytes, 12, 3) === 'VP8'
  }
  return true
}

function isGifBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 6) return false
  const header = readAscii(bytes, 0, 6)
  if (header !== 'GIF87a' && header !== 'GIF89a') return false
  if (bytes.length >= 10) {
    const width = bytes[6] | (bytes[7] << 8)
    const height = bytes[8] | (bytes[9] << 8)
    if (width === 0 || height === 0) return false
  }
  return true
}

function isBmpBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 18) return false
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d) return false
  // Standard BITMAPFILEHEADER reserved bytes [6..9] are zero
  if (bytes[6] !== 0 || bytes[7] !== 0 || bytes[8] !== 0 || bytes[9] !== 0) {
    return false
  }
  const pixelOffset = readUint32LE(bytes, 10)
  const dibSize = readUint32LE(bytes, 14)
  return pixelOffset >= 14 && VALID_BMP_DIB_SIZES.has(dibSize)
}

function getFtypBrands(bytes: Uint8Array): { major: string; brands: string[]; boxSize: number } | null {
  if (bytes.length < 12 || readAscii(bytes, 4, 4) !== 'ftyp') return null
  const boxSize = readUint32BE(bytes, 0)
  if (boxSize > 0 && (boxSize < 16 || boxSize > 4096)) return null
  const major = readAscii(bytes, 8, 4).toLowerCase()
  const brands = [major]
  const limit = Math.min(bytes.length, boxSize >= 16 ? boxSize : bytes.length)
  for (let offset = 16; offset + 4 <= limit; offset += 4) {
    brands.push(readAscii(bytes, offset, 4).toLowerCase())
  }
  return { major, brands, boxSize }
}

function isAvifBytes(bytes: Uint8Array): boolean {
  const ftyp = getFtypBrands(bytes)
  if (!ftyp) return false
  if (ftyp.major === 'avif' || ftyp.major === 'avis') return true
  if (ftyp.brands.includes('avif') || ftyp.brands.includes('avis')) {
    return !['heic', 'heix', 'hevc', 'hevx'].includes(ftyp.major)
  }
  return false
}

function isPdfBytes(bytes: Uint8Array): boolean {
  let offset = 0
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    offset = 3
  }
  while (offset < bytes.length && offset < 16 && isAsciiWhitespace(bytes[offset])) {
    offset += 1
  }
  if (offset + 8 > bytes.length) return false
  for (let i = 0; i < PDF_MAGIC.length; i += 1) {
    if (bytes[offset + i] !== PDF_MAGIC[i]) return false
  }
  const majorVer = bytes[offset + 5]
  const dot = bytes[offset + 6]
  const minorVer = bytes[offset + 7]
  return (majorVer === 0x31 || majorVer === 0x32) && dot === 0x2e && minorVer >= 0x30 && minorVer <= 0x39
}

function checkTruncatedImage(
  file: File,
  headerBytes: Uint8Array,
  formatLabel: ImageFormatLabel,
): FileValidationFailure | null {
  if (formatLabel === 'JPG' && (file.size < 16 || headerBytes.length < 4)) {
    return invalid(
      'File JPG terlalu pendek atau terpotong sehingga tidak valid.',
      'The JPG file is too short or cut off, so it is not valid.',
    )
  }
  if (formatLabel === 'PNG' && (file.size < 33 || headerBytes.length < 24 || readAscii(headerBytes, 12, 4) !== 'IHDR')) {
    return invalid(
      'File PNG terpotong atau tidak memiliki header IHDR yang valid.',
      'The PNG file is cut off or has no valid IHDR header.',
    )
  }
  if (formatLabel === 'WEBP' && (file.size < 20 || headerBytes.length < 20 || readAscii(headerBytes, 12, 3) !== 'VP8')) {
    return invalid(
      'File WebP terpotong atau tidak memiliki chunk VP8 yang valid.',
      'The WebP file is cut off or has no valid VP8 chunk.',
    )
  }
  if (formatLabel === 'GIF' && (file.size < 14 || headerBytes.length < 14)) {
    return invalid(
      'File GIF terpotong atau rusak.',
      'The GIF file is cut off or damaged.',
    )
  }
  if (formatLabel === 'BMP' && (file.size < 26 || headerBytes.length < 18)) {
    return invalid(
      'File BMP terpotong atau header DIB tidak valid.',
      'The BMP file is cut off or its DIB header is not valid.',
    )
  }
  if ((formatLabel === 'AVIF' || formatLabel === 'HEIC') && (file.size < 24 || headerBytes.length < 16)) {
    return invalid(
      `File ${formatLabel} terlalu pendek atau terpotong.`,
      `The ${formatLabel} file is too short or cut off.`,
    )
  }
  return null
}

/**
 * Detects JPEG (`FF D8 FF`) or PNG (`89 50 4E 47 0D 0A 1A 0A`) strictly via binary magic bytes.
 */
export function detectImageFormatFromBytes(bytes: Uint8Array): SupportedImageMime | null {
  if (isJpegBytes(bytes)) return 'image/jpeg'
  if (isPngBytes(bytes)) return 'image/png'
  return null
}

/**
 * Detects any supported raster image format (JPG, PNG, WebP, AVIF, BMP, GIF, HEIC/HEIF)
 * strictly from binary magic bytes.
 */
export function detectUniversalImageFromBytes(
  bytes: Uint8Array,
): { mimeType: UniversalImageMime; formatLabel: ImageFormatLabel } | null {
  if (isJpegBytes(bytes)) {
    return { mimeType: 'image/jpeg', formatLabel: 'JPG' }
  }
  if (isPngBytes(bytes)) {
    return { mimeType: 'image/png', formatLabel: 'PNG' }
  }
  if (isWebpBytes(bytes)) {
    return { mimeType: 'image/webp', formatLabel: 'WEBP' }
  }
  if (isAvifBytes(bytes)) {
    return { mimeType: 'image/avif', formatLabel: 'AVIF' }
  }
  if (isHeicMagicBytes(bytes)) {
    return { mimeType: 'image/heic', formatLabel: 'HEIC' }
  }
  if (isGifBytes(bytes)) {
    return { mimeType: 'image/gif', formatLabel: 'GIF' }
  }
  if (isBmpBytes(bytes)) {
    return { mimeType: 'image/bmp', formatLabel: 'BMP' }
  }
  return null
}

async function readHeaderBytes(file: File, byteCount: number = 128): Promise<Uint8Array | null> {
  try {
    const buffer = await file.slice(0, byteCount).arrayBuffer()
    return new Uint8Array(buffer)
  } catch {
    return null
  }
}

function emptyFile(): FileValidationFailure {
  return invalid(
    'File kosong (0 byte) dan tidak dapat diproses.',
    'The file is empty (0 bytes) and cannot be processed.',
  )
}

function unreadableFile(): FileValidationFailure {
  return invalid(
    'File tidak bisa dibaca. Mungkin sudah dipindah, dihapus, atau tidak dapat diakses.',
    'The file could not be read. It may have been moved or deleted, or it is not accessible.',
  )
}

/** `formats` is the plain list the tool accepts, e.g. "JPG, PNG". */
function markupFile(formats: string): FileValidationFailure {
  return invalid(
    `File SVG/HTML/XML atau skrip teks tidak didukung dan ditolak demi keamanan. Gunakan gambar raster: ${formats}.`,
    `SVG/HTML/XML files and text scripts are not supported and are refused for safety. Use a raster image: ${formats}.`,
  )
}

/**
 * Validates strict JPEG/PNG files via magic bytes.
 */
export async function validateImageFile(
  file: File,
): Promise<FileValidationResult<SupportedImageMime>> {
  if (file.size === 0) {
    return emptyFile()
  }

  const headerBytes = await readHeaderBytes(file, 128)
  if (!headerBytes) {
    return unreadableFile()
  }

  if (looksLikeMarkupOrScriptPayload(headerBytes) || isSvgFilenameOrMime(file)) {
    return markupFile('JPG, PNG')
  }

  const detected = detectImageFormatFromBytes(headerBytes)
  if (detected === 'image/jpeg') {
    const trunc = checkTruncatedImage(file, headerBytes, 'JPG')
    if (trunc) return trunc
    return { valid: true, mimeType: 'image/jpeg', formatLabel: 'JPG' }
  }
  if (detected === 'image/png') {
    const trunc = checkTruncatedImage(file, headerBytes, 'PNG')
    if (trunc) return trunc
    return { valid: true, mimeType: 'image/png', formatLabel: 'PNG' }
  }

  const other = detectUniversalImageFromBytes(headerBytes)
  if (other) {
    return invalid(
      `Format asli terdeteksi sebagai ${other.formatLabel} — hanya JPG dan PNG yang didukung.`,
      `This is really a ${other.formatLabel}. Only JPG and PNG are supported.`,
      other.formatLabel,
    )
  }

  if (isPdfBytes(headerBytes)) {
    return invalid(
      'Format asli terdeteksi sebagai PDF — hanya JPG dan PNG yang didukung.',
      'This is really a PDF. Only JPG and PNG are supported.',
      'PDF',
    )
  }

  return invalid(
    'Format tidak didukung. Signature biner tidak cocok dengan JPG (FF D8 FF) atau PNG (89 50 4E 47).',
    'Unsupported format. The file signature matches neither JPG (FF D8 FF) nor PNG (89 50 4E 47).',
  )
}

/**
 * Validates images accepted by the upgraded Image-to-PDF converter:
 * JPG, PNG, WebP, and HEIC/HEIF (via ISO BMFF magic bytes).
 */
export async function validatePdfImageFile(
  file: File,
): Promise<FileValidationResult<PdfInputImageMime>> {
  if (file.size === 0) {
    return emptyFile()
  }

  const headerBytes = await readHeaderBytes(file, 128)
  if (!headerBytes) {
    return unreadableFile()
  }

  if (looksLikeMarkupOrScriptPayload(headerBytes) || isSvgFilenameOrMime(file)) {
    return markupFile('JPG, PNG, WebP, HEIC')
  }

  const detected = detectUniversalImageFromBytes(headerBytes)
  if (detected) {
    const trunc = checkTruncatedImage(file, headerBytes, detected.formatLabel)
    if (trunc) return trunc

    if (
      detected.mimeType === 'image/jpeg' ||
      detected.mimeType === 'image/png' ||
      detected.mimeType === 'image/webp' ||
      detected.mimeType === 'image/heic'
    ) {
      return {
        valid: true,
        mimeType: detected.mimeType,
        formatLabel: detected.formatLabel,
      }
    }

    return invalid(
      `Format tidak didukung: terdeteksi sebagai ${detected.formatLabel} — hanya JPG, PNG, WebP, dan HEIC/HEIF yang didukung.`,
      `Unsupported format: this is a ${detected.formatLabel}. Only JPG, PNG, WebP, and HEIC/HEIF are supported.`,
      detected.formatLabel,
    )
  }

  if (isPdfBytes(headerBytes)) {
    return invalid(
      'File adalah PDF — gunakan tool Merge PDF untuk menggabungkan dokumen PDF.',
      'This is a PDF. Use the Merge PDF tool to combine PDF documents.',
      'PDF',
    )
  }

  return invalid(
    'Format tidak didukung. Signature biner tidak cocok dengan JPG, PNG, WebP, atau HEIC/HEIF.',
    'Unsupported format. The file signature does not match JPG, PNG, WebP, or HEIC/HEIF.',
  )
}

/**
 * Validates any supported image format for Image Converter & Image Compressor:
 * HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, PNG.
 */
export async function validateUniversalImageFile(
  file: File,
): Promise<FileValidationResult<UniversalImageMime>> {
  if (file.size === 0) {
    return emptyFile()
  }

  const headerBytes = await readHeaderBytes(file, 128)
  if (!headerBytes) {
    return unreadableFile()
  }

  if (looksLikeMarkupOrScriptPayload(headerBytes) || isSvgFilenameOrMime(file)) {
    return markupFile('JPG, PNG, WebP, HEIC, AVIF, BMP, GIF')
  }

  const detected = detectUniversalImageFromBytes(headerBytes)
  if (detected) {
    const trunc = checkTruncatedImage(file, headerBytes, detected.formatLabel)
    if (trunc) return trunc

    return {
      valid: true,
      mimeType: detected.mimeType,
      formatLabel: detected.formatLabel,
    }
  }

  if (isPdfBytes(headerBytes)) {
    return invalid(
      'File ini berformat PDF, bukan gambar.',
      'This is a PDF, not an image.',
      'PDF',
    )
  }

  return invalid(
    'Format tidak didukung. Signature biner tidak dikenali sebagai JPG, PNG, WebP, HEIC/HEIF, AVIF, BMP, atau GIF.',
    'Unsupported format. The file signature is not JPG, PNG, WebP, HEIC/HEIF, AVIF, BMP, or GIF.',
  )
}

/**
 * Validates that a File has a genuine `%PDF-` magic-byte header.
 */
export async function validatePdfFile(file: File): Promise<PdfValidationResult> {
  if (file.size === 0) {
    return invalid(
      'File kosong (0 byte) dan tidak dapat dibaca.',
      'The file is empty (0 bytes) and cannot be read.',
    )
  }

  const headerBytes = await readHeaderBytes(file, 128)
  if (!headerBytes) {
    return invalid(
      'Gagal membaca header file PDF.',
      'The PDF file could not be read.',
    )
  }

  if (looksLikeMarkupOrScriptPayload(headerBytes) || isSvgFilenameOrMime(file)) {
    return invalid(
      'File HTML/SVG/XML bukan dokumen PDF yang valid.',
      'An HTML/SVG/XML file is not a valid PDF document.',
    )
  }

  if (isPdfBytes(headerBytes)) {
    if (file.size < 10) {
      return invalid(
        'File PDF terpotong atau rusak.',
        'The PDF file is cut off or damaged.',
      )
    }
    return { valid: true }
  }

  const imageMatch = detectUniversalImageFromBytes(headerBytes)
  if (imageMatch) {
    return invalid(
      `File ini sebenarnya gambar ${imageMatch.formatLabel}, bukan dokumen PDF.`,
      `This is really a ${imageMatch.formatLabel} image, not a PDF document.`,
      imageMatch.formatLabel,
    )
  }

  return invalid(
    'Header biner tidak cocok dengan PDF (%PDF-). File rusak atau bukan PDF asli.',
    'The file does not start like a PDF (%PDF-). It is damaged or not a real PDF.',
  )
}

export type VideoFormatLabel = 'MP4' | 'MOV' | 'WEBM' | 'MKV'

export type VideoValidationResult =
  | { valid: true; formatLabel: VideoFormatLabel; extension: string }
  | FileValidationFailure

const VIDEO_EXT_PATTERN = /\.(mp4|m4v|mov|webm|mkv)$/i

/**
 * Validates MP4, MOV, WebM, and MKV video containers using binary magic bytes
 * (ISO BMFF `ftyp` or EBML Matroska `1A 45 DF A3`), rejecting spoofed non-video files.
 */
export async function validateVideoFile(file: File): Promise<VideoValidationResult> {
  if (file.size === 0) {
    return invalid(
      'File video kosong (0 byte).',
      'The video file is empty (0 bytes).',
    )
  }

  const headerBytes = await readHeaderBytes(file, 128)
  if (!headerBytes) {
    return invalid(
      'Gagal membaca header file video.',
      'The video file could not be read.',
    )
  }

  if (looksLikeMarkupOrScriptPayload(headerBytes) || isSvgFilenameOrMime(file)) {
    return invalid(
      'File HTML/SVG/XML atau skrip teks bukan file video yang valid.',
      'An HTML/SVG/XML file or text script is not a valid video.',
    )
  }

  if (isPdfBytes(headerBytes)) {
    return invalid(
      'File ini berformat PDF, bukan video.',
      'This is a PDF, not a video.',
    )
  }

  const imageMatch = detectUniversalImageFromBytes(headerBytes)
  if (imageMatch) {
    return invalid(
      `File ini sebenarnya gambar ${imageMatch.formatLabel}, bukan file video.`,
      `This is really a ${imageMatch.formatLabel} image, not a video.`,
    )
  }

  if (file.size < 32 || headerBytes.length < 16) {
    return invalid(
      'File video terlalu pendek atau terpotong sehingga tidak valid.',
      'The video file is too short or cut off, so it is not valid.',
    )
  }

  // ISO BMFF container (MP4 / MOV / M4V): bytes[4..7] === 'ftyp'
  const ftyp = getFtypBrands(headerBytes)
  if (ftyp) {
    const hasVideoBrand = ftyp.brands.some(
      (b) =>
        VIDEO_FTYP_BRANDS.has(b) ||
        b.startsWith('mp4') ||
        b.startsWith('iso') ||
        b.startsWith('3gp') ||
        b.startsWith('3g2'),
    )
    const isNonVideoMajor = NON_VIDEO_FTYP_BRANDS.has(ftyp.major)

    if (!hasVideoBrand || isNonVideoMajor) {
      return invalid(
        'Container ISO BMFF ini bukan video MP4/MOV yang valid (kemungkinan audio M4A atau gambar HEIC/AVIF).',
        'This ISO BMFF container is not a valid MP4/MOV video (it may be M4A audio or a HEIC/AVIF image).',
      )
    }

    const isMov = ftyp.major === 'qt  ' || /\.mov$/i.test(file.name)
    return {
      valid: true,
      formatLabel: isMov ? 'MOV' : 'MP4',
      extension: isMov ? 'mov' : 'mp4',
    }
  }

  // EBML Matroska / WebM container: 1A 45 DF A3
  if (
    headerBytes[0] === 0x1a &&
    headerBytes[1] === 0x45 &&
    headerBytes[2] === 0xdf &&
    headerBytes[3] === 0xa3
  ) {
    const asciiScan = readAscii(headerBytes, 0, headerBytes.length).toLowerCase()
    const isWebm = asciiScan.includes('webm') || /\.webm$/i.test(file.name)
    return {
      valid: true,
      formatLabel: isWebm ? 'WEBM' : 'MKV',
      extension: isWebm ? 'webm' : 'mkv',
    }
  }

  // Some fragmented MP4/MOV clips start with `moov`, `mdat`, `free`, or `wide`
  const atomSize = readUint32BE(headerBytes, 0)
  const atom = readAscii(headerBytes, 4, 4)
  if (
    (atom === 'moov' || atom === 'mdat' || atom === 'free' || atom === 'wide') &&
    (atomSize === 0 || atomSize === 1 || atomSize >= 8)
  ) {
    const isMov = /\.mov$/i.test(file.name)
    return {
      valid: true,
      formatLabel: isMov ? 'MOV' : 'MP4',
      extension: isMov ? 'mov' : 'mp4',
    }
  }

  if (VIDEO_EXT_PATTERN.test(file.name) || file.type.startsWith('video/')) {
    return invalid(
      'Signature biner tidak cocok dengan MP4, MOV, WebM, atau MKV. File mungkin rusak atau bukan video valid.',
      'The file signature does not match MP4, MOV, WebM, or MKV. The file may be damaged or not a real video.',
    )
  }

  return invalid(
    'Format tidak didukung. Pilih file video MP4, MOV, WebM, atau MKV.',
    'Unsupported format. Pick an MP4, MOV, WebM, or MKV video.',
  )
}

export type AudioFormatLabel = 'MP3' | 'M4A' | 'AAC' | 'OGG' | 'WAV'

export type MediaValidationResult =
  | { valid: true; kind: 'video' | 'audio'; formatLabel: VideoFormatLabel | AudioFormatLabel; extension: string }
  | FileValidationFailure

const MEDIA_EXT_PATTERN = /\.(mp4|m4v|mov|webm|mkv|mp3|m4a|m4b|aac|ogg|oga|opus|wav)$/i

function detectAudioFormat(bytes: Uint8Array, fileName: string): AudioFormatLabel | null {
  const magic = readAscii(bytes, 0, 4)
  if (magic === 'OggS') return 'OGG'
  if (magic === 'RIFF' && readAscii(bytes, 8, 4) === 'WAVE') return 'WAV'
  if (magic.startsWith('ID3')) return /\.aac$/i.test(fileName) ? 'AAC' : 'MP3'
  if (bytes[0] === 0xff) {
    if ((bytes[1] & 0xf6) === 0xf0) return 'AAC'
    // MPEG audio, layer III, with a valid bitrate and sample rate
    const isMp3Frame =
      (bytes[1] & 0xe6) === 0xe2 && (bytes[1] & 0x18) !== 0x08 && bytes[2] >> 4 !== 15 && (bytes[2] & 0x0c) !== 0x0c
    if (isMp3Frame) return 'MP3'
  }
  const ftyp = getFtypBrands(bytes)
  const isM4a = ftyp && (['m4a ', 'm4b '].includes(ftyp.major) || /\.m4a$/i.test(fileName))
  return isM4a && !isHeicMagicBytes(bytes) && !isAvifBytes(bytes) ? 'M4A' : null
}

/** Accepts the videos of `validateVideoFile` and MP3, M4A, AAC, Ogg/Opus (WhatsApp voice notes) and WAV. */
export async function validateMediaFile(file: File): Promise<MediaValidationResult> {
  if (file.size === 0) return emptyFile()
  const headerBytes = await readHeaderBytes(file)
  if (!headerBytes) return unreadableFile()

  const audio = file.size >= 32 ? detectAudioFormat(headerBytes, file.name) : null
  if (audio) return { valid: true, kind: 'audio', formatLabel: audio, extension: audio.toLowerCase() }

  const video = await validateVideoFile(file)
  if (video.valid) return { ...video, kind: 'video' }
  if (MEDIA_EXT_PATTERN.test(file.name)) {
    return invalid(
      'Isi file ini tidak cocok dengan namanya. Mungkin rusak, belum selesai diunduh, atau sebenarnya bukan video atau audio.',
      'The content of this file does not match its name. It may be damaged, not fully downloaded, or not really a video or audio file.',
    )
  }
  return invalid(
    'File ini bukan video atau audio yang didukung. Pilih MP4, MOV, WebM, MKV, MP3, M4A, WAV, AAC, OGG, atau OPUS.',
    'This is not a supported video or audio file. Pick MP4, MOV, WebM, MKV, MP3, M4A, WAV, AAC, OGG or OPUS.',
  )
}

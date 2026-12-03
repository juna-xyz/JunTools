import { isHeicMagicBytes, verifyHeicFile } from './heic'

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

// Magic byte signatures
const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const // %PDF-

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

function isWebpBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WEBP'
  )
}

function isGifBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 6) return false
  const header = readAscii(bytes, 0, 6)
  return header === 'GIF87a' || header === 'GIF89a'
}

function isBmpBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d
}

function isAvifBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12 || readAscii(bytes, 4, 4) !== 'ftyp') return false
  const major = readAscii(bytes, 8, 4).toLowerCase()
  if (major === 'avif' || major === 'avis') return true
  const limit = Math.min(bytes.length, 32)
  for (let offset = 16; offset + 4 <= limit; offset += 4) {
    const brand = readAscii(bytes, offset, 4).toLowerCase()
    if (brand === 'avif' || brand === 'avis') return true
  }
  return false
}

function isPdfBytes(bytes: Uint8Array): boolean {
  // Allow optional UTF-8 BOM or leading whitespace within first 16 bytes
  const maxOffset = Math.min(16, bytes.length - PDF_MAGIC.length)
  for (let offset = 0; offset <= maxOffset; offset += 1) {
    let matched = true
    for (let i = 0; i < PDF_MAGIC.length; i += 1) {
      if (bytes[offset + i] !== PDF_MAGIC[i]) {
        matched = false
        break
      }
    }
    if (matched) return true
  }
  return false
}

/**
 * Detects JPEG (`FF D8 FF`) or PNG (`89 50 4E 47 0D 0A 1A 0A`) strictly via binary magic bytes.
 */
export function detectImageFormatFromBytes(bytes: Uint8Array): SupportedImageMime | null {
  if (matchesPrefix(bytes, JPEG_MAGIC)) return 'image/jpeg'
  if (matchesPrefix(bytes, PNG_MAGIC)) return 'image/png'
  return null
}

/**
 * Detects any supported raster image format (JPG, PNG, WebP, AVIF, BMP, GIF, HEIC/HEIF)
 * strictly from binary magic bytes.
 */
export function detectUniversalImageFromBytes(
  bytes: Uint8Array,
): { mimeType: UniversalImageMime; formatLabel: ImageFormatLabel } | null {
  if (matchesPrefix(bytes, JPEG_MAGIC)) {
    return { mimeType: 'image/jpeg', formatLabel: 'JPG' }
  }
  if (matchesPrefix(bytes, PNG_MAGIC)) {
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

/**
 * Validates strict JPEG/PNG files via magic bytes.
 */
export async function validateImageFile(
  file: File,
): Promise<FileValidationResult<SupportedImageMime>> {
  if (file.size === 0) {
    return { valid: false, reason: 'File kosong (0 byte) dan tidak dapat diproses.' }
  }

  const headerBytes = await readHeaderBytes(file, 128)
  if (!headerBytes) {
    return {
      valid: false,
      reason: 'Gagal membaca header biner file. File mungkin rusak atau tidak dapat diakses.',
    }
  }

  const detected = detectImageFormatFromBytes(headerBytes)
  if (detected === 'image/jpeg') {
    return { valid: true, mimeType: 'image/jpeg', formatLabel: 'JPG' }
  }
  if (detected === 'image/png') {
    return { valid: true, mimeType: 'image/png', formatLabel: 'PNG' }
  }

  const other = detectUniversalImageFromBytes(headerBytes)
  if (other) {
    return {
      valid: false,
      detectedHint: other.formatLabel,
      reason: `Format asli terdeteksi sebagai ${other.formatLabel} — hanya JPG dan PNG yang didukung.`,
    }
  }

  if (isPdfBytes(headerBytes)) {
    return {
      valid: false,
      detectedHint: 'PDF',
      reason: 'Format asli terdeteksi sebagai PDF — hanya JPG dan PNG yang didukung.',
    }
  }

  return {
    valid: false,
    reason:
      'Format tidak didukung. Signature biner tidak cocok dengan JPG (FF D8 FF) atau PNG (89 50 4E 47).',
  }
}

function looksLikeHeicCandidate(file: File, headerBytes: Uint8Array): boolean {
  const hasFtyp = headerBytes.length >= 12 && readAscii(headerBytes, 4, 4) === 'ftyp'
  const extOrMime =
    /\.(heic|heif)$/i.test(file.name) ||
    file.type === 'image/heic' ||
    file.type === 'image/heif'
  return hasFtyp && extOrMime
}

/**
 * Validates images accepted by the upgraded Image-to-PDF converter:
 * JPG, PNG, WebP, and HEIC/HEIF (via ISO BMFF magic bytes or `heic-to/csp` `isHeic`).
 */
export async function validatePdfImageFile(
  file: File,
): Promise<FileValidationResult<PdfInputImageMime>> {
  if (file.size === 0) {
    return { valid: false, reason: 'File kosong (0 byte) dan tidak dapat diproses.' }
  }

  const headerBytes = await readHeaderBytes(file, 128)
  if (!headerBytes) {
    return {
      valid: false,
      reason: 'Gagal membaca header biner file. File mungkin rusak atau tidak dapat diakses.',
    }
  }

  const detected = detectUniversalImageFromBytes(headerBytes)
  if (detected) {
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

    return {
      valid: false,
      detectedHint: detected.formatLabel,
      reason: `Format tidak didukung: terdeteksi sebagai ${detected.formatLabel} — hanya JPG, PNG, WebP, dan HEIC/HEIF yang didukung.`,
    }
  }

  // Secondary HEIC probe via `heic-to/csp` `isHeic()` for unusual ISO BMFF ftyp layouts
  if (looksLikeHeicCandidate(file, headerBytes) && (await verifyHeicFile(file))) {
    return { valid: true, mimeType: 'image/heic', formatLabel: 'HEIC' }
  }

  if (isPdfBytes(headerBytes)) {
    return {
      valid: false,
      detectedHint: 'PDF',
      reason: 'File adalah PDF — gunakan tool Merge PDF untuk menggabungkan dokumen PDF.',
    }
  }

  return {
    valid: false,
    reason:
      'Format tidak didukung. Signature biner tidak cocok dengan JPG, PNG, WebP, atau HEIC/HEIF.',
  }
}

/**
 * Validates any supported image format for Image Converter & Image Compressor:
 * HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, PNG.
 */
export async function validateUniversalImageFile(
  file: File,
): Promise<FileValidationResult<UniversalImageMime>> {
  if (file.size === 0) {
    return { valid: false, reason: 'File kosong (0 byte) dan tidak dapat diproses.' }
  }

  const headerBytes = await readHeaderBytes(file, 128)
  if (!headerBytes) {
    return {
      valid: false,
      reason: 'Gagal membaca header biner file. File mungkin rusak atau tidak dapat diakses.',
    }
  }

  const detected = detectUniversalImageFromBytes(headerBytes)
  if (detected) {
    return {
      valid: true,
      mimeType: detected.mimeType,
      formatLabel: detected.formatLabel,
    }
  }

  // Secondary HEIC probe via `heic-to/csp` `isHeic()` for unusual ISO BMFF ftyp layouts
  if (looksLikeHeicCandidate(file, headerBytes) && (await verifyHeicFile(file))) {
    return { valid: true, mimeType: 'image/heic', formatLabel: 'HEIC' }
  }

  if (isPdfBytes(headerBytes)) {
    return {
      valid: false,
      detectedHint: 'PDF',
      reason: 'File ini berformat PDF, bukan gambar.',
    }
  }

  return {
    valid: false,
    reason:
      'Format tidak didukung. Signature biner tidak dikenali sebagai JPG, PNG, WebP, HEIC/HEIF, AVIF, BMP, atau GIF.',
  }
}

/**
 * Validates that a File has a genuine `%PDF-` magic-byte header.
 */
export async function validatePdfFile(file: File): Promise<PdfValidationResult> {
  if (file.size === 0) {
    return { valid: false, reason: 'File kosong (0 byte) dan tidak dapat dibaca.' }
  }

  const headerBytes = await readHeaderBytes(file, 32)
  if (!headerBytes) {
    return { valid: false, reason: 'Gagal membaca header file PDF.' }
  }

  if (isPdfBytes(headerBytes)) {
    return { valid: true }
  }

  const imageMatch = detectUniversalImageFromBytes(headerBytes)
  if (imageMatch) {
    return {
      valid: false,
      detectedHint: imageMatch.formatLabel,
      reason: `File ini sebenarnya gambar ${imageMatch.formatLabel}, bukan dokumen PDF.`,
    }
  }

  return {
    valid: false,
    reason: 'Header biner tidak cocok dengan PDF (%PDF-). File rusak atau bukan PDF asli.',
  }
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
    return { valid: false, reason: 'File video kosong (0 byte).' }
  }

  const headerBytes = await readHeaderBytes(file, 64)
  if (!headerBytes) {
    return { valid: false, reason: 'Gagal membaca header file video.' }
  }

  if (isPdfBytes(headerBytes)) {
    return { valid: false, reason: 'File ini berformat PDF, bukan video.' }
  }

  const imageMatch = detectUniversalImageFromBytes(headerBytes)
  if (imageMatch) {
    return {
      valid: false,
      reason: `File ini sebenarnya gambar ${imageMatch.formatLabel}, bukan file video.`,
    }
  }

  // ISO BMFF container (MP4 / MOV / M4V): bytes[4..7] === 'ftyp'
  if (headerBytes.length >= 12 && readAscii(headerBytes, 4, 4) === 'ftyp') {
    const brand = readAscii(headerBytes, 8, 4).toLowerCase()
    const isMov = brand === 'qt  ' || /\.mov$/i.test(file.name)
    return {
      valid: true,
      formatLabel: isMov ? 'MOV' : 'MP4',
      extension: isMov ? 'mov' : 'mp4',
    }
  }

  // EBML Matroska / WebM container: 1A 45 DF A3
  if (
    headerBytes.length >= 4 &&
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
  if (headerBytes.length >= 8) {
    const atom = readAscii(headerBytes, 4, 4)
    if (atom === 'moov' || atom === 'mdat' || atom === 'free' || atom === 'wide') {
      const isMov = /\.mov$/i.test(file.name)
      return {
        valid: true,
        formatLabel: isMov ? 'MOV' : 'MP4',
        extension: isMov ? 'mov' : 'mp4',
      }
    }
  }

  if (VIDEO_EXT_PATTERN.test(file.name) || file.type.startsWith('video/')) {
    return {
      valid: false,
      reason:
        'Signature biner tidak cocok dengan MP4, MOV, WebM, atau MKV. File mungkin rusak atau bukan video valid.',
    }
  }

  return {
    valid: false,
    reason: 'Format tidak didukung. Pilih file video MP4, MOV, WebM, atau MKV.',
  }
}

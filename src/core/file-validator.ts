export type SupportedImageMime = 'image/jpeg' | 'image/png'

export interface FileValidationSuccess {
  valid: true
  mimeType: SupportedImageMime
  formatLabel: 'JPG' | 'PNG'
}

export interface FileValidationFailure {
  valid: false
  reason: string
  detectedHint?: string
}

export type FileValidationResult = FileValidationSuccess | FileValidationFailure

// JPEG magic bytes: FF D8 FF
const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const
// PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

function matchesPrefix(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) return false
  }
  return true
}

/**
 * Detects JPEG (`FF D8 FF`) or PNG (`89 50 4E 47 0D 0A 1A 0A`) strictly via binary magic bytes.
 */
export function detectImageFormatFromBytes(bytes: Uint8Array): SupportedImageMime | null {
  if (matchesPrefix(bytes, JPEG_MAGIC)) {
    return 'image/jpeg'
  }
  if (matchesPrefix(bytes, PNG_MAGIC)) {
    return 'image/png'
  }
  return null
}

function detectUnsupportedFormatHint(bytes: Uint8Array): string | undefined {
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'WebP'
  }
  // GIF: GIF87a / GIF89a
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'GIF'
  }
  // PDF: %PDF
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'PDF'
  }
  // BMP: BM
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'BMP'
  }
  // HEIC / AVIF ISO BMFF: ....ftyp
  if (
    bytes.length >= 8 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return 'HEIC/AVIF'
  }
  return undefined
}

/**
 * Validates that a File is genuinely a JPEG or PNG by inspecting its first 12 magic bytes
 * rather than trusting the filename extension or browser-reported MIME type.
 */
export async function validateImageFile(file: File): Promise<FileValidationResult> {
  if (file.size === 0) {
    return {
      valid: false,
      reason: 'File kosong (0 byte) dan tidak dapat diproses.',
    }
  }

  let headerBytes: Uint8Array
  try {
    const buffer = await file.slice(0, 12).arrayBuffer()
    headerBytes = new Uint8Array(buffer)
  } catch {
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

  const hint = detectUnsupportedFormatHint(headerBytes)
  if (hint) {
    return {
      valid: false,
      detectedHint: hint,
      reason: `Format asli terdeteksi sebagai ${hint} — hanya JPG dan PNG yang didukung.`,
    }
  }

  return {
    valid: false,
    reason:
      'Signature biner tidak cocok dengan JPG (FF D8 FF) atau PNG (89 50 4E 47). File rusak atau berekstensi palsu.',
  }
}

import { ImageDecodeError } from '../../core/bitmap-utils'
import { formatBytes } from '../../core/format'
import { isAbortError, PdfToolError } from '../../core/pdf-render'

type Pick = (id: string, en: string) => string

/** Plain-language, bilingual message for PDF/image tool failures; `null` for a user cancel. */
export function toolErrorMessage(err: unknown, pick: Pick, maxBytes?: number, acceptsPdf = false): string | null {
  if (isAbortError(err)) return null
  if (err instanceof PdfToolError) {
    switch (err.code) {
      case 'encrypted':
        return pick(
          'PDF ini dikunci kata sandi. Buka kuncinya dulu, lalu coba lagi.',
          'This PDF is password-protected. Unlock it first, then try again.',
        )
      case 'too-large':
        return pick(
          `File terlalu besar untuk diproses di browser${maxBytes ? ` (maks ${formatBytes(maxBytes)})` : ''}.`,
          `File is too large to process in the browser${maxBytes ? ` (max ${formatBytes(maxBytes)})` : ''}.`,
        )
      case 'not-pdf':
        return pick('File ini bukan PDF yang valid.', 'This file is not a valid PDF.')
      default:
        return pick('PDF rusak atau tidak bisa dibaca.', 'The PDF is damaged or unreadable.')
    }
  }
  if (err instanceof ImageDecodeError) {
    if (err.code !== 'UNSUPPORTED_FORMAT') return err.message
    return acceptsPdf
      ? pick('Format tidak didukung. Pakai JPG, PNG, WebP, HEIC, atau PDF.', 'Unsupported format. Use JPG, PNG, WebP, HEIC, or PDF.')
      : pick('Format tidak didukung. Pakai foto JPG, PNG, WebP, atau HEIC.', 'Unsupported format. Use a JPG, PNG, WebP, or HEIC photo.')
  }
  return pick(
    'Ada yang gagal saat memproses file. Coba lagi, atau pakai file yang lebih kecil.',
    'Something went wrong while processing the file. Try again or use a smaller file.',
  )
}

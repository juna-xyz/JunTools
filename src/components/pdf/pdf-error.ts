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
      case 'locked':
        return pick(
          'PDF ini dikunci pemiliknya: bisa dibuka, tapi tidak boleh diubah. Minta versi tanpa kunci, lalu coba lagi.',
          'The owner of this PDF has locked it: it opens, but it can’t be changed. Ask for an unlocked copy, then try again.',
        )
      case 'unsafe':
        return pick(
          'Struktur PDF ini rusak sebagian, jadi menyimpannya ulang bisa menghilangkan isi. Buka di aplikasi PDF, cetak ke PDF baru, lalu pakai hasilnya.',
          'Part of this PDF’s structure is damaged, so saving it again could lose content. Open it in a PDF app, print it to a new PDF, then use that file.',
        )
      case 'incomplete':
        return pick(
          'Ada gambar atau font di PDF ini yang tidak bisa dibaca browser. Proses dihentikan supaya tidak ada isi yang hilang.',
          'The browser can’t read an image or font in this PDF. The process was stopped so that no content is lost.',
        )
      case 'engine':
        return pick(
          'Komponen pembaca PDF gagal dimuat. Periksa koneksi internet, lalu coba lagi.',
          'Part of the PDF reader failed to load. Check your internet connection, then try again.',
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
    switch (err.code) {
      case 'HEIC_DECODER_LOAD_FAILED':
        return pick(
          'Pembaca foto HEIC gagal dimuat. Periksa koneksi internet, lalu coba lagi.',
          'The HEIC photo reader failed to load. Check your internet connection, then try again.',
        )
      case 'MEMORY_OR_RESOLUTION_LIMIT':
        return pick(
          'Resolusi foto terlalu besar untuk memori browser ini. Pakai foto yang lebih kecil.',
          'The photo’s resolution is too large for this browser’s memory. Use a smaller photo.',
        )
      case 'CORRUPT_IMAGE':
        return pick('Foto rusak atau tidak bisa dibaca.', 'The photo is damaged or unreadable.')
      default:
        return acceptsPdf
          ? pick('Format tidak didukung. Pakai JPG, PNG, WebP, HEIC, atau PDF.', 'Unsupported format. Use JPG, PNG, WebP, HEIC, or PDF.')
          : pick('Format tidak didukung. Pakai foto JPG, PNG, WebP, atau HEIC.', 'Unsupported format. Use a JPG, PNG, WebP, or HEIC photo.')
    }
  }
  return pick(
    'Ada yang gagal saat memproses file. Coba lagi, atau pakai file yang lebih kecil.',
    'Something went wrong while processing the file. Try again or use a smaller file.',
  )
}

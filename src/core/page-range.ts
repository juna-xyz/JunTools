import { MAX_PAGE_RANGE_SELECTION } from './limits'
import { getActiveLocale, tr } from './locale'

export type PageRangeParseResult =
  | { valid: true; pages: number[] }
  | { valid: false; error: string }

/**
 * Parses flexible 1-based page range expressions such as `1-3, 5, 8-10`.
 * Deduplicates repeated pages while preserving user-specified order.
 */
export function parsePageRangeExpression(
  input: string,
  totalPages: number,
): PageRangeParseResult {
  // Word and phone keyboards turn the hyphen into a dash
  const trimmed = input.replace(/[\u2010-\u2015\u2212]/g, '-').trim()
  if (!trimmed) {
    return {
      valid: false,
      error: tr(
        'Masukkan rentang halaman, contoh: 1-3, 5, 8-10.',
        'Enter a page range, for example: 1-3, 5, 8-10.',
      ),
    }
  }

  if (totalPages <= 0) {
    return {
      valid: false,
      error: tr('Dokumen tidak memiliki halaman.', 'The document has no pages.'),
    }
  }

  const tokens = trimmed.split(',').map((part) => part.trim())
  const pages: number[] = []
  const seen = new Set<number>()

  for (const token of tokens) {
    if (!token) {
      return {
        valid: false,
        error: tr(
          'Ada koma ganda, atau koma di awal/akhir rentang.',
          'There is a double comma, or a comma at the start or end of the range.',
        ),
      }
    }

    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token)
    if (!match) {
      return {
        valid: false,
        error: token.includes('-')
          ? tr(
              `Format rentang "${token}" tidak valid. Gunakan format seperti 1-3.`,
              `The range "${token}" is not valid. Use a format like 1-3.`,
            )
          : tr(
              `"${token}" bukan nomor halaman yang valid.`,
              `"${token}" is not a valid page number.`,
            ),
      }
    }

    const start = Number(match[1])
    const end = Number(match[2] ?? match[1])
    if (start < 1 || end < 1) {
      return {
        valid: false,
        error: tr('Nomor halaman dimulai dari 1.', 'Page numbers start at 1.'),
      }
    }
    if (start > end) {
      return {
        valid: false,
        error: tr(
          `Rentang "${token}" terbalik. Gunakan urutan kecil ke besar (mis. ${end}-${start}).`,
          `The range "${token}" is reversed. Put the smaller number first (e.g. ${end}-${start}).`,
        ),
      }
    }
    if (end > totalPages) {
      return {
        valid: false,
        error: tr(
          `Halaman ${end} melebihi total halaman dokumen (${totalPages}).`,
          `Page ${end} is beyond the end of the document (${totalPages}).`,
        ),
      }
    }

    for (let p = start; p <= end; p += 1) {
      if (seen.has(p)) continue
      if (pages.length >= MAX_PAGE_RANGE_SELECTION) {
        const max = MAX_PAGE_RANGE_SELECTION.toLocaleString(getActiveLocale())
        return {
          valid: false,
          error: tr(`Maksimal ${max} halaman per operasi.`, `At most ${max} pages per operation.`),
        }
      }
      seen.add(p)
      pages.push(p)
    }
  }

  return { valid: true, pages }
}

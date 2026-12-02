import { MAX_PAGE_RANGE_SELECTION } from './limits'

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
  const trimmed = input.trim()
  if (!trimmed) {
    return { valid: false, error: 'Masukkan rentang halaman, contoh: 1-3, 5, 8-10.' }
  }

  if (totalPages <= 0) {
    return { valid: false, error: 'Dokumen tidak memiliki halaman.' }
  }

  const tokens = trimmed.split(',').map((part) => part.trim())
  const pages: number[] = []
  const seen = new Set<number>()

  for (const token of tokens) {
    if (!token) {
      return { valid: false, error: 'Terdapat koma ganda atau kosong di akhir rentang.' }
    }

    if (token.includes('-')) {
      const match = /^(\d+)\s*-\s*(\d+)$/.exec(token)
      if (!match) {
        return {
          valid: false,
          error: `Format rentang "${token}" tidak valid. Gunakan format seperti 1-3.`,
        }
      }
      const start = Number(match[1])
      const end = Number(match[2])
      if (start < 1 || end < 1) {
        return { valid: false, error: 'Nomor halaman dimulai dari 1.' }
      }
      if (start > end) {
        return {
          valid: false,
          error: `Rentang "${token}" terbalik. Gunakan urutan kecil ke besar (mis. ${end}-${start}).`,
        }
      }
      if (end > totalPages) {
        return {
          valid: false,
          error: `Halaman ${end} melebihi total halaman dokumen (${totalPages}).`,
        }
      }
      for (let p = start; p <= end; p += 1) {
        if (!seen.has(p)) {
          if (pages.length >= MAX_PAGE_RANGE_SELECTION) {
            return {
              valid: false,
              error: `Maksimal ${MAX_PAGE_RANGE_SELECTION.toLocaleString('id-ID')} halaman per operasi.`,
            }
          }
          seen.add(p)
          pages.push(p)
        }
      }
    } else {
      if (!/^\d+$/.test(token)) {
        return {
          valid: false,
          error: `Token "${token}" bukan nomor halaman yang valid.`,
        }
      }
      const pageNum = Number(token)
      if (pageNum < 1) {
        return { valid: false, error: 'Nomor halaman dimulai dari 1.' }
      }
      if (pageNum > totalPages) {
        return {
          valid: false,
          error: `Halaman ${pageNum} melebihi total halaman dokumen (${totalPages}).`,
        }
      }
      if (!seen.has(pageNum)) {
        if (pages.length >= MAX_PAGE_RANGE_SELECTION) {
          return {
            valid: false,
            error: `Maksimal ${MAX_PAGE_RANGE_SELECTION.toLocaleString('id-ID')} halaman per operasi.`,
          }
        }
        seen.add(pageNum)
        pages.push(pageNum)
      }
    }
  }

  if (pages.length === 0) {
    return { valid: false, error: 'Tidak ada halaman yang dipilih.' }
  }

  return { valid: true, pages }
}

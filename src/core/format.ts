export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B'
  }
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let exponent = 0
  // From 1023.5 up the rounded number would read "1024 KB" instead of "1.00 MB"
  while (value >= 1023.5 && exponent < units.length - 1) {
    value /= 1024
    exponent += 1
  }
  const decimals = exponent === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(decimals)} ${units[exponent]}`
}

export function formatDateStamp(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

/**
 * Formats local device date/time as `YYYY-MM-DD_HH-mm` (24h, filesystem-safe & chronological).
 */
export function formatDateTimeStamp(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}_${hours}-${minutes}`
}

const SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const
const SHORT_MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/**
 * Formats a completion timestamp into concise local date/time for UI result badges
 * (e.g. `17 Des 2026, 13:45` in ID or `17 Dec 2026, 13:45` in EN).
 */
export function formatCompletedTimestamp(
  timestamp: number | Date,
  locale: 'id' | 'en' = 'id',
): string {
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp)
  if (!Number.isFinite(date.getTime())) {
    return ''
  }
  const day = date.getDate()
  const months = locale === 'en' ? SHORT_MONTHS_EN : SHORT_MONTHS_ID
  const month = months[date.getMonth()] ?? 'Jan'
  const year = date.getFullYear()
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${day} ${month} ${year}, ${hours}:${minutes}`
}

export interface SizeComparison {
  percentChange: number
  direction: 'smaller' | 'larger' | 'same'
  summary: string
}

export function compareByteSizes(
  inputBytes: number,
  outputBytes: number,
  locale: 'id' | 'en' = 'id',
): SizeComparison {
  if (inputBytes <= 0 || outputBytes <= 0) {
    return {
      percentChange: 0,
      direction: 'same',
      summary: locale === 'en' ? 'Identical size' : 'Ukuran identik',
    }
  }
  const diff = outputBytes - inputBytes
  const ratio = Math.round((Math.abs(diff) / inputBytes) * 100)
  if (ratio === 0) {
    return {
      percentChange: 0,
      direction: 'same',
      summary: locale === 'en' ? 'Nearly identical size' : 'Ukuran hampir identik',
    }
  }
  if (diff < 0) {
    // Something is always left of the file, so rounding must not claim 100%
    const saved = Math.min(99, ratio)
    return {
      percentChange: saved,
      direction: 'smaller',
      summary: locale === 'en' ? `Saved ${saved}%` : `Hemat ${saved}% lebih kecil`,
    }
  }
  return {
    percentChange: ratio,
    direction: 'larger',
    summary: locale === 'en' ? `+${ratio}% vs total input` : `+${ratio}% dari total input`,
  }
}

/**
 * Decimal label for size *targets* built with `kbToBytes` (300000 → "300 KB", 1250000 → "1.25 MB"),
 * exact to the kilobyte because a rounded limit would promise a different size.
 */
export function formatTargetSize(bytes: number): string {
  if (bytes >= 1_000_000) {
    return `${Number((bytes / 1_000_000).toFixed(3))} MB`
  }
  return `${Math.round(bytes / 1000)} KB`
}

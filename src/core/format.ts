export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B'
  }
  const units = ['B', 'KB', 'MB', 'GB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  const decimals = exponent === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(decimals)} ${units[exponent]}`
}

export function formatDateStamp(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

export interface SizeComparison {
  percentChange: number
  direction: 'smaller' | 'larger' | 'same'
  summary: string
}

export function compareByteSizes(inputBytes: number, outputBytes: number): SizeComparison {
  if (inputBytes <= 0 || outputBytes <= 0) {
    return { percentChange: 0, direction: 'same', summary: 'Ukuran identik' }
  }
  const diff = outputBytes - inputBytes
  const ratio = Math.round((Math.abs(diff) / inputBytes) * 100)
  if (ratio === 0) {
    return { percentChange: 0, direction: 'same', summary: 'Ukuran hampir identik' }
  }
  if (diff < 0) {
    return {
      percentChange: ratio,
      direction: 'smaller',
      summary: `Hemat ${ratio}% lebih kecil`,
    }
  }
  return {
    percentChange: ratio,
    direction: 'larger',
    summary: `+${ratio}% dari total input`,
  }
}

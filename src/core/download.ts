import { formatDateStamp } from './format'

const WINDOWS_RESERVED_BASENAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

export function getDefaultPdfFileName(date: Date = new Date()): string {
  return `juntools-${formatDateStamp(date)}.pdf`
}

export function getDefaultStampedFileName(
  prefix: string,
  extension: string,
  date: Date = new Date(),
): string {
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase()
  return `${prefix}-${formatDateStamp(date)}.${cleanExt}`
}

function stripControlChars(input: string): string {
  let result = ''
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i)
    result += code < 32 || code === 127 ? '-' : input[i]
  }
  return result
}

/**
 * Sanitizes a filename stem to remove path traversal (`..`), directory separators,
 * control characters, illegal OS filename characters, and Windows reserved device names.
 */
export function sanitizeFileStem(rawStem: string, fallbackStem: string = 'juntools-file'): string {
  // Take only the final path segment if directory separators were provided
  const baseSegment = rawStem.trim().split(/[/\\]+/).pop() ?? ''

  let cleaned = stripControlChars(baseSegment)
    // Neutralize path traversal sequences and illegal filesystem characters
    .replace(/\.{2,}/g, '-')
    .replace(/[<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .slice(0, 120)

  if (!cleaned) {
    cleaned = fallbackStem
  }

  if (WINDOWS_RESERVED_BASENAMES.test(cleaned)) {
    cleaned = `juntools-${cleaned}`
  }

  return cleaned
}

/**
 * Sanitizes a filename and ensures it ends with the given extension (e.g. `pdf`, `zip`, `jpg`).
 */
export function sanitizeFileNameWithExt(
  rawName: string,
  extension: string,
  fallbackBase: string = `juntools-${formatDateStamp()}`,
): string {
  const cleanExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin'
  const extPattern = new RegExp(`\\.${cleanExt}$`, 'i')
  const withoutExtension = rawName.trim().replace(extPattern, '')
  const fallbackStem = fallbackBase.replace(extPattern, '') || `juntools-${formatDateStamp()}`

  const safeStem = sanitizeFileStem(withoutExtension, fallbackStem)
  return `${safeStem}.${cleanExt}`
}

/**
 * Sanitizes a user-supplied filename to remove unsafe filesystem/path characters
 * and guarantees a clean `.pdf` extension.
 */
export function sanitizePdfFileName(
  rawName: string,
  fallback: string = getDefaultPdfFileName(),
): string {
  return sanitizeFileNameWithExt(rawName, 'pdf', fallback)
}

/**
 * Replaces the file extension on an existing filename cleanly (e.g. `photo.heic` -> `photo.jpg`).
 */
export function swapFileExtension(originalName: string, newExtension: string): string {
  const cleanExt = newExtension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin'
  const baseOnly = originalName.trim().split(/[/\\]+/).pop() ?? ''
  const stripped = baseOnly.replace(/\.[^.]+$/, '')
  return sanitizeFileNameWithExt(stripped || 'juntools-output', cleanExt)
}

/**
 * Triggers a browser file download from a Blob with an explicit filename and deferred URL cleanup.
 */
export function downloadGenericBlob(blob: Blob, safeFileName: string): void {
  const url = URL.createObjectURL(blob)

  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = safeFileName
  anchor.rel = 'noopener noreferrer'
  anchor.style.display = 'none'

  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)

  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 10_000)
}

/**
 * Triggers a browser download for a PDF Blob using a sanitized `.pdf` filename.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  downloadGenericBlob(blob, sanitizePdfFileName(fileName))
}

import { formatDateStamp } from './format'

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
 * Sanitizes a filename and ensures it ends with the given extension (e.g. `pdf`, `zip`, `jpg`).
 */
export function sanitizeFileNameWithExt(
  rawName: string,
  extension: string,
  fallbackBase: string = `juntools-${formatDateStamp()}`,
): string {
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase()
  const extPattern = new RegExp(`\\.${cleanExt}$`, 'i')
  const withoutExtension = rawName.trim().replace(extPattern, '')

  const cleaned = stripControlChars(withoutExtension)
    .replace(/[<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .slice(0, 120)

  if (!cleaned) {
    const safeFallback = fallbackBase.replace(extPattern, '')
    return `${safeFallback}.${cleanExt}`
  }

  return `${cleaned}.${cleanExt}`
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
  const cleanExt = newExtension.replace(/^\.+/, '').toLowerCase()
  const stripped = originalName.trim().replace(/\.[^.]+$/, '')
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
  anchor.rel = 'noopener'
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

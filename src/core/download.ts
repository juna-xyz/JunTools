import { formatDateStamp } from './format'

export function getDefaultPdfFileName(date: Date = new Date()): string {
  return `juntools-${formatDateStamp(date)}.pdf`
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
 * Sanitizes a user-supplied filename to remove unsafe filesystem/path characters
 * and guarantees a clean `.pdf` extension.
 */
export function sanitizePdfFileName(rawName: string, fallback: string = getDefaultPdfFileName()): string {
  const withoutExtension = rawName.trim().replace(/\.pdf$/i, '')

  const cleaned = stripControlChars(withoutExtension)
    // Strip illegal filename characters across Windows/macOS/Linux
    .replace(/[<>:"/\\|?*]+/g, '-')
    // Collapse whitespace & repeated dashes
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    // Prevent hidden dotfiles or trailing dots/spaces
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .slice(0, 120)

  if (!cleaned) {
    return fallback.toLowerCase().endsWith('.pdf') ? fallback : `${fallback}.pdf`
  }

  return `${cleaned}.pdf`
}

/**
 * Triggers a browser file download from a Blob and safely revokes the temporary object URL.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const safeName = sanitizePdfFileName(fileName)
  const url = URL.createObjectURL(blob)

  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = safeName
  anchor.rel = 'noopener'
  anchor.style.display = 'none'

  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)

  // Delay revocation slightly so mobile browsers finish handing off the blob stream
  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 10_000)
}

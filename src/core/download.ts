import { extractBaseName, sanitizeFilename, sanitizeFilenameBase } from './filename'

export function getDefaultPdfFileName(date: Date = new Date()): string {
  void date
  return 'juntools-pdf.pdf'
}

export function getDefaultStampedFileName(
  prefix: string,
  extension: string,
  date: Date = new Date(),
): string {
  void date
  return sanitizeFilename(prefix, extension, {
    fallbackBase: 'juntools-file',
  })
}

/**
 * Sanitizes a filename stem to normalize macOS Finder Unicode (NFD → NFC) and remove
 * path traversal (`..`), directory separators, control/invisible characters, illegal OS
 * & shell characters, and Windows reserved device names.
 */
export function sanitizeFileStem(rawStem: string, fallbackStem: string = 'juntools-file'): string {
  return sanitizeFilenameBase(rawStem, { fallbackBase: fallbackStem })
}

/**
 * Sanitizes a filename and ensures it ends with the given extension (e.g. `pdf`, `zip`, `jpg`).
 */
export function sanitizeFileNameWithExt(
  rawName: string,
  extension: string,
  fallbackBase: string = 'juntools-file',
): string {
  return sanitizeFilename(rawName, extension, { fallbackBase })
}

/**
 * Sanitizes a user-supplied filename to remove unsafe filesystem/path characters
 * and guarantees a clean `.pdf` extension.
 */
export function sanitizePdfFileName(
  rawName: string,
  fallback: string = getDefaultPdfFileName(),
): string {
  return sanitizeFilename(rawName, 'pdf', { fallbackBase: fallback })
}

/**
 * Replaces the file extension on an existing filename cleanly (e.g. `photo.heic` -> `photo.jpg`).
 */
export function swapFileExtension(originalName: string, newExtension: string): string {
  const base = extractBaseName(originalName)
  return sanitizeFilename(base, newExtension, { fallbackBase: 'juntools-output' })
}

/** Minimum safe delay before revoking Blob download URLs so iOS Safari never aborts downloads mid-transfer. */
export const DOWNLOAD_REVOKE_DELAY_MS = 30_000

/**
 * Triggers a browser file download from a Blob with an explicit filename and iOS-safe deferred URL cleanup (30s).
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
  }, DOWNLOAD_REVOKE_DELAY_MS)
}

/**
 * Triggers a browser download for a PDF Blob using a sanitized `.pdf` filename.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  downloadGenericBlob(blob, sanitizePdfFileName(fileName))
}

/** The only file types Chromium passes on to the share sheet (no .zip, .ps1, .sh or .mobileconfig). */
const CHROMIUM_SHAREABLE_NAME =
  /\.(?:avif|bmp|css|csv|flac|gif|html?|ico|jfif|jpe?g|m4[av]|mp[34]|mpe?g|og[agmv]|opus|pdf|png|svgz?|te?xt|tiff?|wav|web[amp]|xbm)$/i

/** The file to hand to the share sheet, or null when this browser cannot share it. */
function toShareableFile(blob: Blob, safeFileName: string): File | null {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' ||
    typeof File !== 'function'
  ) {
    return null
  }
  // Chromium's canShare() says yes to every type and only share() refuses it
  if (/\bChrom(?:e|ium)\//.test(navigator.userAgent) && !CHROMIUM_SHAREABLE_NAME.test(safeFileName)) {
    return null
  }

  try {
    const file = new File([blob], safeFileName, {
      type: blob.type || 'application/octet-stream',
    })
    return navigator.canShare({ files: [file] }) ? file : null
  } catch {
    return null
  }
}

/**
 * Checks whether the current browser supports sharing a specific file Blob via Web Share API Level 2
 * (`navigator.canShare({ files: [file] })`), e.g. iOS Safari & Android Chrome native Save/Share sheet.
 */
export function canShareBlobFile(blob: Blob, safeFileName: string): boolean {
  return toShareableFile(blob, safeFileName) !== null
}

export type ShareFileOutcome = 'shared' | 'cancelled' | 'unsupported'

/**
 * Invokes the native OS Share/Save sheet (`navigator.share({ files })`) for a generated Blob.
 * Gracefully handles user cancellation (`AbortError`) without surfacing errors.
 */
export async function shareBlobFile(
  blob: Blob,
  safeFileName: string,
  title?: string,
): Promise<ShareFileOutcome> {
  const file = toShareableFile(blob, safeFileName)
  if (!file) {
    return 'unsupported'
  }

  try {
    await navigator.share({
      files: [file],
      title: title || safeFileName,
    })
    return 'shared'
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled'
    }
    return 'unsupported'
  }
}

import { extractBaseName, sanitizeFilename } from './filename'

/**
 * Replaces the file extension on an existing filename cleanly (e.g. `photo.heic` -> `photo.jpg`).
 */
export function swapFileExtension(originalName: string, newExtension: string): string {
  return sanitizeFilename(extractBaseName(originalName), newExtension)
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
  if (/Chrom(?:e|ium)\//.test(navigator.userAgent) && !CHROMIUM_SHAREABLE_NAME.test(safeFileName)) {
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

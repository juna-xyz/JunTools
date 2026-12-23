let supported: boolean | null = null

/**
 * Safari decodes WebP but cannot encode it: `canvas.toBlob(…, 'image/webp')` silently returns a PNG.
 * Main thread only.
 */
export function canEncodeWebp(): boolean {
  if (supported === null) {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    supported = canvas.toDataURL('image/webp').startsWith('data:image/webp')
  }
  return supported
}

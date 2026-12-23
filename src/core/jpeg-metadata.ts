/** Segments that change how the picture looks: JFIF, ICC colour profile and Adobe colour transform. */
function isPictureSegment(marker: number, bytes: Uint8Array, start: number): boolean {
  if (marker === 0xe0 || marker === 0xee) return true
  if (marker === 0xe2) return String.fromCharCode(...bytes.subarray(start + 4, start + 15)) === 'ICC_PROFILE'
  return (marker < 0xe0 || marker > 0xef) && marker !== 0xfe
}

/**
 * Removes EXIF (GPS position, camera, date), XMP, comments and any second picture behind the first one,
 * without touching the compressed image. Returns null when the file is not laid out as expected.
 */
export function withoutJpegMetadata(bytes: Uint8Array): Uint8Array | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  const parts = [bytes.subarray(0, 2)]
  let pos = 2
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) return null
    const marker = bytes[pos + 1]
    if (marker === 0xff) {
      pos += 1
      continue
    }
    if (marker === 0xd9) break
    const end = pos + 2 + ((bytes[pos + 2] << 8) | bytes[pos + 3])
    if (end > bytes.length) return null
    if (isPictureSegment(marker, bytes, pos)) parts.push(bytes.subarray(pos, end))
    pos = end
    if (marker !== 0xda) continue
    // Compressed data runs up to the next real marker (FF00 and FFD0-FFD7 belong to the data)
    const dataStart = pos
    while (pos + 1 < bytes.length) {
      if (bytes[pos] === 0xff && bytes[pos + 1] !== 0 && (bytes[pos + 1] < 0xd0 || bytes[pos + 1] > 0xd7)) break
      pos += 1
    }
    if (pos + 1 >= bytes.length) pos = bytes.length
    parts.push(bytes.subarray(dataStart, pos))
  }
  parts.push(Uint8Array.of(0xff, 0xd9))
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/** Writes the print resolution into a JPEG made by a canvas, which always claims 72 or 96 DPI. */
export async function withJpegDpi(jpeg: Blob, dpi: number): Promise<Blob> {
  const bytes = new Uint8Array(await jpeg.arrayBuffer())
  const hasJfif = bytes[2] === 0xff && bytes[3] === 0xe0 && String.fromCharCode(...bytes.subarray(6, 10)) === 'JFIF'
  if (!hasJfif) return jpeg
  bytes.set([1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255], 13)
  return new Blob([bytes], { type: 'image/jpeg' })
}

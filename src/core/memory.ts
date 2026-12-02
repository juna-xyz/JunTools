import { assertSafeImageDimensions } from './limits'

/**
 * Tracks created `blob:` object URLs and ensures deterministic cleanup via `URL.revokeObjectURL`.
 */
export class ObjectUrlRegistry {
  private readonly urls = new Set<string>()

  create(blob: Blob): string {
    const url = URL.createObjectURL(blob)
    this.urls.add(url)
    return url
  }

  revoke(url: string | null | undefined): void {
    if (!url) return
    if (this.urls.has(url)) {
      URL.revokeObjectURL(url)
      this.urls.delete(url)
    }
  }

  revokeAll(): void {
    for (const url of this.urls) {
      URL.revokeObjectURL(url)
    }
    this.urls.clear()
  }

  get size(): number {
    return this.urls.size
  }
}

export interface ThumbnailResult {
  thumbnailUrl: string
  naturalWidth: number
  naturalHeight: number
}

const DEFAULT_THUMBNAIL_MAX_WIDTH = 320

function supportsAlphaChannel(mime: string): boolean {
  return (
    mime === 'image/png' ||
    mime === 'image/webp' ||
    mime === 'image/gif' ||
    mime === 'image/avif'
  )
}

async function canvasToThumbnailBlob(
  bitmap: ImageBitmap,
  targetWidth: number,
  targetHeight: number,
  sourceMime: string,
): Promise<Blob> {
  const preserveAlpha = supportsAlphaChannel(sourceMime)
  const preferredMime = preserveAlpha ? 'image/webp' : 'image/jpeg'
  const fallbackMime = preserveAlpha ? 'image/png' : 'image/jpeg'

  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(targetWidth, targetHeight)
    try {
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('Tidak dapat menginisialisasi konteks 2D OffscreenCanvas.')
      }
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight)

      try {
        return await canvas.convertToBlob({ type: preferredMime, quality: 0.78 })
      } catch {
        return await canvas.convertToBlob({ type: fallbackMime, quality: 0.8 })
      }
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Tidak dapat menginisialisasi konteks 2D Canvas.')
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight)

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, fallbackMime, 0.8)
    })
    if (!blob) {
      throw new Error('Gagal menghasilkan blob thumbnail.')
    }
    return blob
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

/**
 * Decodes an image with EXIF orientation applied, validates decodability,
 * renders a lightweight downscaled thumbnail (max width 320px) for DOM previews,
 * and immediately releases GPU/bitmap memory.
 */
export async function createDownscaledThumbnail(
  file: Blob,
  sourceMime: string,
  registry: ObjectUrlRegistry,
  maxWidth: number = DEFAULT_THUMBNAIL_MAX_WIDTH,
): Promise<ThumbnailResult> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('Gambar tidak dapat didekode. File kemungkinan terpotong atau korup.')
  }

  try {
    const naturalWidth = bitmap.width
    const naturalHeight = bitmap.height

    assertSafeImageDimensions(naturalWidth, naturalHeight)

    const scale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale))
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale))

    const thumbnailBlob = await canvasToThumbnailBlob(bitmap, targetWidth, targetHeight, sourceMime)
    const thumbnailUrl = registry.create(thumbnailBlob)

    return {
      thumbnailUrl,
      naturalWidth,
      naturalHeight,
    }
  } finally {
    bitmap.close()
  }
}

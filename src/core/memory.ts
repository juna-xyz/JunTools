import { createSafariSafeThumbnail, type SafariThumbnailResult } from './image-decoder'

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

export type ThumbnailResult = SafariThumbnailResult

const DEFAULT_THUMBNAIL_MAX_WIDTH = 320

/**
 * Decodes an image via the 3-layer Safari-safe pipeline (`safeCreateImageBitmap` →
 * `HTMLImageElement` + `<canvas>`), validates dimensions, renders a downscaled
 * thumbnail (max width 320px), and deterministically releases bitmap/URL/canvas memory.
 */
export async function createDownscaledThumbnail(
  file: Blob,
  sourceMime: string,
  registry: ObjectUrlRegistry,
  maxWidth: number = DEFAULT_THUMBNAIL_MAX_WIDTH,
  formatLabel?: string,
): Promise<ThumbnailResult> {
  return createSafariSafeThumbnail(file, sourceMime, registry, maxWidth, formatLabel)
}

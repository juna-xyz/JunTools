import { ImageDecodeError } from './bitmap-utils'
import { validateUniversalImageFile } from './file-validator'
import { decodeHeicSafariSafe, decodeImageSource, type DecodedImageHandle } from './image-decoder'
import { tr } from './locale'

export const IMAGE_INPUT_ACCEPT = 'image/*,.heic,.heif'

/**
 * Validates (magic bytes) and decodes any supported photo for canvas editing; HEIC goes through
 * the Safari-safe path. The caller must `dispose()` the handle.
 */
export async function decodeUserImageFile(file: File): Promise<DecodedImageHandle> {
  const validation = await validateUniversalImageFile(file)
  if (!validation.valid) {
    throw new ImageDecodeError('UNSUPPORTED_FORMAT', validation.reason)
  }
  const isHeic = validation.mimeType === 'image/heic'
  const source = isHeic ? await decodeHeicSafariSafe(file) : file
  return decodeImageSource(source, { isHeic, formatLabel: validation.formatLabel })
}

/** Copies a decoded image into a canvas (optionally rotated by 90° steps), capped at `maxEdge`. */
export function imageToCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  rotation: 0 | 90 | 180 | 270 = 0,
  maxEdge = 4096,
): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const swap = rotation === 90 || rotation === 270
  const canvas = document.createElement('canvas')
  canvas.width = swap ? h : w
  canvas.height = swap ? w : h
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new ImageDecodeError(
      'MEMORY_OR_RESOLUTION_LIMIT',
      tr(
        'Kanvas tidak tersedia, kemungkinan karena memori browser penuh. Muat ulang tab lalu coba lagi.',
        'No canvas is available, probably because browser memory is full. Reload the tab and try again.',
      ),
    )
  }
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.drawImage(source, -w / 2, -h / 2, w, h)
  return canvas
}

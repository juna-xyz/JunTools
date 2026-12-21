/** Crop state independent of resolution: zoom ≥ 1 and the crop centre as image fractions. */
export interface CropState {
  zoom: number
  cx: number
  cy: number
}

export const INITIAL_CROP: CropState = { zoom: 1, cx: 0.5, cy: 0.5 }
export const MAX_ZOOM = 6

/**
 * Largest `aspect` (w/h) rect that fits the image, shrunk by `zoom` and kept inside the image.
 * Works on any resolution of the same picture (preview or full size).
 */
export function cropRect(
  imageWidth: number,
  imageHeight: number,
  aspect: number,
  state: CropState,
): { sx: number; sy: number; sw: number; sh: number } {
  const fitW = imageWidth / imageHeight > aspect ? imageHeight * aspect : imageWidth
  const zoom = Math.min(MAX_ZOOM, Math.max(1, state.zoom))
  const sw = fitW / zoom
  const sh = sw / aspect
  const cx = Math.min(imageWidth - sw / 2, Math.max(sw / 2, state.cx * imageWidth))
  const cy = Math.min(imageHeight - sh / 2, Math.max(sh / 2, state.cy * imageHeight))
  return { sx: cx - sw / 2, sy: cy - sh / 2, sw, sh }
}

/** Re-expresses a (possibly out-of-bounds) state as the clamped one actually shown. */
export function clampCrop(imageWidth: number, imageHeight: number, aspect: number, state: CropState): CropState {
  const r = cropRect(imageWidth, imageHeight, aspect, state)
  return {
    zoom: Math.min(MAX_ZOOM, Math.max(1, state.zoom)),
    cx: (r.sx + r.sw / 2) / imageWidth,
    cy: (r.sy + r.sh / 2) / imageHeight,
  }
}

/** Renders the crop of `source` into a new canvas of exactly `width`×`height` pixels. */
export function renderCrop(
  source: HTMLCanvasElement,
  aspect: number,
  state: CropState,
  width: number,
  height: number,
): HTMLCanvasElement {
  const r = cropRect(source.width, source.height, aspect, state)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Kanvas tidak tersedia (memori browser penuh).')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, r.sx, r.sy, r.sw, r.sh, 0, 0, width, height)
  return canvas
}

import type { NormalizedRect } from '../../core/pdf-stamp'

export const MIN_STAMP_WIDTH = 0.05

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Height (page fraction) that keeps the stamp's own aspect ratio for a given width fraction. */
export function heightForWidth(width: number, pageAspect: number, imageAspect: number): number {
  return (width * pageAspect) / imageAspect
}

/** Keeps a rect inside the page while preserving the stamp aspect ratio. */
export function fitRect(rect: NormalizedRect, pageAspect: number, imageAspect: number): NormalizedRect {
  let width = clamp(rect.width, MIN_STAMP_WIDTH, 1)
  let height = heightForWidth(width, pageAspect, imageAspect)
  if (height > 1) {
    height = 1
    width = (imageAspect / pageAspect) * height
  }
  return {
    width,
    height,
    x: clamp(rect.x, 0, 1 - width),
    y: clamp(rect.y, 0, 1 - height),
  }
}

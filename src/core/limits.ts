import { getActiveLocale, tr } from './locale'

/**
 * Shared safety ceilings to prevent browser tab crashes from decompression bombs
 * (e.g., crafted 30,000×30,000 PNGs or giant poster PDFs at 3× render scale)
 * and iOS Safari's strict ~16.7 MP / 4096px canvas backing-store ceiling.
 */
export const MAX_IMAGE_EDGE = 16_384
export const MAX_IMAGE_PIXELS = 64_000_000 // 64 MP
export const MAX_PDF_RENDER_PIXELS = 36_000_000 // 36 MP per rendered PDF page canvas
export const MAX_PAGE_RANGE_SELECTION = 10_000
/** Pre-decode bomb ceiling read from file headers: generous enough for 200 MP phone photos (~880 MB RGBA). */
export const MAX_DECODE_EDGE = 32_768
export const MAX_DECODE_PIXELS = 220_000_000

/** Conservative canvas ceiling for iOS Safari / WebKit mobile (safely under WebKit's 16.7 MP limit). */
export const IOS_SAFE_CANVAS_EDGE = 4096
export const IOS_SAFE_CANVAS_PIXELS = 16_000_000 // 16 MP

/**
 * Detects iOS Safari / iPadOS WebKit environments (works on both main thread and Web Workers).
 */
export function isIosOrWebKitMobile(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/iPhone|iPad|iPod/i.test(ua)) return true
  // iPadOS 13+ reports Macintosh in UA with multi-touch support
  if (
    /Macintosh/i.test(ua) &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1
  ) {
    return true
  }
  return false
}

/**
 * Phone-class device, judged by the screen's shorter side rather than the window, so that memory
 * limits stay put when a phone is rotated or a desktop window is narrowed. Main thread only.
 */
export function isPhoneScreen(): boolean {
  if (typeof window === 'undefined') return false
  return Math.min(window.screen.width, window.screen.height) <= 767
}

export function assertSafeImageDimensions(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error(tr('Dimensi gambar tidak valid.', 'Invalid image dimensions.'))
  }
  if (width > MAX_IMAGE_EDGE || height > MAX_IMAGE_EDGE) {
    const maxEdge = MAX_IMAGE_EDGE.toLocaleString(getActiveLocale())
    throw new Error(
      tr(
        `Ukuran/resolusi gambar melebihi batas memori browser (${width}×${height} px, maks sisi ${maxEdge} px).`,
        `The image exceeds the browser memory limit (${width}×${height} px, max side ${maxEdge} px).`,
      ),
    )
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new Error(
      tr(
        `Ukuran/resolusi gambar melebihi batas memori browser (${width}×${height} px, maks 64 MP).`,
        `The image exceeds the browser memory limit (${width}×${height} px, max 64 MP).`,
      ),
    )
  }
}

/**
 * Proportionally clamps canvas target dimensions so WebKit / iOS Safari never hits
 * its strict canvas backing-store memory ceiling (~4096px / ~16.7 MP).
 */
export function clampCanvasDimensions(
  width: number,
  height: number,
  forceIosSafe: boolean = false,
): { width: number; height: number; wasClamped: boolean } {
  const applyIosLimit = forceIosSafe || isIosOrWebKitMobile()
  const maxEdge = applyIosLimit ? IOS_SAFE_CANVAS_EDGE : MAX_IMAGE_EDGE
  const maxPixels = applyIosLimit ? IOS_SAFE_CANVAS_PIXELS : MAX_IMAGE_PIXELS

  let scale = 1
  const longest = Math.max(width, height)
  if (longest > maxEdge) {
    scale = Math.min(scale, maxEdge / longest)
  }
  const area = width * height
  if (area * scale * scale > maxPixels) {
    scale = Math.min(scale, Math.sqrt(maxPixels / area))
  }

  if (scale >= 1) {
    return {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
      wasClamped: false,
    }
  }

  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
    wasClamped: true,
  }
}

/**
 * Clamps a PDF page render scale so the canvas stays inside `MAX_PDF_RENDER_PIXELS`, or inside
 * WebKit's stricter limit on iOS, where a larger canvas silently renders blank.
 */
export function clampPdfRenderScale(
  baseWidth: number,
  baseHeight: number,
  desiredScale: number,
): number {
  if (baseWidth <= 0 || baseHeight <= 0) return desiredScale
  const maxPixels = isIosOrWebKitMobile() ? IOS_SAFE_CANVAS_PIXELS : MAX_PDF_RENDER_PIXELS
  return Math.min(
    desiredScale,
    MAX_IMAGE_EDGE / Math.max(baseWidth, baseHeight),
    Math.sqrt(maxPixels / (baseWidth * baseHeight)),
  )
}

/**
 * Shared safety ceilings to prevent browser tab crashes from decompression bombs
 * (e.g., crafted 30,000×30,000 PNGs or giant poster PDFs at 3× render scale).
 */
export const MAX_IMAGE_EDGE = 16_384
export const MAX_IMAGE_PIXELS = 64_000_000 // 64 MP
export const MAX_PDF_RENDER_PIXELS = 36_000_000 // 36 MP per rendered PDF page canvas
export const MAX_PAGE_RANGE_SELECTION = 10_000

export function assertSafeImageDimensions(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Dimensi gambar tidak valid.')
  }
  if (width > MAX_IMAGE_EDGE || height > MAX_IMAGE_EDGE) {
    throw new Error(
      `Dimensi gambar terlalu ekstrem (${width}×${height} px, maks sisi ${MAX_IMAGE_EDGE.toLocaleString('id-ID')} px) untuk diproses aman di browser.`,
    )
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new Error(
      `Resolusi gambar terlalu besar (${width}×${height} px, maks 64 MP) untuk diproses aman di memori browser.`,
    )
  }
}

/**
 * Clamps a PDF page render scale so canvas allocation never exceeds `MAX_PDF_RENDER_PIXELS`.
 */
export function clampPdfRenderScale(
  baseWidth: number,
  baseHeight: number,
  desiredScale: number,
): number {
  if (baseWidth <= 0 || baseHeight <= 0) return desiredScale
  const targetPixels = baseWidth * desiredScale * (baseHeight * desiredScale)
  if (targetPixels <= MAX_PDF_RENDER_PIXELS) {
    return desiredScale
  }
  const safeScale = Math.sqrt(MAX_PDF_RENDER_PIXELS / (baseWidth * baseHeight))
  return Math.max(0.25, safeScale)
}

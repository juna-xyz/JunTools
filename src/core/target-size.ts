/**
 * Shared "fit under N bytes" search for lossy Canvas encoders (JPEG/WebP).
 *
 * Quality is searched first so the result stays as sharp as possible; only when even the
 * quality floor is still too big do the pixels shrink (encoded bytes scale roughly with area).
 * Environment-agnostic: the caller supplies `encode(scale, quality)`, so the same search runs
 * inside the image worker (OffscreenCanvas) and on the Safari main-thread fallback.
 */
export interface SizedEncodeResult {
  blob: Blob
  width: number
  height: number
}

export interface FitBytesOptions {
  targetBytes: number
  startQuality: number
  /** Lowest quality tried before pixels shrink instead (default 0.45). */
  minQuality?: number
  /** Lossless formats (PNG) skip the quality search and only shrink pixels. */
  lossless?: boolean
  isCancelled?: () => boolean
}

export interface FitBytesResult extends SizedEncodeResult {
  /** False when even the smallest attempt stayed above `targetBytes` (the smallest is returned). */
  metTarget: boolean
  quality: number
  scale: number
}

const QUALITY_SEARCH_STEPS = 5
const MAX_SCALE_ROUNDS = 5
const MIN_SCALE = 0.12

function clampUnit(value: number, min: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(min, value)) : 1
}

export class TargetSizeCancelledError extends Error {
  constructor() {
    super('Proses dibatalkan.')
    this.name = 'AbortError'
  }
}

export async function encodeToFitBytes(
  encode: (scale: number, quality: number) => Promise<SizedEncodeResult>,
  options: FitBytesOptions,
): Promise<FitBytesResult> {
  const target = Math.max(1024, Math.floor(options.targetBytes))
  const startQ = clampUnit(options.startQuality, 0.1)
  const minQ = Math.min(startQ, clampUnit(options.minQuality ?? 0.45, 0.1))
  const searchQuality = !options.lossless && minQ < startQ - 0.01

  let smallest: FitBytesResult | null = null
  const attempt = async (scale: number, quality: number): Promise<FitBytesResult> => {
    if (options.isCancelled?.()) throw new TargetSizeCancelledError()
    const out = await encode(scale, quality)
    const result: FitBytesResult = { ...out, metTarget: out.blob.size <= target, quality, scale }
    if (!smallest || out.blob.size < smallest.blob.size) smallest = result
    return result
  }

  let scale = 1
  for (let round = 0; round < MAX_SCALE_ROUNDS; round += 1) {
    const top = await attempt(scale, startQ)
    if (top.metTarget) return top

    let sizeAtFloor = top.blob.size
    if (searchQuality) {
      const floor = await attempt(scale, minQ)
      if (floor.metTarget) {
        // Highest quality in (minQ, startQ) that still fits at this pixel size
        let best = floor
        let lo = minQ
        let hi = startQ
        for (let i = 0; i < QUALITY_SEARCH_STEPS && hi - lo > 0.02; i += 1) {
          const mid = (lo + hi) / 2
          const probe = await attempt(scale, mid)
          if (probe.metTarget) {
            best = probe
            lo = mid
          } else {
            hi = mid
          }
        }
        return best
      }
      sizeAtFloor = floor.blob.size
    }

    const shrink = Math.min(0.9, Math.sqrt(target / Math.max(1, sizeAtFloor)) * 0.92)
    const nextScale = Math.max(MIN_SCALE, scale * shrink)
    if (nextScale >= scale - 0.001) break
    scale = nextScale
  }

  const fallback = smallest as FitBytesResult | null
  if (!fallback) throw new Error('Encoder tidak menghasilkan output.')
  return { ...fallback, metTarget: false }
}

/** Decimal KB (1 KB = 1000 B): stricter than 1024-based limits, so either portal definition passes. */
export function kbToBytes(kb: number): number {
  return Math.max(1, Math.round(kb * 1000))
}

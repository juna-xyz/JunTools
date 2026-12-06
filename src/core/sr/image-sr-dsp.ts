import type { ImageSrLevelId } from './image-sr-types'

/**
 * Pure-TypeScript (zero-DOM) real pixel-level Super Resolution DSP pipeline
 * shared between the dedicated `image-sr.worker` and the main-thread Safari fallback.
 *
 * Implements 3 distinct, non-mocked image enhancement pipelines:
 * - Level 1 (`l1-fast`): Separable Lanczos-3 resampling + luminance-weighted Unsharp Mask.
 * - Level 2 (`l2-balanced`): Anti-ringing Lanczos-3 (4-tap local extrema clamping) +
 *   FidelityFX-style Contrast-Adaptive Sharpening (CAS).
 * - Level 3 (`l3-ultra`): Edge-preserving 3×3 Bilateral Pre-Denoise + Progressive 2-pass
 *   Anti-Ringing Lanczos-3 (with intermediate micro-CAS) + final luminance-guided CAS.
 */

export interface ImageSrDspOptions {
  level: ImageSrLevelId
  targetWidth: number
  targetHeight: number
}

export interface ImageSrDspCallbacks {
  onProgress?: (percent: number, stageLabel: string) => void
  isCancelled?: () => boolean
}

interface ResampleTapTable {
  srcStart: Int32Array
  tapCount: Int32Array
  clampStart: Int32Array
  clampCount: Int32Array
  weights: Float32Array
  maxTaps: number
}

const LANCZOS_A = 3
const Q4_SCALE = 16

function sinc(x: number): number {
  if (Math.abs(x) < 1e-6) return 1
  const px = Math.PI * x
  return Math.sin(px) / px
}

function lanczos3(x: number): number {
  const ax = Math.abs(x)
  if (ax >= LANCZOS_A) return 0
  return sinc(ax) * sinc(ax / LANCZOS_A)
}

function buildLanczosPlan(srcLen: number, dstLen: number): ResampleTapTable {
  const ratio = srcLen / dstLen
  const kernelScale = dstLen < srcLen ? dstLen / srcLen : 1
  const support = LANCZOS_A / kernelScale
  const maxTaps = Math.ceil(support * 2) + 2

  const srcStart = new Int32Array(dstLen)
  const tapCount = new Int32Array(dstLen)
  const clampStart = new Int32Array(dstLen)
  const clampCount = new Int32Array(dstLen)
  const weights = new Float32Array(dstLen * maxTaps)

  for (let dst = 0; dst < dstLen; dst += 1) {
    const center = (dst + 0.5) * ratio - 0.5
    const start = Math.min(srcLen - 1, Math.max(0, Math.ceil(center - support)))
    const end = Math.min(srcLen - 1, Math.floor(center + support))
    const count = Math.max(1, end - start + 1)

    srcStart[dst] = start
    tapCount[dst] = count

    // Central 4-tap window around `center` for anti-ringing bounds
    const cFloor = Math.floor(center)
    const cStart = Math.min(srcLen - 1, Math.max(0, cFloor - 1))
    const cEnd = Math.min(srcLen - 1, cFloor + 2)
    clampStart[dst] = cStart
    clampCount[dst] = Math.max(1, cEnd - cStart + 1)

    const baseOffset = dst * maxTaps
    let sum = 0
    for (let k = 0; k < count; k += 1) {
      const s = start + k
      const w = lanczos3((s - center) * kernelScale)
      weights[baseOffset + k] = w
      sum += w
    }

    if (Math.abs(sum) > 1e-8) {
      const invSum = 1 / sum
      for (let k = 0; k < count; k += 1) {
        weights[baseOffset + k] *= invSum
      }
    } else {
      weights[baseOffset] = 1
      tapCount[dst] = 1
    }
  }

  return { srcStart, tapCount, clampStart, clampCount, weights, maxTaps }
}

function hasTransparency(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 255) return true
  }
  return false
}

function premultiplyAlpha(src: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length)
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3]
    if (a === 255) {
      out[i] = src[i]
      out[i + 1] = src[i + 1]
      out[i + 2] = src[i + 2]
      out[i + 3] = 255
    } else if (a === 0) {
      out[i] = 0
      out[i + 1] = 0
      out[i + 2] = 0
      out[i + 3] = 0
    } else {
      const factor = a / 255
      out[i] = Math.round(src[i] * factor)
      out[i + 1] = Math.round(src[i + 1] * factor)
      out[i + 2] = Math.round(src[i + 2] * factor)
      out[i + 3] = a
    }
  }
  return out
}

function unpremultiplyInPlace(rgba: Uint8ClampedArray): void {
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3]
    if (a > 0 && a < 255) {
      const inv = 255 / a
      rgba[i] = Math.min(255, Math.round(rgba[i] * inv))
      rgba[i + 1] = Math.min(255, Math.round(rgba[i + 1] * inv))
      rgba[i + 2] = Math.min(255, Math.round(rgba[i + 2] * inv))
    } else if (a === 0) {
      rgba[i] = 0
      rgba[i + 1] = 0
      rgba[i + 2] = 0
    }
  }
}

/**
 * Edge-preserving 3×3 bilateral pre-denoise filter using luminance-range weighting.
 * Reduces compression blocking & sensor noise before 3×–4× magnification while keeping crisp edges intact.
 */
function bilateralDenoise3x3(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  sigmaRange: number,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): Uint8ClampedArray | null {
  const out = new Uint8ClampedArray(src.length)
  const rangeLut = new Float32Array(256)
  const twoSigmaSq = 2 * sigmaRange * sigmaRange
  for (let d = 0; d < 256; d += 1) {
    rangeLut[d] = Math.exp(-(d * d) / twoSigmaSq)
  }

  // Compute integer luma row buffer once for fast range lookup
  const luma = new Uint8Array(width * height)
  for (let i = 0, p = 0; i < src.length; i += 4, p += 1) {
    luma[p] = (src[i] * 77 + src[i + 1] * 150 + src[i + 2] * 29) >> 8
  }

  // 3×3 spatial Gaussian weights (sigmaS ≈ 1.0)
  const SPATIAL = [1, 2, 1, 2, 4, 2, 1, 2, 1] as const

  for (let y = 0; y < height; y += 1) {
    if ((y & 31) === 0) {
      if (isCancelled?.()) return null
      onProgress?.(y / height)
    }

    const y0 = y > 0 ? y - 1 : 0
    const y2 = y + 1 < height ? y + 1 : height - 1
    const ys = [y0, y, y2] as const

    for (let x = 0; x < width; x += 1) {
      const centerIdx = y * width + x
      const centerLuma = luma[centerIdx]
      const x0 = x > 0 ? x - 1 : 0
      const x2 = x + 1 < width ? x + 1 : width - 1
      const xs = [x0, x, x2] as const

      let sumR = 0
      let sumG = 0
      let sumB = 0
      let sumW = 0

      let k = 0
      for (let ky = 0; ky < 3; ky += 1) {
        const rowOffset = ys[ky] * width
        for (let kx = 0; kx < 3; kx += 1) {
          const nIdx = rowOffset + xs[kx]
          const diff = Math.abs(luma[nIdx] - centerLuma)
          const w = SPATIAL[k] * rangeLut[diff]
          const nByte = nIdx * 4
          sumR += src[nByte] * w
          sumG += src[nByte + 1] * w
          sumB += src[nByte + 2] * w
          sumW += w
          k += 1
        }
      }

      const dstByte = centerIdx * 4
      const invW = sumW > 0 ? 1 / sumW : 1
      out[dstByte] = Math.round(sumR * invW)
      out[dstByte + 1] = Math.round(sumG * invW)
      out[dstByte + 2] = Math.round(sumB * invW)
      out[dstByte + 3] = src[dstByte + 3]
    }
  }

  onProgress?.(1)
  return out
}

/**
 * Separable Lanczos-3 resampler using Q4 `Int16Array` horizontal intermediate storage
 * (halving memory usage vs Float32Array) with optional local 4-tap anti-ringing clamping.
 */
function resampleLanczos3(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  antiRinging: boolean,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): Uint8ClampedArray | null {
  const planX = buildLanczosPlan(srcW, dstW)
  const planY = buildLanczosPlan(srcH, dstH)

  // Horizontal pass: srcW × srcH → dstW × srcH stored as Q4 Int16Array
  const horiz = new Int16Array(dstW * srcH * 4)

  for (let y = 0; y < srcH; y += 1) {
    if ((y & 31) === 0) {
      if (isCancelled?.()) return null
      onProgress?.((y / srcH) * 0.45)
    }

    const srcRowBase = y * srcW * 4
    const horizRowBase = y * dstW * 4

    for (let dx = 0; dx < dstW; dx += 1) {
      const start = planX.srcStart[dx]
      const count = planX.tapCount[dx]
      const wBase = dx * planX.maxTaps

      let r = 0
      let g = 0
      let b = 0
      let a = 0

      for (let k = 0; k < count; k += 1) {
        const w = planX.weights[wBase + k]
        const sByte = srcRowBase + (start + k) * 4
        r += src[sByte] * w
        g += src[sByte + 1] * w
        b += src[sByte + 2] * w
        a += src[sByte + 3] * w
      }

      if (antiRinging) {
        const cStart = planX.clampStart[dx]
        const cCount = planX.clampCount[dx]
        let minR = 255
        let maxR = 0
        let minG = 255
        let maxG = 0
        let minB = 255
        let maxB = 0
        let minA = 255
        let maxA = 0

        for (let k = 0; k < cCount; k += 1) {
          const sByte = srcRowBase + (cStart + k) * 4
          const sr = src[sByte]
          const sg = src[sByte + 1]
          const sb = src[sByte + 2]
          const sa = src[sByte + 3]
          if (sr < minR) minR = sr
          if (sr > maxR) maxR = sr
          if (sg < minG) minG = sg
          if (sg > maxG) maxG = sg
          if (sb < minB) minB = sb
          if (sb > maxB) maxB = sb
          if (sa < minA) minA = sa
          if (sa > maxA) maxA = sa
        }

        r = Math.min(maxR, Math.max(minR, r))
        g = Math.min(maxG, Math.max(minG, g))
        b = Math.min(maxB, Math.max(minB, b))
        a = Math.min(maxA, Math.max(minA, a))
      }

      const hByte = horizRowBase + dx * 4
      horiz[hByte] = Math.round(r * Q4_SCALE)
      horiz[hByte + 1] = Math.round(g * Q4_SCALE)
      horiz[hByte + 2] = Math.round(b * Q4_SCALE)
      horiz[hByte + 3] = Math.round(a * Q4_SCALE)
    }
  }

  // Vertical pass: dstW × srcH (Q4) → dstW × dstH (Uint8ClampedArray)
  const dst = new Uint8ClampedArray(dstW * dstH * 4)
  const horizRowStride = dstW * 4
  const invQ4 = 1 / Q4_SCALE

  for (let dy = 0; dy < dstH; dy += 1) {
    if ((dy & 31) === 0) {
      if (isCancelled?.()) return null
      onProgress?.(0.45 + (dy / dstH) * 0.55)
    }

    const startY = planY.srcStart[dy]
    const countY = planY.tapCount[dy]
    const wBase = dy * planY.maxTaps
    const cStartY = planY.clampStart[dy]
    const cCountY = planY.clampCount[dy]
    const dstRowBase = dy * dstW * 4

    for (let dx = 0; dx < dstW; dx += 1) {
      const colOffset = dx * 4
      let r = 0
      let g = 0
      let b = 0
      let a = 0

      for (let k = 0; k < countY; k += 1) {
        const w = planY.weights[wBase + k]
        const hIdx = (startY + k) * horizRowStride + colOffset
        r += horiz[hIdx] * w
        g += horiz[hIdx + 1] * w
        b += horiz[hIdx + 2] * w
        a += horiz[hIdx + 3] * w
      }

      if (antiRinging) {
        let minR = 32767
        let maxR = -32768
        let minG = 32767
        let maxG = -32768
        let minB = 32767
        let maxB = -32768
        let minA = 32767
        let maxA = -32768

        for (let k = 0; k < cCountY; k += 1) {
          const hIdx = (cStartY + k) * horizRowStride + colOffset
          const hr = horiz[hIdx]
          const hg = horiz[hIdx + 1]
          const hb = horiz[hIdx + 2]
          const ha = horiz[hIdx + 3]
          if (hr < minR) minR = hr
          if (hr > maxR) maxR = hr
          if (hg < minG) minG = hg
          if (hg > maxG) maxG = hg
          if (hb < minB) minB = hb
          if (hb > maxB) maxB = hb
          if (ha < minA) minA = ha
          if (ha > maxA) maxA = ha
        }

        r = Math.min(maxR, Math.max(minR, r))
        g = Math.min(maxG, Math.max(minG, g))
        b = Math.min(maxB, Math.max(minB, b))
        a = Math.min(maxA, Math.max(minA, a))
      }

      const dByte = dstRowBase + colOffset
      dst[dByte] = Math.round(r * invQ4)
      dst[dByte + 1] = Math.round(g * invQ4)
      dst[dByte + 2] = Math.round(b * invQ4)
      dst[dByte + 3] = Math.round(a * invQ4)
    }
  }

  onProgress?.(1)
  return dst
}

export interface EdgeAwareMicroDetailOptions {
  casStrength: number
  deblurAmount: number
  noiseFloor: number
  maxOvershoot: number
}

/**
 * Edge-aware deblur & micro-detail enhancement in luminance space using a rolling 5-row buffer
 * (zero full-image copy). Combines FidelityFX-style headroom CAS, smoothstep noise-gated
 * multi-scale detail recovery, and strict local min/max anti-halo clamping.
 */
export function applyEdgeAwareMicroDetailInPlace(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: EdgeAwareMicroDetailOptions,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): boolean {
  if (width < 3 || height < 3) {
    onProgress?.(1)
    return true
  }

  const { casStrength, deblurAmount, noiseFloor, maxOvershoot } = options
  const peak = -(0.125 + 0.08 * Math.min(1, Math.max(0, casStrength)))
  const floorSpan = Math.max(1e-5, noiseFloor * 1.5)

  const readLumaRow = (y: number, dest: Float32Array) => {
    const base = y * width * 4
    for (let x = 0; x < width; x += 1) {
      const i = base + x * 4
      dest[x] = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255
    }
  }

  let rM2 = new Float32Array(width)
  let rM1 = new Float32Array(width)
  let r0 = new Float32Array(width)
  let rP1 = new Float32Array(width)
  let rP2 = new Float32Array(width)

  readLumaRow(0, r0)
  rM1.set(r0)
  rM2.set(r0)
  readLumaRow(height > 1 ? 1 : 0, rP1)
  readLumaRow(height > 2 ? 2 : height > 1 ? 1 : 0, rP2)

  for (let y = 0; y < height; y += 1) {
    if ((y & 63) === 0) {
      if (isCancelled?.()) return false
      onProgress?.(y / height)
    }

    const rowByteBase = y * width * 4
    for (let x = 0; x < width; x += 1) {
      const xm = x > 0 ? x - 1 : 0
      const xp = x + 1 < width ? x + 1 : width - 1
      const xm2 = x > 1 ? x - 2 : 0
      const xp2 = x + 2 < width ? x + 2 : width - 1

      const a = rM1[xm]
      const b = rM1[x]
      const c = rM1[xp]
      const d = r0[xm]
      const e = r0[x]
      const f = r0[xp]
      const g = rP1[xm]
      const h = rP1[x]
      const iC = rP1[xp]

      const crossMin = Math.min(b, d, e, f, h)
      const crossMax = Math.max(b, d, e, f, h)
      const localMin3 = Math.min(crossMin, a, c, g, iC)
      const localMax3 = Math.max(crossMax, a, c, g, iC)

      const minG = (crossMin + localMin3) * 0.5
      const maxG = (crossMax + localMax3) * 0.5
      const headroom = Math.min(minG, 1 - maxG)
      const amp = maxG > 1e-5 ? Math.min(1, Math.max(0, headroom / maxG)) : 0
      const w = Math.sqrt(amp) * peak
      const denom = 1 + 4 * w
      const casLuma = denom > 1e-4 ? (w * (b + d + f + h) + e) / denom : e

      const blur3 = (a + 2 * b + c + 2 * d + 4 * e + 2 * f + g + 2 * h + iC) * 0.0625
      const blur5 =
        (rM2[xm2] +
          4 * rM2[xm] +
          6 * rM2[x] +
          4 * rM2[xp] +
          rM2[xp2] +
          4 * (rM1[xm2] + 4 * a + 6 * b + 4 * c + rM1[xp2]) +
          6 * (r0[xm2] + 4 * d + 6 * e + 4 * f + r0[xp2]) +
          4 * (rP1[xm2] + 4 * g + 6 * h + 4 * iC + rP1[xp2]) +
          (rP2[xm2] + 4 * rP2[xm] + 6 * rP2[x] + 4 * rP2[xp] + rP2[xp2])) *
        (1 / 256)

      const fineDetail = e - blur3
      const midDetail = blur3 - blur5
      const combinedDetail = fineDetail * 0.65 + midDetail * 0.35
      const absD = Math.abs(combinedDetail)
      const normT = Math.min(1, Math.max(0, (absD - noiseFloor) / floorSpan))
      const gate = normT * normT * (3 - 2 * normT)

      const targetLuma = casLuma + combinedDetail * gate * deblurAmount
      const minBound = Math.max(0, localMin3 - maxOvershoot)
      const maxBound = Math.min(1, localMax3 + maxOvershoot)
      const finalLuma = Math.min(maxBound, Math.max(minBound, targetLuma))

      const delta = (finalLuma - e) * 255
      const byteIdx = rowByteBase + x * 4
      rgba[byteIdx] = Math.round(rgba[byteIdx] + delta)
      rgba[byteIdx + 1] = Math.round(rgba[byteIdx + 1] + delta)
      rgba[byteIdx + 2] = Math.round(rgba[byteIdx + 2] + delta)
    }

    const recycled = rM2
    rM2 = rM1
    rM1 = r0
    r0 = rP1
    rP1 = rP2
    rP2 = recycled
    readLumaRow(Math.min(height - 1, y + 3), rP2)
  }

  onProgress?.(1)
  return true
}

/**
 * FidelityFX-style Contrast-Adaptive Sharpening (CAS) in luminance space with rolling 3-row buffer.
 * High-contrast edges receive gentler sharpening to avoid halo clipping while mid-contrast textures gain crisp detail.
 */
function applyCasInPlace(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number,
  microContrast: number,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): boolean {
  const rowPrev = new Float32Array(width)
  const rowCurr = new Float32Array(width)
  const rowNext = new Float32Array(width)

  const readLumaRow = (y: number, dest: Float32Array) => {
    const base = y * width * 4
    for (let x = 0; x < width; x += 1) {
      const i = base + x * 4
      dest[x] = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255
    }
  }

  readLumaRow(0, rowCurr)
  rowPrev.set(rowCurr)
  readLumaRow(height > 1 ? 1 : 0, rowNext)

  const peak = -(0.125 + 0.08 * Math.min(1, Math.max(0, strength)))

  for (let y = 0; y < height; y += 1) {
    if ((y & 63) === 0) {
      if (isCancelled?.()) return false
      onProgress?.(y / height)
    }

    const rowByteBase = y * width * 4
    for (let x = 0; x < width; x += 1) {
      const xm = x > 0 ? x - 1 : 0
      const xp = x + 1 < width ? x + 1 : width - 1

      const b = rowPrev[x]
      const d = rowCurr[xm]
      const e = rowCurr[x]
      const f = rowCurr[xp]
      const h = rowNext[x]

      // 5-tap cross + diagonal bounds for smooth contrast detection
      let minG = Math.min(b, d, e, f, h)
      let maxG = Math.max(b, d, e, f, h)
      const a = rowPrev[xm]
      const c = rowPrev[xp]
      const g = rowNext[xm]
      const iCorner = rowNext[xp]
      minG = (minG + Math.min(minG, a, c, g, iCorner)) * 0.5
      maxG = (maxG + Math.max(maxG, a, c, g, iCorner)) * 0.5

      const headroom = Math.min(minG, 1 - maxG)
      const amp = maxG > 1e-5 ? Math.min(1, Math.max(0, headroom / maxG)) : 0
      const w = Math.sqrt(amp) * peak
      const denom = 1 + 4 * w
      const sharpened = denom > 1e-4 ? (w * (b + d + f + h) + e) / denom : e

      // Optional subtle micro-contrast S-curve around local mean
      const localMean = (b + d + e + f + h) * 0.2
      const boosted = sharpened + (e - localMean) * microContrast

      const delta = (boosted - e) * 255
      const byteIdx = rowByteBase + x * 4
      rgba[byteIdx] = Math.round(rgba[byteIdx] + delta)
      rgba[byteIdx + 1] = Math.round(rgba[byteIdx + 1] + delta)
      rgba[byteIdx + 2] = Math.round(rgba[byteIdx + 2] + delta)
    }

    rowPrev.set(rowCurr)
    rowCurr.set(rowNext)
    if (y + 2 < height) {
      readLumaRow(y + 2, rowNext)
    }
  }

  onProgress?.(1)
  return true
}

/**
 * Executes the selected 3-level Super Resolution pixel pipeline synchronously with periodic
 * cancellation & progress callbacks. Returns `null` immediately if cancelled.
 */
export function upscaleImagePixels(
  srcRgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  options: ImageSrDspOptions,
  callbacks: ImageSrDspCallbacks = {},
): Uint8ClampedArray | null {
  const { level, targetWidth, targetHeight } = options
  const { onProgress, isCancelled } = callbacks

  if (isCancelled?.()) return null

  const transparent = hasTransparency(srcRgba)
  const workingInput = transparent ? premultiplyAlpha(srcRgba) : srcRgba

  if (level === 'l1-fast') {
    onProgress?.(5, 'Resampling Lanczos-3 (Level 1)…')
    const upscaled = resampleLanczos3(
      workingInput,
      srcW,
      srcH,
      targetWidth,
      targetHeight,
      false,
      (f) => onProgress?.(5 + Math.round(f * 75), 'Resampling Lanczos-3 (Level 1)…'),
      isCancelled,
    )
    if (!upscaled) return null

    onProgress?.(82, 'Penajaman detail adaptif…')
    const ok = applyEdgeAwareMicroDetailInPlace(
      upscaled,
      targetWidth,
      targetHeight,
      {
        casStrength: 0.3,
        deblurAmount: 0.14,
        noiseFloor: 0.014,
        maxOvershoot: 0.018,
      },
      (f) => onProgress?.(82 + Math.round(f * 15), 'Penajaman detail adaptif…'),
      isCancelled,
    )
    if (!ok) return null

    if (transparent) unpremultiplyInPlace(upscaled)
    onProgress?.(98, 'Menyiapkan hasil gambar…')
    return upscaled
  }

  if (level === 'l2-balanced') {
    onProgress?.(5, 'Anti-Ringing Lanczos-3 (Level 2)…')
    const upscaled = resampleLanczos3(
      workingInput,
      srcW,
      srcH,
      targetWidth,
      targetHeight,
      true,
      (f) => onProgress?.(5 + Math.round(f * 70), 'Anti-Ringing Lanczos-3 (Level 2)…'),
      isCancelled,
    )
    if (!upscaled) return null

    onProgress?.(76, 'Contrast-Adaptive Sharpening (CAS)…')
    const ok = applyCasInPlace(
      upscaled,
      targetWidth,
      targetHeight,
      0.58,
      0.06,
      (f) => onProgress?.(76 + Math.round(f * 21), 'Contrast-Adaptive Sharpening (CAS)…'),
      isCancelled,
    )
    if (!ok) return null

    if (transparent) unpremultiplyInPlace(upscaled)
    onProgress?.(98, 'Menyiapkan hasil gambar…')
    return upscaled
  }

  // Level 3: Bilateral 3x3 Pre-Denoise -> Progressive 2-Pass Anti-Ringing Lanczos-3 -> Final CAS
  onProgress?.(3, 'Bilateral pre-denoise tepi-terjaga…')
  const denoised = bilateralDenoise3x3(
    workingInput,
    srcW,
    srcH,
    18,
    (f) => onProgress?.(3 + Math.round(f * 17), 'Bilateral pre-denoise tepi-terjaga…'),
    isCancelled,
  )
  if (!denoised) return null

  // Compute geometric-mean intermediate dimensions for progressive 2-pass magnification
  const midW = Math.max(srcW, Math.round(Math.sqrt(srcW * targetWidth)))
  const midH = Math.max(srcH, Math.round(Math.sqrt(srcH * targetHeight)))
  const useTwoPass = midW > srcW && midW < targetWidth && midH > srcH && midH < targetHeight

  let stageBuffer: Uint8ClampedArray
  if (useTwoPass) {
    onProgress?.(21, 'Lanczos-3 Anti-Ringing Pass 1/2…')
    const pass1 = resampleLanczos3(
      denoised,
      srcW,
      srcH,
      midW,
      midH,
      true,
      (f) => onProgress?.(21 + Math.round(f * 26), 'Lanczos-3 Anti-Ringing Pass 1/2…'),
      isCancelled,
    )
    if (!pass1) return null

    const midCasOk = applyCasInPlace(pass1, midW, midH, 0.28, 0.03, undefined, isCancelled)
    if (!midCasOk) return null

    onProgress?.(50, 'Lanczos-3 Anti-Ringing Pass 2/2…')
    const pass2 = resampleLanczos3(
      pass1,
      midW,
      midH,
      targetWidth,
      targetHeight,
      true,
      (f) => onProgress?.(50 + Math.round(f * 30), 'Lanczos-3 Anti-Ringing Pass 2/2…'),
      isCancelled,
    )
    if (!pass2) return null
    stageBuffer = pass2
  } else {
    onProgress?.(22, 'Anti-Ringing Lanczos-3 Resolusi Tinggi…')
    const singlePass = resampleLanczos3(
      denoised,
      srcW,
      srcH,
      targetWidth,
      targetHeight,
      true,
      (f) => onProgress?.(22 + Math.round(f * 58), 'Anti-Ringing Lanczos-3 Resolusi Tinggi…'),
      isCancelled,
    )
    if (!singlePass) return null
    stageBuffer = singlePass
  }

  onProgress?.(81, 'Final Contrast-Adaptive Sharpening (CAS)…')
  const casOk = applyCasInPlace(
    stageBuffer,
    targetWidth,
    targetHeight,
    0.78,
    0.09,
    (f) => onProgress?.(81 + Math.round(f * 16), 'Final Contrast-Adaptive Sharpening (CAS)…'),
    isCancelled,
  )
  if (!casOk) return null

  if (transparent) unpremultiplyInPlace(stageBuffer)
  onProgress?.(98, 'Menyiapkan hasil gambar…')
  return stageBuffer
}

/**
 * Pure separable Lanczos-3 RGBA resizer with alpha premultiplication handling.
 * Used after neural SR inference when aligning native 3x/4x model output to a target dimension
 * or scaling an alpha mask without sharpening artifacts.
 */
export function resizeRgbaLanczos3(
  srcRgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8ClampedArray {
  if (srcW === dstW && srcH === dstH) {
    return new Uint8ClampedArray(srcRgba)
  }
  const transparent = hasTransparency(srcRgba)
  const workingInput = transparent ? premultiplyAlpha(srcRgba) : srcRgba
  const resized = resampleLanczos3(workingInput, srcW, srcH, dstW, dstH, true)
  if (!resized) {
    return new Uint8ClampedArray(srcRgba)
  }
  if (transparent) {
    unpremultiplyInPlace(resized)
  }
  return resized
}

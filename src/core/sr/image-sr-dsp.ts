import type { ImageSrLevelId } from './image-sr-types'

/**
 * Pure-TypeScript (zero-DOM) real pixel-level Super Resolution DSP & frequency-detail pipeline
 * shared between `image-sr.worker`, the main-thread Safari fallback, and `ai-sr-engine`.
 *
 * Implements 3 distinct, non-mocked enhancement tiers:
 * - Level 1 (`l1-fast`): Fast separable 4-tap Catmull-Rom cubic (`resampleFastBicubic`) +
 *   lightweight 3-row luminance CAS (`applyCasInPlace`).
 * - Level 2 (`l2-balanced`): Edge-preserving 3×3 bilateral pre-denoise + anti-ringing Lanczos-3 +
 *   balanced edge-aware micro-detail.
 * - Level 3 (`l3-ultra`): Edge-preserving pre-denoise + progressive anti-ringing Lanczos-3 +
 *   edge-gradient-damped frequency-separated detail restoration anchored to Lanczos-3 reference.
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
export function bilateralDenoise3x3(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  sigmaRange: number,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): Uint8ClampedArray | null {
  const pixelCount = width * height
  if (width <= 0 || height <= 0 || src.length < pixelCount * 4) {
    onProgress?.(1)
    return new Uint8ClampedArray(src)
  }

  const out = new Uint8ClampedArray(src.length)
  const safeSigma = Math.max(0.5, sigmaRange)
  const rangeLut = new Float32Array(256)
  const twoSigmaSq = 2 * safeSigma * safeSigma
  for (let d = 0; d < 256; d += 1) {
    rangeLut[d] = Math.exp(-(d * d) / twoSigmaSq)
  }

  // Compute integer luma buffer once for fast range lookup
  const luma = new Uint8Array(pixelCount)
  for (let i = 0, p = 0; p < pixelCount; i += 4, p += 1) {
    luma[p] = (src[i] * 77 + src[i + 1] * 150 + src[i + 2] * 29) >> 8
  }

  for (let y = 0; y < height; y += 1) {
    if ((y & 31) === 0) {
      if (isCancelled?.()) return null
      onProgress?.(y / height)
    }

    const rowM = (y > 0 ? y - 1 : 0) * width
    const row0 = y * width
    const rowP = (y + 1 < height ? y + 1 : height - 1) * width

    for (let x = 0; x < width; x += 1) {
      const centerIdx = row0 + x
      const centerLuma = luma[centerIdx]
      const x0 = x > 0 ? x - 1 : 0
      const x2 = x + 1 < width ? x + 1 : width - 1

      const n00 = rowM + x0
      const n01 = rowM + x
      const n02 = rowM + x2
      const n10 = row0 + x0
      const n12 = row0 + x2
      const n20 = rowP + x0
      const n21 = rowP + x
      const n22 = rowP + x2

      const w00 = rangeLut[Math.abs(luma[n00] - centerLuma)]
      const w01 = 2 * rangeLut[Math.abs(luma[n01] - centerLuma)]
      const w02 = rangeLut[Math.abs(luma[n02] - centerLuma)]
      const w10 = 2 * rangeLut[Math.abs(luma[n10] - centerLuma)]
      const w11 = 4
      const w12 = 2 * rangeLut[Math.abs(luma[n12] - centerLuma)]
      const w20 = rangeLut[Math.abs(luma[n20] - centerLuma)]
      const w21 = 2 * rangeLut[Math.abs(luma[n21] - centerLuma)]
      const w22 = rangeLut[Math.abs(luma[n22] - centerLuma)]

      const b00 = n00 * 4
      const b01 = n01 * 4
      const b02 = n02 * 4
      const b10 = n10 * 4
      const b11 = centerIdx * 4
      const b12 = n12 * 4
      const b20 = n20 * 4
      const b21 = n21 * 4
      const b22 = n22 * 4

      const sumR =
        src[b00] * w00 +
        src[b01] * w01 +
        src[b02] * w02 +
        src[b10] * w10 +
        src[b11] * w11 +
        src[b12] * w12 +
        src[b20] * w20 +
        src[b21] * w21 +
        src[b22] * w22

      const sumG =
        src[b00 + 1] * w00 +
        src[b01 + 1] * w01 +
        src[b02 + 1] * w02 +
        src[b10 + 1] * w10 +
        src[b11 + 1] * w11 +
        src[b12 + 1] * w12 +
        src[b20 + 1] * w20 +
        src[b21 + 1] * w21 +
        src[b22 + 1] * w22

      const sumB =
        src[b00 + 2] * w00 +
        src[b01 + 2] * w01 +
        src[b02 + 2] * w02 +
        src[b10 + 2] * w10 +
        src[b11 + 2] * w11 +
        src[b12 + 2] * w12 +
        src[b20 + 2] * w20 +
        src[b21 + 2] * w21 +
        src[b22 + 2] * w22

      const invW =
        1 / (w00 + w01 + w02 + w10 + w11 + w12 + w20 + w21 + w22)

      out[b11] = Math.round(sumR * invW)
      out[b11 + 1] = Math.round(sumG * invW)
      out[b11 + 2] = Math.round(sumB * invW)
      out[b11 + 3] = src[b11 + 3]
    }
  }

  onProgress?.(1)
  return out
}

function catmullRom(x: number): number {
  const ax = Math.abs(x)
  if (ax < 1) return (1.5 * ax - 2.5) * ax * ax + 1
  if (ax < 2) return ((-0.5 * ax + 2.5) * ax - 4) * ax + 2
  return 0
}

function buildScaledCatmullRomPlan(
  srcLen: number,
  dstLen: number,
): { srcStart: Int32Array; tapCount: Int32Array; weights: Float32Array; maxTaps: number } {
  const ratio = srcLen / dstLen
  const kernelScale = dstLen < srcLen ? dstLen / srcLen : 1
  const support = 2 / kernelScale
  const maxTaps = Math.ceil(support * 2) + 2

  const srcStart = new Int32Array(dstLen)
  const tapCount = new Int32Array(dstLen)
  const weights = new Float32Array(dstLen * maxTaps)

  for (let dst = 0; dst < dstLen; dst += 1) {
    const center = (dst + 0.5) * ratio - 0.5
    const start = Math.min(srcLen - 1, Math.max(0, Math.ceil(center - support)))
    const end = Math.min(srcLen - 1, Math.floor(center + support))
    const count = Math.max(1, end - start + 1)
    srcStart[dst] = start
    tapCount[dst] = count

    const baseOffset = dst * maxTaps
    let sum = 0
    for (let k = 0; k < count; k += 1) {
      const s = start + k
      const w = catmullRom((s - center) * kernelScale)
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

  return { srcStart, tapCount, weights, maxTaps }
}

/**
 * Fast separable 4-tap Catmull-Rom cubic resampler (`a = -0.5`).
 * Uses an unrolled 4-tap path when upscaling (significantly faster than 6-tap Lanczos-3)
 * and scales kernel support cleanly if either axis downscales.
 */
export function resampleFastBicubic(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): Uint8ClampedArray | null {
  if (isCancelled?.()) return null
  if (srcW === dstW && srcH === dstH) {
    onProgress?.(1)
    return new Uint8ClampedArray(src)
  }

  const horiz = new Int16Array(dstW * srcH * 4)
  const horizRowStride = dstW * 4
  const invQ4 = 1 / Q4_SCALE

  if (dstW >= srcW && dstH >= srcH) {
    const ratioX = srcW / dstW
    const xOffsets = new Int32Array(dstW * 4)
    const xWeights = new Float32Array(dstW * 4)

    for (let dx = 0; dx < dstW; dx += 1) {
      const center = (dx + 0.5) * ratioX - 0.5
      const i1 = Math.floor(center)
      const f = center - i1
      const f2 = f * f
      const f3 = f2 * f

      const base = dx * 4
      xOffsets[base] = Math.max(0, Math.min(srcW - 1, i1 - 1)) * 4
      xOffsets[base + 1] = Math.max(0, Math.min(srcW - 1, i1)) * 4
      xOffsets[base + 2] = Math.max(0, Math.min(srcW - 1, i1 + 1)) * 4
      xOffsets[base + 3] = Math.max(0, Math.min(srcW - 1, i1 + 2)) * 4

      xWeights[base] = -0.5 * f + f2 - 0.5 * f3
      xWeights[base + 1] = 1 - 2.5 * f2 + 1.5 * f3
      xWeights[base + 2] = 0.5 * f + 2 * f2 - 1.5 * f3
      xWeights[base + 3] = -0.5 * f2 + 0.5 * f3
    }

    for (let y = 0; y < srcH; y += 1) {
      if ((y & 31) === 0) {
        if (isCancelled?.()) return null
        onProgress?.((y / srcH) * 0.45)
      }

      const srcRowBase = y * srcW * 4
      const horizRowBase = y * horizRowStride

      for (let dx = 0; dx < dstW; dx += 1) {
        const tBase = dx * 4
        const o0 = srcRowBase + xOffsets[tBase]
        const o1 = srcRowBase + xOffsets[tBase + 1]
        const o2 = srcRowBase + xOffsets[tBase + 2]
        const o3 = srcRowBase + xOffsets[tBase + 3]

        const w0 = xWeights[tBase]
        const w1 = xWeights[tBase + 1]
        const w2 = xWeights[tBase + 2]
        const w3 = xWeights[tBase + 3]

        const hByte = horizRowBase + dx * 4
        horiz[hByte] = Math.round(
          (src[o0] * w0 + src[o1] * w1 + src[o2] * w2 + src[o3] * w3) * Q4_SCALE,
        )
        horiz[hByte + 1] = Math.round(
          (src[o0 + 1] * w0 + src[o1 + 1] * w1 + src[o2 + 1] * w2 + src[o3 + 1] * w3) * Q4_SCALE,
        )
        horiz[hByte + 2] = Math.round(
          (src[o0 + 2] * w0 + src[o1 + 2] * w1 + src[o2 + 2] * w2 + src[o3 + 2] * w3) * Q4_SCALE,
        )
        horiz[hByte + 3] = Math.round(
          (src[o0 + 3] * w0 + src[o1 + 3] * w1 + src[o2 + 3] * w2 + src[o3 + 3] * w3) * Q4_SCALE,
        )
      }
    }

    const dst = new Uint8ClampedArray(dstW * dstH * 4)
    const ratioY = srcH / dstH

    for (let dy = 0; dy < dstH; dy += 1) {
      if ((dy & 31) === 0) {
        if (isCancelled?.()) return null
        onProgress?.(0.45 + (dy / dstH) * 0.55)
      }

      const center = (dy + 0.5) * ratioY - 0.5
      const i1 = Math.floor(center)
      const f = center - i1
      const f2 = f * f
      const f3 = f2 * f

      const wy0 = -0.5 * f + f2 - 0.5 * f3
      const wy1 = 1 - 2.5 * f2 + 1.5 * f3
      const wy2 = 0.5 * f + 2 * f2 - 1.5 * f3
      const wy3 = -0.5 * f2 + 0.5 * f3

      const r0 = Math.max(0, Math.min(srcH - 1, i1 - 1)) * horizRowStride
      const r1 = Math.max(0, Math.min(srcH - 1, i1)) * horizRowStride
      const r2 = Math.max(0, Math.min(srcH - 1, i1 + 1)) * horizRowStride
      const r3 = Math.max(0, Math.min(srcH - 1, i1 + 2)) * horizRowStride
      const dstRowBase = dy * horizRowStride

      for (let dx = 0; dx < dstW; dx += 1) {
        const colOffset = dx * 4
        const h0 = r0 + colOffset
        const h1 = r1 + colOffset
        const h2 = r2 + colOffset
        const h3 = r3 + colOffset
        const dByte = dstRowBase + colOffset

        dst[dByte] = Math.round(
          (horiz[h0] * wy0 + horiz[h1] * wy1 + horiz[h2] * wy2 + horiz[h3] * wy3) * invQ4,
        )
        dst[dByte + 1] = Math.round(
          (horiz[h0 + 1] * wy0 + horiz[h1 + 1] * wy1 + horiz[h2 + 1] * wy2 + horiz[h3 + 1] * wy3) *
            invQ4,
        )
        dst[dByte + 2] = Math.round(
          (horiz[h0 + 2] * wy0 + horiz[h1 + 2] * wy1 + horiz[h2 + 2] * wy2 + horiz[h3 + 2] * wy3) *
            invQ4,
        )
        dst[dByte + 3] = Math.round(
          (horiz[h0 + 3] * wy0 + horiz[h1 + 3] * wy1 + horiz[h2 + 3] * wy2 + horiz[h3 + 3] * wy3) *
            invQ4,
        )
      }
    }

    onProgress?.(1)
    return dst
  }

  // Scaled Catmull-Rom fallback when either dimension downscales
  const planX = buildScaledCatmullRomPlan(srcW, dstW)
  const planY = buildScaledCatmullRomPlan(srcH, dstH)

  for (let y = 0; y < srcH; y += 1) {
    if ((y & 31) === 0) {
      if (isCancelled?.()) return null
      onProgress?.((y / srcH) * 0.45)
    }
    const srcRowBase = y * srcW * 4
    const horizRowBase = y * horizRowStride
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
      const hByte = horizRowBase + dx * 4
      horiz[hByte] = Math.round(r * Q4_SCALE)
      horiz[hByte + 1] = Math.round(g * Q4_SCALE)
      horiz[hByte + 2] = Math.round(b * Q4_SCALE)
      horiz[hByte + 3] = Math.round(a * Q4_SCALE)
    }
  }

  const dst = new Uint8ClampedArray(dstW * dstH * 4)
  for (let dy = 0; dy < dstH; dy += 1) {
    if ((dy & 31) === 0) {
      if (isCancelled?.()) return null
      onProgress?.(0.45 + (dy / dstH) * 0.55)
    }
    const startY = planY.srcStart[dy]
    const countY = planY.tapCount[dy]
    const wBase = dy * planY.maxTaps
    const dstRowBase = dy * horizRowStride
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
  // The fixed 4-tap clamp window only matches the kernel when upscaling; on downscale it erases thin lines
  const clampX = antiRinging && dstW >= srcW
  const clampY = antiRinging && dstH >= srcH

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

      if (clampX) {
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

      if (clampY) {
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

      const byteIdx = rowByteBase + x * 4
      // RGB is premultiplied here: scale by alpha so semi-transparent edges keep their color
      const delta = (finalLuma - e) * rgba[byteIdx + 3]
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

export interface FrequencySeparatedDetailOptions {
  lowBandAnchor?: number
  fineBoost?: number
  midBoost?: number
  edgeDamping?: number
  noiseFloor?: number
  maxOvershoot?: number
}

/**
 * Natural frequency-separated detail restoration using a 5-row rolling buffer over both
 * `dstRgba` (AI output) and `refRgba` (clean anti-ringing Lanczos-3 upscale reference).
 *
 * - Anchors ultra-low-frequency luminance & chroma drift subtly toward `refRgba` (~15% default)
 *   to eliminate waxy AI tint/oversaturation without dulling crisp high-frequency edges.
 * - Enhances medium & fine textures in textured regions while damping boost on strong edges
 *   (`edgeDamp = 1 / (1 + 7 * edgeGrad)`) and clamping strictly to
 *   `[localMin3 - maxOvershoot, localMax3 + maxOvershoot]` (default `0.016`) for zero halo.
 */
export function applyFrequencySeparatedDetailInPlace(
  dstRgba: Uint8ClampedArray,
  refRgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: FrequencySeparatedDetailOptions = {},
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): boolean {
  const pixelCount = width * height
  if (
    width < 3 ||
    height < 3 ||
    dstRgba.length < pixelCount * 4 ||
    refRgba.length < pixelCount * 4
  ) {
    onProgress?.(1)
    return true
  }

  const lowBandAnchor = Math.min(1, Math.max(0, options.lowBandAnchor ?? 0.15))
  const fineBoost = Math.max(0, options.fineBoost ?? 0.34)
  const midBoost = Math.max(0, options.midBoost ?? 0.22)
  const edgeDamping = Math.max(0, options.edgeDamping ?? 7)
  const noiseFloor = Math.max(0, options.noiseFloor ?? 0.009)
  const maxOvershoot = Math.max(0, options.maxOvershoot ?? 0.016)
  const floorSpan = Math.max(1e-5, noiseFloor * 1.5)
  const inv255 = 1 / 255
  const inv4080 = 1 / (16 * 255)

  // Rolling 5-row buffers: dst luminance (exact for 3x3 bounds/Sobel/blur3) +
  // horizontal 5-tap blurred RGB rows for dst & ref (for exact separable 5x5 low-band).
  let yM2 = new Float32Array(width)
  let yM1 = new Float32Array(width)
  let y0 = new Float32Array(width)
  let yP1 = new Float32Array(width)
  let yP2 = new Float32Array(width)

  let dhM2 = new Float32Array(width * 3)
  let dhM1 = new Float32Array(width * 3)
  let dh0 = new Float32Array(width * 3)
  let dhP1 = new Float32Array(width * 3)
  let dhP2 = new Float32Array(width * 3)

  let rhM2 = new Float32Array(width * 3)
  let rhM1 = new Float32Array(width * 3)
  let rh0 = new Float32Array(width * 3)
  let rhP1 = new Float32Array(width * 3)
  let rhP2 = new Float32Array(width * 3)

  const readRow = (
    rowY: number,
    dstYOut: Float32Array,
    dstH5Out: Float32Array,
    refH5Out: Float32Array,
  ) => {
    const rowBase = rowY * width * 4
    for (let x = 0; x < width; x += 1) {
      const b0 = rowBase + x * 4
      dstYOut[x] =
        (0.299 * dstRgba[b0] + 0.587 * dstRgba[b0 + 1] + 0.114 * dstRgba[b0 + 2]) * inv255

      const xm2 = x > 1 ? x - 2 : 0
      const xm1 = x > 0 ? x - 1 : 0
      const xp1 = x + 1 < width ? x + 1 : width - 1
      const xp2 = x + 2 < width ? x + 2 : width - 1

      const bM2 = rowBase + xm2 * 4
      const bM1 = rowBase + xm1 * 4
      const bP1 = rowBase + xp1 * 4
      const bP2 = rowBase + xp2 * 4
      const o = x * 3

      dstH5Out[o] =
        (dstRgba[bM2] +
          4 * dstRgba[bM1] +
          6 * dstRgba[b0] +
          4 * dstRgba[bP1] +
          dstRgba[bP2]) *
        inv4080
      dstH5Out[o + 1] =
        (dstRgba[bM2 + 1] +
          4 * dstRgba[bM1 + 1] +
          6 * dstRgba[b0 + 1] +
          4 * dstRgba[bP1 + 1] +
          dstRgba[bP2 + 1]) *
        inv4080
      dstH5Out[o + 2] =
        (dstRgba[bM2 + 2] +
          4 * dstRgba[bM1 + 2] +
          6 * dstRgba[b0 + 2] +
          4 * dstRgba[bP1 + 2] +
          dstRgba[bP2 + 2]) *
        inv4080

      refH5Out[o] =
        (refRgba[bM2] +
          4 * refRgba[bM1] +
          6 * refRgba[b0] +
          4 * refRgba[bP1] +
          refRgba[bP2]) *
        inv4080
      refH5Out[o + 1] =
        (refRgba[bM2 + 1] +
          4 * refRgba[bM1 + 1] +
          6 * refRgba[b0 + 1] +
          4 * refRgba[bP1 + 1] +
          refRgba[bP2 + 1]) *
        inv4080
      refH5Out[o + 2] =
        (refRgba[bM2 + 2] +
          4 * refRgba[bM1 + 2] +
          6 * refRgba[b0 + 2] +
          4 * refRgba[bP1 + 2] +
          refRgba[bP2 + 2]) *
        inv4080
    }
  }

  readRow(0, y0, dh0, rh0)
  yM1.set(y0)
  yM2.set(y0)
  dhM1.set(dh0)
  dhM2.set(dh0)
  rhM1.set(rh0)
  rhM2.set(rh0)
  readRow(Math.min(height - 1, 1), yP1, dhP1, rhP1)
  readRow(Math.min(height - 1, 2), yP2, dhP2, rhP2)

  for (let y = 0; y < height; y += 1) {
    if ((y & 63) === 0) {
      if (isCancelled?.()) return false
      onProgress?.(y / height)
    }

    const rowByteBase = y * width * 4
    for (let x = 0; x < width; x += 1) {
      const xm = x > 0 ? x - 1 : 0
      const xp = x + 1 < width ? x + 1 : width - 1

      const a = yM1[xm]
      const b = yM1[x]
      const c = yM1[xp]
      const d = y0[xm]
      const e = y0[x]
      const f = y0[xp]
      const g = yP1[xm]
      const h = yP1[x]
      const iC = yP1[xp]

      const localMin3 = Math.min(a, b, c, d, e, f, g, h, iC)
      const localMax3 = Math.max(a, b, c, d, e, f, g, h, iC)

      // Normalized Sobel edge gradient in [0, 1] -> damp boost on crisp high-contrast edges
      const gx = (c + 2 * f + iC - (a + 2 * d + g)) * 0.25
      const gy = (g + 2 * h + iC - (a + 2 * b + c)) * 0.25
      const edgeGrad = Math.min(1, Math.sqrt(gx * gx + gy * gy))
      const edgeDamp = 1 / (1 + edgeDamping * edgeGrad)

      const blur3 = (a + 2 * b + c + 2 * d + 4 * e + 2 * f + g + 2 * h + iC) * 0.0625

      const o = x * 3
      const dstLowR =
        (dhM2[o] + 4 * dhM1[o] + 6 * dh0[o] + 4 * dhP1[o] + dhP2[o]) * 0.0625
      const dstLowG =
        (dhM2[o + 1] + 4 * dhM1[o + 1] + 6 * dh0[o + 1] + 4 * dhP1[o + 1] + dhP2[o + 1]) * 0.0625
      const dstLowB =
        (dhM2[o + 2] + 4 * dhM1[o + 2] + 6 * dh0[o + 2] + 4 * dhP1[o + 2] + dhP2[o + 2]) * 0.0625

      const refLowR =
        (rhM2[o] + 4 * rhM1[o] + 6 * rh0[o] + 4 * rhP1[o] + rhP2[o]) * 0.0625
      const refLowG =
        (rhM2[o + 1] + 4 * rhM1[o + 1] + 6 * rh0[o + 1] + 4 * rhP1[o + 1] + rhP2[o + 1]) * 0.0625
      const refLowB =
        (rhM2[o + 2] + 4 * rhM1[o + 2] + 6 * rh0[o + 2] + 4 * rhP1[o + 2] + rhP2[o + 2]) * 0.0625

      const dstBlur5Y = 0.299 * dstLowR + 0.587 * dstLowG + 0.114 * dstLowB
      const refBlur5Y = 0.299 * refLowR + 0.587 * refLowG + 0.114 * refLowB

      const fineDetail = e - blur3
      const midDetail = blur3 - dstBlur5Y
      const detailEnergy = Math.abs(fineDetail) * 0.65 + Math.abs(midDetail) * 0.35
      const normT = Math.min(1, Math.max(0, (detailEnergy - noiseFloor) / floorSpan))
      const gate = normT * normT * (3 - 2 * normT)
      const detailDelta = (fineDetail * fineBoost + midDetail * midBoost) * gate * edgeDamp

      // Low-frequency luminance & chroma anchor toward clean Lanczos-3 reference
      const anchoredBaseY = e + lowBandAnchor * (refBlur5Y - dstBlur5Y)
      const candidateY = anchoredBaseY + detailDelta
      const minBound = Math.max(0, localMin3 - maxOvershoot)
      const maxBound = Math.min(1, localMax3 + maxOvershoot)
      const finalY = Math.min(maxBound, Math.max(minBound, candidateY))
      const lumaDelta = finalY - e

      // Zero-luma chroma drift keeps final pixel luminance strictly inside [localMin3 - ov, localMax3 + ov]
      const driftR = lowBandAnchor * (refLowR - dstLowR)
      const driftG = lowBandAnchor * (refLowG - dstLowG)
      const driftB = lowBandAnchor * (refLowB - dstLowB)
      const driftY = 0.299 * driftR + 0.587 * driftG + 0.114 * driftB

      const byteIdx = rowByteBase + x * 4
      dstRgba[byteIdx] = Math.round(dstRgba[byteIdx] + (lumaDelta + driftR - driftY) * 255)
      dstRgba[byteIdx + 1] = Math.round(dstRgba[byteIdx + 1] + (lumaDelta + driftG - driftY) * 255)
      dstRgba[byteIdx + 2] = Math.round(dstRgba[byteIdx + 2] + (lumaDelta + driftB - driftY) * 255)
    }

    const recY = yM2
    yM2 = yM1
    yM1 = y0
    y0 = yP1
    yP1 = yP2
    yP2 = recY

    const recDh = dhM2
    dhM2 = dhM1
    dhM1 = dh0
    dh0 = dhP1
    dhP1 = dhP2
    dhP2 = recDh

    const recRh = rhM2
    rhM2 = rhM1
    rhM1 = rh0
    rh0 = rhP1
    rhP1 = rhP2
    rhP2 = recRh

    readRow(Math.min(height - 1, y + 3), yP2, dhP2, rhP2)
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
  let rowPrev = new Float32Array(width)
  let rowCurr = new Float32Array(width)
  let rowNext = new Float32Array(width)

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

      const byteIdx = rowByteBase + x * 4
      // RGB is premultiplied here: scale by alpha so semi-transparent edges keep their color
      const delta = (boosted - e) * rgba[byteIdx + 3]
      rgba[byteIdx] = Math.round(rgba[byteIdx] + delta)
      rgba[byteIdx + 1] = Math.round(rgba[byteIdx + 1] + delta)
      rgba[byteIdx + 2] = Math.round(rgba[byteIdx + 2] + delta)
    }

    const recycled = rowPrev
    rowPrev = rowCurr
    rowCurr = rowNext
    rowNext = recycled
    readLumaRow(Math.min(height - 1, y + 2), rowNext)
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
    onProgress?.(5, 'Resampling Fast Bicubic (Level 1)…')
    const upscaled = resampleFastBicubic(
      workingInput,
      srcW,
      srcH,
      targetWidth,
      targetHeight,
      (f) => onProgress?.(5 + Math.round(f * 78), 'Resampling Fast Bicubic (Level 1)…'),
      isCancelled,
    )
    if (!upscaled) return null

    onProgress?.(85, 'Penajaman cepat CAS…')
    const ok = applyCasInPlace(
      upscaled,
      targetWidth,
      targetHeight,
      0.24,
      0.02,
      (f) => onProgress?.(85 + Math.round(f * 12), 'Penajaman cepat CAS…'),
      isCancelled,
    )
    if (!ok) return null

    if (transparent) unpremultiplyInPlace(upscaled)
    onProgress?.(98, 'Menyiapkan hasil gambar…')
    return upscaled
  }

  if (level === 'l2-balanced') {
    onProgress?.(4, 'Bilateral pre-denoise ringan (Level 2)…')
    const denoised = bilateralDenoise3x3(
      workingInput,
      srcW,
      srcH,
      10,
      (f) => onProgress?.(4 + Math.round(f * 14), 'Bilateral pre-denoise ringan (Level 2)…'),
      isCancelled,
    )
    if (!denoised) return null

    onProgress?.(19, 'Anti-Ringing Lanczos-3 (Level 2)…')
    const upscaled = resampleLanczos3(
      denoised,
      srcW,
      srcH,
      targetWidth,
      targetHeight,
      true,
      (f) => onProgress?.(19 + Math.round(f * 58), 'Anti-Ringing Lanczos-3 (Level 2)…'),
      isCancelled,
    )
    if (!upscaled) return null

    onProgress?.(78, 'Penajaman detail adaptif (Level 2)…')
    const ok = applyEdgeAwareMicroDetailInPlace(
      upscaled,
      targetWidth,
      targetHeight,
      {
        casStrength: 0.40,
        deblurAmount: 0.22,
        noiseFloor: 0.011,
        maxOvershoot: 0.020,
      },
      (f) => onProgress?.(78 + Math.round(f * 19), 'Penajaman detail adaptif (Level 2)…'),
      isCancelled,
    )
    if (!ok) return null

    if (transparent) unpremultiplyInPlace(upscaled)
    onProgress?.(98, 'Menyiapkan hasil gambar…')
    return upscaled
  }

  // Level 3 DSP fallback: Bilateral 3x3 Pre-Denoise -> Progressive Anti-Ringing Lanczos-3 -> Frequency-Separated Detail
  onProgress?.(3, 'Bilateral pre-denoise tepi-terjaga…')
  const denoised = bilateralDenoise3x3(
    workingInput,
    srcW,
    srcH,
    14,
    (f) => onProgress?.(3 + Math.round(f * 15), 'Bilateral pre-denoise tepi-terjaga…'),
    isCancelled,
  )
  if (!denoised) return null

  const refUpscaled = resampleLanczos3(
    workingInput,
    srcW,
    srcH,
    targetWidth,
    targetHeight,
    true,
    undefined,
    isCancelled,
  )
  if (!refUpscaled) return null

  // Compute geometric-mean intermediate dimensions for progressive 2-pass magnification
  const midW = Math.max(srcW, Math.round(Math.sqrt(srcW * targetWidth)))
  const midH = Math.max(srcH, Math.round(Math.sqrt(srcH * targetHeight)))
  const useTwoPass = midW > srcW && midW < targetWidth && midH > srcH && midH < targetHeight

  let stageBuffer: Uint8ClampedArray
  if (useTwoPass) {
    onProgress?.(20, 'Lanczos-3 Anti-Ringing Pass 1/2…')
    const pass1 = resampleLanczos3(
      denoised,
      srcW,
      srcH,
      midW,
      midH,
      true,
      (f) => onProgress?.(20 + Math.round(f * 25), 'Lanczos-3 Anti-Ringing Pass 1/2…'),
      isCancelled,
    )
    if (!pass1) return null

    const midCasOk = applyCasInPlace(pass1, midW, midH, 0.24, 0.02, undefined, isCancelled)
    if (!midCasOk) return null

    onProgress?.(46, 'Lanczos-3 Anti-Ringing Pass 2/2…')
    const pass2 = resampleLanczos3(
      pass1,
      midW,
      midH,
      targetWidth,
      targetHeight,
      true,
      (f) => onProgress?.(46 + Math.round(f * 32), 'Lanczos-3 Anti-Ringing Pass 2/2…'),
      isCancelled,
    )
    if (!pass2) return null
    stageBuffer = pass2
  } else {
    onProgress?.(20, 'Anti-Ringing Lanczos-3 Resolusi Tinggi…')
    const singlePass = resampleLanczos3(
      denoised,
      srcW,
      srcH,
      targetWidth,
      targetHeight,
      true,
      (f) => onProgress?.(20 + Math.round(f * 58), 'Anti-Ringing Lanczos-3 Resolusi Tinggi…'),
      isCancelled,
    )
    if (!singlePass) return null
    stageBuffer = singlePass
  }

  if (transparent) {
    unpremultiplyInPlace(stageBuffer)
    unpremultiplyInPlace(refUpscaled)
  }

  onProgress?.(80, 'Restorasi detail frekuensi natural…')
  const detailOk = applyFrequencySeparatedDetailInPlace(
    stageBuffer,
    refUpscaled,
    targetWidth,
    targetHeight,
    {
      lowBandAnchor: 0.15,
      fineBoost: 0.34,
      midBoost: 0.22,
      edgeDamping: 7,
      noiseFloor: 0.009,
      maxOvershoot: 0.016,
    },
    (f) => onProgress?.(80 + Math.round(f * 17), 'Restorasi detail frekuensi natural…'),
    isCancelled,
  )
  if (!detailOk) return null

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

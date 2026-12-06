export interface Point2D {
  x: number
  y: number
}

/** Normalized [0..1] quadrilateral points ordered clockwise as [TL, TR, BR, BL]. */
export type DocQuad = [Point2D, Point2D, Point2D, Point2D]

export type DocFilterId = 'original' | 'magic' | 'grayscale' | 'bw'

export interface QuadDetectionResult {
  quad: DocQuad | null
  confidence: number
  coverageRatio: number
}

export function defaultDocQuad(): DocQuad {
  return [
    { x: 0.08, y: 0.08 },
    { x: 0.92, y: 0.08 },
    { x: 0.92, y: 0.92 },
    { x: 0.08, y: 0.92 },
  ]
}

export function fullFrameQuad(): DocQuad {
  return [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ]
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.min(1, Math.max(0, v))
}

function dist(a: Point2D, b: Point2D): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
}

function polygonArea(pts: readonly Point2D[]): number {
  let sum = 0
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    sum += a.x * b.y - b.x * a.y
  }
  return Math.abs(sum) * 0.5
}

/**
 * Orders 4 arbitrary corner points clockwise starting from top-left: [TL, TR, BR, BL].
 */
export function orderQuadPoints(points: readonly Point2D[]): DocQuad {
  if (points.length < 4) return defaultDocQuad()
  const four = points.slice(0, 4).map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }))

  let cx = 0
  let cy = 0
  for (const p of four) {
    cx += p.x
    cy += p.y
  }
  cx /= 4
  cy /= 4

  // Sort clockwise in image coordinate space (y grows downwards)
  four.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx))

  // Rotate so top-left (smallest x + y) becomes index 0
  let tlIdx = 0
  let bestSum = four[0].x + four[0].y
  for (let i = 1; i < 4; i += 1) {
    const s = four[i].x + four[i].y
    if (s < bestSum) {
      bestSum = s
      tlIdx = i
    }
  }

  const rotated: Point2D[] = [
    four[tlIdx],
    four[(tlIdx + 1) % 4],
    four[(tlIdx + 2) % 4],
    four[(tlIdx + 3) % 4],
  ]

  // Verify clockwise orientation in Y-down coordinates via shoelace signed area
  let signed = 0
  for (let i = 0; i < 4; i += 1) {
    const p1 = rotated[i]
    const p2 = rotated[(i + 1) % 4]
    signed += p1.x * p2.y - p2.x * p1.y
  }
  if (signed < 0) {
    return [rotated[0], rotated[3], rotated[2], rotated[1]]
  }
  return [rotated[0], rotated[1], rotated[2], rotated[3]]
}

function cross2D(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}

function convexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points.slice()
  const sorted = points
    .slice()
    .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y))

  const lower: Point2D[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross2D(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop()
    }
    lower.push(p)
  }

  const upper: Point2D[] = []
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const p = sorted[i]
    while (upper.length >= 2 && cross2D(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop()
    }
    upper.push(p)
  }

  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

function reduceHullToQuad(hull: Point2D[]): Point2D[] | null {
  if (hull.length < 4) return null
  const work = hull.slice()

  while (work.length > 4) {
    let minArea = Infinity
    let removeIdx = 0
    const n = work.length
    for (let i = 0; i < n; i += 1) {
      const prev = work[(i - 1 + n) % n]
      const curr = work[i]
      const next = work[(i + 1) % n]
      const area = Math.abs(cross2D(prev, curr, next)) * 0.5
      if (area < minArea) {
        minArea = area
        removeIdx = i
      }
    }
    work.splice(removeIdx, 1)
  }

  return work
}

function validateQuadGeometry(
  quad: DocQuad,
  minAngleDeg: number,
  maxAngleDeg: number,
  minAreaRatio: number,
  maxAreaRatio: number,
): { valid: boolean; areaRatio: number } {
  const areaRatio = polygonArea(quad)
  if (areaRatio < minAreaRatio || areaRatio > maxAreaRatio) {
    return { valid: false, areaRatio }
  }

  const cosMin = Math.cos((maxAngleDeg * Math.PI) / 180)
  const cosMax = Math.cos((minAngleDeg * Math.PI) / 180)

  for (let i = 0; i < 4; i += 1) {
    const prev = quad[(i + 3) % 4]
    const curr = quad[i]
    const next = quad[(i + 1) % 4]

    const v1x = prev.x - curr.x
    const v1y = prev.y - curr.y
    const v2x = next.x - curr.x
    const v2y = next.y - curr.y
    const len1 = Math.hypot(v1x, v1y)
    const len2 = Math.hypot(v2x, v2y)
    if (len1 < 0.08 || len2 < 0.08) {
      return { valid: false, areaRatio }
    }
    const cosAngle = (v1x * v2x + v1y * v2y) / (len1 * len2)
    if (cosAngle < cosMin || cosAngle > cosMax) {
      return { valid: false, areaRatio }
    }
  }

  const topW = dist(quad[0], quad[1])
  const bottomW = dist(quad[3], quad[2])
  const leftH = dist(quad[0], quad[3])
  const rightH = dist(quad[1], quad[2])
  const avgW = (topW + bottomW) * 0.5
  const avgH = (leftH + rightH) * 0.5
  if (avgW < 0.1 || avgH < 0.1) return { valid: false, areaRatio }
  const aspect = avgW / avgH
  if (aspect < 0.25 || aspect > 4.0) return { valid: false, areaRatio }

  return { valid: true, areaRatio }
}

function pointInConvexQuad(px: number, py: number, quad: DocQuad): boolean {
  let sign = 0
  for (let i = 0; i < 4; i += 1) {
    const a = quad[i]
    const b = quad[(i + 1) % 4]
    const cp = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)
    if (Math.abs(cp) < 1e-7) continue
    const s = cp > 0 ? 1 : -1
    if (sign === 0) sign = s
    else if (sign !== s) return false
  }
  return true
}

function computeOtsu(hist: Int32Array, total: number): { threshold: number; separation: number } {
  let sumAll = 0
  for (let t = 0; t < 256; t += 1) {
    sumAll += t * hist[t]
  }
  let sumB = 0
  let wB = 0
  let maxVar = -1
  let bestT = 128
  let bestSep = 0

  for (let t = 0; t < 256; t += 1) {
    wB += hist[t]
    if (wB === 0) continue
    const wF = total - wB
    if (wF === 0) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sumAll - sumB) / wF
    const between = wB * wF * (mB - mF) * (mB - mF)
    if (between > maxVar) {
      maxVar = between
      bestT = t
      bestSep = Math.abs(mF - mB)
    }
  }
  return { threshold: bestT, separation: bestSep }
}

/**
 * Pure TypeScript document quadrilateral detector designed for ~120 FPS budget (< 8ms per frame).
 * Uses downscaled blurred luminance + Otsu largest bright component contour hull reduction,
 * falling back to Sobel edge hull reduction when scene illumination is low contrast.
 */
export function detectDocumentQuad(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): QuadDetectionResult {
  if (width < 24 || height < 24 || rgba.length < width * height * 4) {
    return { quad: null, confidence: 0, coverageRatio: 0 }
  }

  const maxGrid = 160
  const scale = Math.min(1, maxGrid / Math.max(width, height))
  const gw = Math.max(24, Math.round(width * scale))
  const gh = Math.max(24, Math.round(height * scale))
  const totalPixels = gw * gh

  const lum = new Float32Array(totalPixels)
  for (let gy = 0; gy < gh; gy += 1) {
    const sy = Math.min(height - 1, Math.floor((gy + 0.5) * (height / gh)))
    const rowOff = sy * width * 4
    const gRow = gy * gw
    for (let gx = 0; gx < gw; gx += 1) {
      const sx = Math.min(width - 1, Math.floor((gx + 0.5) * (width / gw)))
      const idx = rowOff + sx * 4
      lum[gRow + gx] = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]
    }
  }

  // Gentle 3x3 Gaussian blur to suppress sensor grain before thresholding
  const blurred = new Float32Array(totalPixels)
  const hist = new Int32Array(256)
  for (let y = 0; y < gh; y += 1) {
    const ym = Math.max(0, y - 1)
    const yp = Math.min(gh - 1, y + 1)
    for (let x = 0; x < gw; x += 1) {
      const xm = Math.max(0, x - 1)
      const xp = Math.min(gw - 1, x + 1)
      const val =
        (lum[ym * gw + xm] +
          2 * lum[ym * gw + x] +
          lum[ym * gw + xp] +
          2 * lum[y * gw + xm] +
          4 * lum[y * gw + x] +
          2 * lum[y * gw + xp] +
          lum[yp * gw + xm] +
          2 * lum[yp * gw + x] +
          lum[yp * gw + xp]) /
        16
      blurred[y * gw + x] = val
      const bin = Math.min(255, Math.max(0, Math.round(val)))
      hist[bin] += 1
    }
  }

  // Primary Path: Otsu bright foreground segmentation (paper on darker desk/surface)
  const { threshold, separation } = computeOtsu(hist, totalPixels)
  if (separation >= 22) {
    const mask = new Uint8Array(totalPixels)
    for (let i = 0; i < totalPixels; i += 1) {
      mask[i] = blurred[i] >= threshold ? 1 : 0
    }

    const compId = new Int32Array(totalPixels)
    const queue = new Int32Array(totalPixels)
    let bestComp = 0
    let bestArea = 0
    let nextId = 1

    for (let start = 0; start < totalPixels; start += 1) {
      if (mask[start] === 0 || compId[start] !== 0) continue
      const id = nextId
      nextId += 1
      let head = 0
      let tail = 0
      queue[tail++] = start
      compId[start] = id

      while (head < tail) {
        const cur = queue[head++]
        const cx = cur % gw
        const cy = (cur - cx) / gw

        if (cx > 0) {
          const n = cur - 1
          if (mask[n] === 1 && compId[n] === 0) {
            compId[n] = id
            queue[tail++] = n
          }
        }
        if (cx + 1 < gw) {
          const n = cur + 1
          if (mask[n] === 1 && compId[n] === 0) {
            compId[n] = id
            queue[tail++] = n
          }
        }
        if (cy > 0) {
          const n = cur - gw
          if (mask[n] === 1 && compId[n] === 0) {
            compId[n] = id
            queue[tail++] = n
          }
        }
        if (cy + 1 < gh) {
          const n = cur + gw
          if (mask[n] === 1 && compId[n] === 0) {
            compId[n] = id
            queue[tail++] = n
          }
        }
      }

      if (tail > bestArea) {
        bestArea = tail
        bestComp = id
      }
    }

    const compRatio = bestArea / totalPixels
    if (bestComp > 0 && compRatio >= 0.1 && compRatio <= 0.94) {
      const boundary: Point2D[] = []
      for (let y = 0; y < gh; y += 1) {
        for (let x = 0; x < gw; x += 1) {
          const idx = y * gw + x
          if (compId[idx] !== bestComp) continue
          const isEdge =
            x === 0 ||
            x === gw - 1 ||
            y === 0 ||
            y === gh - 1 ||
            compId[idx - 1] !== bestComp ||
            compId[idx + 1] !== bestComp ||
            compId[idx - gw] !== bestComp ||
            compId[idx + gw] !== bestComp
          if (isEdge) {
            boundary.push({ x: (x + 0.5) / gw, y: (y + 0.5) / gh })
          }
        }
      }

      const hull = convexHull(boundary)
      const reduced = reduceHullToQuad(hull)
      if (reduced) {
        const ordered = orderQuadPoints(reduced)
        const geom = validateQuadGeometry(ordered, 30, 150, 0.1, 0.96)
        if (geom.valid) {
          // Verify pixel IoU between rasterized quad and detected component
          let intersect = 0
          let quadPixels = 0
          for (let y = 0; y < gh; y += 2) {
            const py = (y + 0.5) / gh
            for (let x = 0; x < gw; x += 2) {
              const px = (x + 0.5) / gw
              const inQ = pointInConvexQuad(px, py, ordered)
              const inC = compId[y * gw + x] === bestComp
              if (inQ) quadPixels += 1
              if (inQ && inC) intersect += 1
            }
          }
          const compSample = bestArea * 0.25
          const union = quadPixels + compSample - intersect
          const iou = union > 0 ? intersect / union : 0

          if (iou >= 0.68) {
            const sepScore = Math.min(1, separation / 75)
            const confidence = Math.min(0.99, Math.max(0.55, 0.52 * iou + 0.48 * sepScore))
            return {
              quad: ordered,
              confidence: Number(confidence.toFixed(2)),
              coverageRatio: Number(geom.areaRatio.toFixed(2)),
            }
          }
        }
      }
    }
  }

  // Fallback Path: Sobel Gradient strong-edge contour hull reduction
  const grad = new Float32Array(totalPixels)
  let maxGrad = 0
  for (let y = 1; y < gh - 1; y += 1) {
    for (let x = 1; x < gw - 1; x += 1) {
      const i00 = blurred[(y - 1) * gw + (x - 1)]
      const i01 = blurred[(y - 1) * gw + x]
      const i02 = blurred[(y - 1) * gw + (x + 1)]
      const i10 = blurred[y * gw + (x - 1)]
      const i12 = blurred[y * gw + (x + 1)]
      const i20 = blurred[(y + 1) * gw + (x - 1)]
      const i21 = blurred[(y + 1) * gw + x]
      const i22 = blurred[(y + 1) * gw + (x + 1)]

      const gx = -i00 + i02 - 2 * i10 + 2 * i12 - i20 + i22
      const gy = -i00 - 2 * i01 - i02 + i20 + 2 * i21 + i22
      const mag = Math.hypot(gx, gy)
      grad[y * gw + x] = mag
      if (mag > maxGrad) maxGrad = mag
    }
  }

  if (maxGrad >= 42) {
    const edgeThreshold = Math.max(36, maxGrad * 0.26)
    const edgePts: Point2D[] = []
    for (let y = 2; y < gh - 2; y += 1) {
      for (let x = 2; x < gw - 2; x += 1) {
        if (grad[y * gw + x] >= edgeThreshold) {
          edgePts.push({ x: (x + 0.5) / gw, y: (y + 0.5) / gh })
        }
      }
    }

    if (edgePts.length >= 24) {
      const hull = convexHull(edgePts)
      const reduced = reduceHullToQuad(hull)
      if (reduced) {
        const ordered = orderQuadPoints(reduced)
        const geom = validateQuadGeometry(ordered, 40, 140, 0.12, 0.9)
        if (geom.valid) {
          return {
            quad: ordered,
            confidence: 0.72,
            coverageRatio: Number(geom.areaRatio.toFixed(2)),
          }
        }
      }
    }
  }

  return { quad: null, confidence: 0, coverageRatio: 0 }
}

/**
 * Tracks consecutive matching quads so Auto Capture fires smoothly without shaky false triggers.
 */
export class QuadStabilityTracker {
  private readonly requiredFrames: number
  private readonly maxCornerDrift: number
  private readonly minConfidence: number
  private readonly cooldownMs: number

  private stableCount = 0
  private smoothedQuad: DocQuad | null = null
  private lastCaptureMs = -Infinity

  constructor(options?: {
    requiredFrames?: number
    maxCornerDrift?: number
    minConfidence?: number
    cooldownMs?: number
  }) {
    this.requiredFrames = options?.requiredFrames ?? 6
    this.maxCornerDrift = options?.maxCornerDrift ?? 0.028
    this.minConfidence = options?.minConfidence ?? 0.72
    this.cooldownMs = options?.cooldownMs ?? 2200
  }

  reset(): void {
    this.stableCount = 0
    this.smoothedQuad = null
  }

  push(
    result: QuadDetectionResult,
    nowMs: number,
  ): {
    stableProgress: number
    shouldAutoCapture: boolean
    smoothedQuad: DocQuad | null
  } {
    if (!result.quad || result.confidence < this.minConfidence) {
      this.stableCount = Math.max(0, this.stableCount - 1)
      if (this.stableCount === 0) {
        this.smoothedQuad = null
      }
      return {
        stableProgress: this.stableCount / this.requiredFrames,
        shouldAutoCapture: false,
        smoothedQuad: this.smoothedQuad,
      }
    }

    if (!this.smoothedQuad) {
      this.smoothedQuad = result.quad
      this.stableCount = 1
    } else {
      let maxDrift = 0
      for (let i = 0; i < 4; i += 1) {
        maxDrift = Math.max(maxDrift, dist(result.quad[i], this.smoothedQuad[i]))
      }

      if (maxDrift <= this.maxCornerDrift) {
        this.stableCount = Math.min(this.requiredFrames, this.stableCount + 1)
        const alpha = 0.45
        const next: Point2D[] = []
        for (let i = 0; i < 4; i += 1) {
          next.push({
            x: this.smoothedQuad[i].x * (1 - alpha) + result.quad[i].x * alpha,
            y: this.smoothedQuad[i].y * (1 - alpha) + result.quad[i].y * alpha,
          })
        }
        this.smoothedQuad = orderQuadPoints(next)
      } else {
        this.smoothedQuad = result.quad
        this.stableCount = 1
      }
    }

    const cooldownPassed = nowMs - this.lastCaptureMs >= this.cooldownMs
    const ready = this.stableCount >= this.requiredFrames && cooldownPassed
    if (ready) {
      const captured = this.smoothedQuad
      this.lastCaptureMs = nowMs
      this.stableCount = 0
      this.smoothedQuad = null
      return {
        stableProgress: 1,
        shouldAutoCapture: true,
        smoothedQuad: captured,
      }
    }

    return {
      stableProgress: Number((this.stableCount / this.requiredFrames).toFixed(2)),
      shouldAutoCapture: false,
      smoothedQuad: this.smoothedQuad,
    }
  }
}

/**
 * Solves an 8x8 linear system A * x = b via Gaussian elimination with partial pivoting.
 */
function solve8x8(matrix: number[][], rhs: number[]): number[] {
  const n = 8
  const a = matrix.map((row, idx) => [...row, rhs[idx]])

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col
    let maxVal = Math.abs(a[col][col])
    for (let r = col + 1; r < n; r += 1) {
      const val = Math.abs(a[r][col])
      if (val > maxVal) {
        maxVal = val
        pivotRow = r
      }
    }
    if (pivotRow !== col) {
      const tmp = a[col]
      a[col] = a[pivotRow]
      a[pivotRow] = tmp
    }
    const pivot = a[col][col]
    if (Math.abs(pivot) < 1e-12) {
      throw new Error('Matriks perspektif singular — geser salah satu sudut dokumen.')
    }
    for (let j = col; j <= n; j += 1) {
      a[col][j] /= pivot
    }
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue
      const factor = a[r][col]
      if (factor === 0) continue
      for (let j = col; j <= n; j += 1) {
        a[r][j] -= factor * a[col][j]
      }
    }
  }

  return a.map((row) => row[n])
}

/**
 * Computes the inverse homography mapping destination rectangle (dstW x dstH)
 * to source image coordinates (`srcQuad`), enabling bilinear sampling.
 */
function computeInverseHomography(
  dstW: number,
  dstH: number,
  srcQuad: readonly Point2D[],
): number[] {
  const dstPts: Point2D[] = [
    { x: 0, y: 0 },
    { x: dstW - 1, y: 0 },
    { x: dstW - 1, y: dstH - 1 },
    { x: 0, y: dstH - 1 },
  ]

  const mat: number[][] = []
  const rhs: number[] = []

  for (let i = 0; i < 4; i += 1) {
    const ux = dstPts[i].x
    const uy = dstPts[i].y
    const sx = srcQuad[i].x
    const sy = srcQuad[i].y

    mat.push([ux, uy, 1, 0, 0, 0, -sx * ux, -sx * uy])
    rhs.push(sx)
    mat.push([0, 0, 0, ux, uy, 1, -sy * ux, -sy * uy])
    rhs.push(sy)
  }

  const h = solve8x8(mat, rhs)
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1]
}

function rotateCanvas(
  input: HTMLCanvasElement,
  rotationDeg: 0 | 90 | 180 | 270,
): HTMLCanvasElement {
  if (rotationDeg === 0) return input

  const srcW = input.width
  const srcH = input.height
  const swap = rotationDeg === 90 || rotationDeg === 270
  const out = document.createElement('canvas')
  out.width = swap ? srcH : srcW
  out.height = swap ? srcW : srcH

  const ctx = out.getContext('2d')
  if (!ctx) return input

  ctx.save()
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate((rotationDeg * Math.PI) / 180)
  ctx.drawImage(input, -srcW / 2, -srcH / 2)
  ctx.restore()

  input.width = 0
  input.height = 0
  return out
}

/**
 * Performs planar perspective deskew & crop via exact 8x8 inverse homography + bilinear resampling.
 */
export function warpPerspectiveDocument(
  sourceCanvas: HTMLCanvasElement,
  quad: DocQuad,
  rotationDeg: 0 | 90 | 180 | 270 = 0,
  maxLongEdge: number = 2200,
): HTMLCanvasElement {
  const srcW = sourceCanvas.width
  const srcH = sourceCanvas.height
  if (srcW < 4 || srcH < 4) {
    throw new Error('Resolusi sumber gambar terlalu kecil untuk diluruskan.')
  }

  const ordered = orderQuadPoints(quad)
  const srcPts = ordered.map((p) => ({
    x: clamp01(p.x) * (srcW - 1),
    y: clamp01(p.y) * (srcH - 1),
  }))

  const topW = dist(srcPts[0], srcPts[1])
  const bottomW = dist(srcPts[3], srcPts[2])
  const leftH = dist(srcPts[0], srcPts[3])
  const rightH = dist(srcPts[1], srcPts[2])

  let outW = Math.max(64, Math.round((topW + bottomW) * 0.5))
  let outH = Math.max(64, Math.round((leftH + rightH) * 0.5))

  const longest = Math.max(outW, outH)
  if (longest > maxLongEdge) {
    const ratio = maxLongEdge / longest
    outW = Math.max(64, Math.round(outW * ratio))
    outH = Math.max(64, Math.round(outH * ratio))
  }

  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true })
  if (!srcCtx) {
    throw new Error('Konteks 2D Canvas tidak tersedia saat perspective warp.')
  }
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data

  const h = computeInverseHomography(outW, outH, srcPts)
  const outCanvas = document.createElement('canvas')
  outCanvas.width = outW
  outCanvas.height = outH
  const outCtx = outCanvas.getContext('2d')
  if (!outCtx) {
    outCanvas.width = 0
    outCanvas.height = 0
    throw new Error('Konteks 2D Canvas tidak tersedia untuk hasil scan.')
  }

  const dstImage = outCtx.createImageData(outW, outH)
  const dstData = dstImage.data

  for (let y = 0; y < outH; y += 1) {
    const h1y = h[1] * y + h[2]
    const h4y = h[4] * y + h[5]
    const h7y = h[7] * y + 1
    const dstRow = y * outW * 4

    for (let x = 0; x < outW; x += 1) {
      const denom = h[6] * x + h7y
      const invDenom = Math.abs(denom) > 1e-8 ? 1 / denom : 0
      const sx = Math.min(srcW - 1, Math.max(0, (h[0] * x + h1y) * invDenom))
      const sy = Math.min(srcH - 1, Math.max(0, (h[3] * x + h4y) * invDenom))

      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      const x1 = Math.min(srcW - 1, x0 + 1)
      const y1 = Math.min(srcH - 1, y0 + 1)
      const fx = sx - x0
      const fy = sy - y0

      const w00 = (1 - fx) * (1 - fy)
      const w10 = fx * (1 - fy)
      const w01 = (1 - fx) * fy
      const w11 = fx * fy

      const i00 = (y0 * srcW + x0) * 4
      const i10 = (y0 * srcW + x1) * 4
      const i01 = (y1 * srcW + x0) * 4
      const i11 = (y1 * srcW + x1) * 4

      const dstIdx = dstRow + x * 4
      dstData[dstIdx] = Math.round(
        srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11,
      )
      dstData[dstIdx + 1] = Math.round(
        srcData[i00 + 1] * w00 +
          srcData[i10 + 1] * w10 +
          srcData[i01 + 1] * w01 +
          srcData[i11 + 1] * w11,
      )
      dstData[dstIdx + 2] = Math.round(
        srcData[i00 + 2] * w00 +
          srcData[i10 + 2] * w10 +
          srcData[i01 + 2] * w01 +
          srcData[i11 + 2] * w11,
      )
      dstData[dstIdx + 3] = 255
    }
  }

  outCtx.putImageData(dstImage, 0, 0)
  return rotateCanvas(outCanvas, rotationDeg)
}

function boxBlurFloat(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const temp = new Float32Array(width * height)
  const dst = new Float32Array(width * height)
  const win = radius * 2 + 1

  for (let y = 0; y < height; y += 1) {
    const row = y * width
    let sum = 0
    for (let dx = -radius; dx <= radius; dx += 1) {
      sum += src[row + Math.min(width - 1, Math.max(0, dx))]
    }
    for (let x = 0; x < width; x += 1) {
      temp[row + x] = sum / win
      const addX = Math.min(width - 1, x + radius + 1)
      const subX = Math.max(0, x - radius)
      sum += src[row + addX] - src[row + subX]
    }
  }

  for (let x = 0; x < width; x += 1) {
    let sum = 0
    for (let dy = -radius; dy <= radius; dy += 1) {
      sum += temp[Math.min(height - 1, Math.max(0, dy)) * width + x]
    }
    for (let y = 0; y < height; y += 1) {
      dst[y * width + x] = sum / win
      const addY = Math.min(height - 1, y + radius + 1)
      const subY = Math.max(0, y - radius)
      sum += temp[addY * width + x] - temp[subY * width + x]
    }
  }

  return dst
}

function percentileStretchLut(values: Uint8ClampedArray, lowPct: number, highPct: number): Uint8ClampedArray {
  const hist = new Int32Array(256)
  for (let i = 0; i < values.length; i += 1) {
    hist[values[i]] += 1
  }
  const total = values.length
  const lowTarget = Math.floor(total * lowPct)
  const highTarget = Math.floor(total * highPct)

  let lowBin = 0
  let acc = 0
  for (let i = 0; i < 256; i += 1) {
    acc += hist[i]
    if (acc >= lowTarget) {
      lowBin = i
      break
    }
  }

  let highBin = 255
  acc = 0
  for (let i = 255; i >= 0; i -= 1) {
    acc += hist[255 - i]
    if (acc >= total - highTarget) {
      highBin = 255 - (255 - i)
      break
    }
  }

  if (highBin <= lowBin + 12) {
    lowBin = Math.max(0, Math.min(200, lowBin))
    highBin = Math.min(255, lowBin + 40)
  }

  const lut = new Uint8ClampedArray(256)
  const span = highBin - lowBin
  for (let i = 0; i < 256; i += 1) {
    const v = ((i - lowBin) / span) * 255
    lut[i] = v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v)
  }
  return lut
}

/**
 * Applies genuine client-side document enhancement filters:
 * - `original`: clean unmodified warp
 * - `magic`: uneven lighting / shadow division + contrast boost + unsharp (preserves color stamps/ink)
 * - `grayscale`: balanced luminance + auto levels stretch
 * - `bw`: integral-image adaptive threshold for razor-sharp black-on-white documents
 */
export function applyDocumentFilter(
  sourceCanvas: HTMLCanvasElement,
  filter: DocFilterId,
): HTMLCanvasElement {
  const w = sourceCanvas.width
  const h = sourceCanvas.height
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const outCtx = out.getContext('2d')
  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true })
  if (!outCtx || !srcCtx) {
    out.width = 0
    out.height = 0
    throw new Error('Konteks 2D Canvas tidak tersedia saat menerapkan filter dokumen.')
  }

  if (filter === 'original') {
    outCtx.drawImage(sourceCanvas, 0, 0)
    return out
  }

  const srcImg = srcCtx.getImageData(0, 0, w, h)
  const src = srcImg.data
  const dstImg = outCtx.createImageData(w, h)
  const dst = dstImg.data
  const count = w * h

  if (filter === 'grayscale') {
    const lumArr = new Uint8ClampedArray(count)
    for (let i = 0; i < count; i += 1) {
      const p = i * 4
      lumArr[i] = Math.round(0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2])
    }
    const lut = percentileStretchLut(lumArr, 0.02, 0.96)
    for (let i = 0; i < count; i += 1) {
      const p = i * 4
      const v = lut[lumArr[i]]
      dst[p] = v
      dst[p + 1] = v
      dst[p + 2] = v
      dst[p + 3] = 255
    }
    outCtx.putImageData(dstImg, 0, 0)
    return out
  }

  if (filter === 'bw') {
    // 2D summed-area table (integral image) over luminance for O(1) adaptive local threshold
    const lum = new Uint8ClampedArray(count)
    const integral = new Float64Array((w + 1) * (h + 1))

    for (let y = 0; y < h; y += 1) {
      let rowSum = 0
      const rowOff = y * w
      const intRow = (y + 1) * (w + 1)
      const prevRow = y * (w + 1)
      for (let x = 0; x < w; x += 1) {
        const p = (rowOff + x) * 4
        const l = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]
        lum[rowOff + x] = l
        rowSum += l
        integral[intRow + x + 1] = integral[prevRow + x + 1] + rowSum
      }
    }

    const r = Math.max(8, Math.min(28, Math.round(Math.min(w, h) * 0.024)))
    const offset = 11

    for (let y = 0; y < h; y += 1) {
      const y0 = Math.max(0, y - r)
      const y1 = Math.min(h - 1, y + r)
      const intY0 = y0 * (w + 1)
      const intY1 = (y1 + 1) * (w + 1)

      for (let x = 0; x < w; x += 1) {
        const x0 = Math.max(0, x - r)
        const x1 = Math.min(w - 1, x + r)
        const boxArea = (x1 - x0 + 1) * (y1 - y0 + 1)
        const boxSum =
          integral[intY1 + x1 + 1] -
          integral[intY0 + x1 + 1] -
          integral[intY1 + x0] +
          integral[intY0 + x0]
        const localMean = boxSum / boxArea
        const curLum = lum[y * w + x]
        const bwVal = curLum < localMean - offset ? 0 : 255
        const p = (y * w + x) * 4
        dst[p] = bwVal
        dst[p + 1] = bwVal
        dst[p + 2] = bwVal
        dst[p + 3] = 255
      }
    }

    outCtx.putImageData(dstImg, 0, 0)
    return out
  }

  // 'magic': Illumination normalization (shadow removal) + color preservation + crisp contrast
  const bgScale = Math.min(1, 180 / Math.max(w, h))
  const bw = Math.max(16, Math.round(w * bgScale))
  const bh = Math.max(16, Math.round(h * bgScale))
  const smallLum = new Float32Array(bw * bh)

  for (let by = 0; by < bh; by += 1) {
    const sy = Math.min(h - 1, Math.floor((by + 0.5) * (h / bh)))
    for (let bx = 0; bx < bw; bx += 1) {
      const sx = Math.min(w - 1, Math.floor((bx + 0.5) * (w / bw)))
      const p = (sy * w + sx) * 4
      smallLum[by * bw + bx] = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]
    }
  }

  const smooth1 = boxBlurFloat(smallLum, bw, bh, Math.max(4, Math.round(Math.min(bw, bh) * 0.08)))
  const bgGrid = boxBlurFloat(smooth1, bw, bh, Math.max(4, Math.round(Math.min(bw, bh) * 0.08)))

  const normLum = new Uint8ClampedArray(count)
  const tempRgb = new Uint8ClampedArray(count * 3)

  for (let y = 0; y < h; y += 1) {
    const fby = ((y + 0.5) * bh) / h - 0.5
    const by0 = Math.min(bh - 1, Math.max(0, Math.floor(fby)))
    const by1 = Math.min(bh - 1, by0 + 1)
    const wy = fby - by0

    for (let x = 0; x < w; x += 1) {
      const fbx = ((x + 0.5) * bw) / w - 0.5
      const bx0 = Math.min(bw - 1, Math.max(0, Math.floor(fbx)))
      const bx1 = Math.min(bw - 1, bx0 + 1)
      const wx = fbx - bx0

      const bgEst = Math.max(
        42,
        bgGrid[by0 * bw + bx0] * (1 - wx) * (1 - wy) +
          bgGrid[by0 * bw + bx1] * wx * (1 - wy) +
          bgGrid[by1 * bw + bx0] * (1 - wx) * wy +
          bgGrid[by1 * bw + bx1] * wx * wy,
      )

      const i = y * w + x
      const p4 = i * 4
      const p3 = i * 3
      const gain = 244 / bgEst

      const nr = Math.min(255, Math.max(0, Math.round(src[p4] * gain)))
      const ng = Math.min(255, Math.max(0, Math.round(src[p4 + 1] * gain)))
      const nb = Math.min(255, Math.max(0, Math.round(src[p4 + 2] * gain)))

      tempRgb[p3] = nr
      tempRgb[p3 + 1] = ng
      tempRgb[p3 + 2] = nb
      normLum[i] = Math.round(0.299 * nr + 0.587 * ng + 0.114 * nb)
    }
  }

  // Contrast stretch luminance smoothly (crush shadows slightly, keep bright paper clean white)
  for (let i = 0; i < count; i += 1) {
    const p3 = i * 3
    const p4 = i * 4
    const curL = normLum[i]
    const stretchedL = Math.min(255, Math.max(0, ((curL - 18) / (236 - 18)) * 255))
    const scaleL = curL > 1 ? stretchedL / curL : 0

    dst[p4] = Math.min(255, Math.max(0, Math.round(tempRgb[p3] * scaleL)))
    dst[p4 + 1] = Math.min(255, Math.max(0, Math.round(tempRgb[p3 + 1] * scaleL)))
    dst[p4 + 2] = Math.min(255, Math.max(0, Math.round(tempRgb[p3 + 2] * scaleL)))
    dst[p4 + 3] = 255
  }

  outCtx.putImageData(dstImg, 0, 0)
  return out
}

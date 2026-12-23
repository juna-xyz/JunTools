import { tr } from '../locale'
export interface Point2D {
  x: number
  y: number
}

/** Normalized [0..1] quadrilateral points ordered clockwise as [TL, TR, BR, BL]. */
export type DocQuad = [Point2D, Point2D, Point2D, Point2D]

export type DocFilterId = 'original' | 'magic' | 'grayscale' | 'bw'

export type StandardPaperSizeId = 'a4' | 'f4' | 'letter' | 'id-card'
export type DocPaperSizePreset = 'auto' | StandardPaperSizeId | 'free'

export interface DocPaperSizeSpec {
  id: StandardPaperSizeId
  labelId: string
  labelEn: string
  mmWidth: number
  mmHeight: number
  portraitAspect: number
  pdfPortraitPts: readonly [number, number]
}

const MM_TO_PT = 72 / 25.4

export const DOC_PAPER_SIZES: Record<StandardPaperSizeId, DocPaperSizeSpec> = {
  a4: {
    id: 'a4',
    labelId: 'A4 (210×297 mm)',
    labelEn: 'A4 (210×297 mm)',
    mmWidth: 210,
    mmHeight: 297,
    portraitAspect: 210 / 297,
    pdfPortraitPts: [Number((210 * MM_TO_PT).toFixed(2)), Number((297 * MM_TO_PT).toFixed(2))],
  },
  f4: {
    id: 'f4',
    labelId: 'F4 / Folio (215×330 mm)',
    labelEn: 'F4 / Folio (215×330 mm)',
    mmWidth: 215,
    mmHeight: 330,
    portraitAspect: 215 / 330,
    pdfPortraitPts: [Number((215 * MM_TO_PT).toFixed(2)), Number((330 * MM_TO_PT).toFixed(2))],
  },
  letter: {
    id: 'letter',
    labelId: 'Letter (216×279 mm)',
    labelEn: 'Letter (216×279 mm)',
    mmWidth: 215.9,
    mmHeight: 279.4,
    portraitAspect: 215.9 / 279.4,
    pdfPortraitPts: [612, 792],
  },
  'id-card': {
    id: 'id-card',
    labelId: 'Kartu ID / KTP',
    labelEn: 'ID Card / KTP',
    mmWidth: 53.98,
    mmHeight: 85.6,
    portraitAspect: 53.98 / 85.6,
    pdfPortraitPts: [
      Number((53.98 * MM_TO_PT).toFixed(2)),
      Number((85.6 * MM_TO_PT).toFixed(2)),
    ],
  },
}

export interface ResolvedAspectRatio {
  aspect: number
  matchedPaperSize: StandardPaperSizeId | null
  snapped: boolean
}

/** Wide enough for long receipts and screenshots; beyond this a quad is a sliver, not a page. */
function clampAspect(aspect: number): number {
  return Math.min(7, Math.max(0.05, aspect))
}

/**
 * Resolves output aspect ratio (W/H) for warped documents. When preset is `'auto'`,
 * projective ratios within +-8.5% of A4 / F4 / Letter / ID Card snap cleanly to exact
 * physical dimensions while preserving portrait/landscape orientation. `snapTolerance` is tighter for
 * a whole photo without a detected page: a 3:4 camera frame is not a Letter sheet.
 */
export function resolveDocumentAspectRatio(
  rawAspect: number,
  preset: DocPaperSizePreset = 'auto',
  snapTolerance: number = 0.085,
): ResolvedAspectRatio {
  const clampedRaw = clampAspect(Number.isFinite(rawAspect) ? rawAspect : 0.7071)
  const isLandscape = clampedRaw > 1.02

  if (preset === 'free') {
    return { aspect: clampedRaw, matchedPaperSize: null, snapped: false }
  }

  if (preset !== 'auto') {
    const spec = DOC_PAPER_SIZES[preset]
    return {
      aspect: isLandscape ? 1 / spec.portraitAspect : spec.portraitAspect,
      matchedPaperSize: spec.id,
      snapped: true,
    }
  }

  const portraitMeasured = clampedRaw > 1 ? 1 / clampedRaw : clampedRaw
  const orderedIds: StandardPaperSizeId[] = ['a4', 'f4', 'letter', 'id-card']
  let bestSpec: DocPaperSizeSpec | null = null
  let bestRelDiff = Number.POSITIVE_INFINITY

  for (const id of orderedIds) {
    const spec = DOC_PAPER_SIZES[id]
    const relDiff = Math.abs(portraitMeasured - spec.portraitAspect) / spec.portraitAspect
    if (relDiff < bestRelDiff) {
      bestRelDiff = relDiff
      bestSpec = spec
    }
  }

  if (bestSpec && bestRelDiff <= snapTolerance) {
    if (bestSpec.id === 'id-card' && !isLandscape) {
      const f4Spec = DOC_PAPER_SIZES.f4
      const f4Diff = Math.abs(portraitMeasured - f4Spec.portraitAspect) / f4Spec.portraitAspect
      if (f4Diff <= snapTolerance && f4Diff - bestRelDiff < 0.018) {
        bestSpec = f4Spec
      }
    } else if (bestSpec.id === 'f4' && isLandscape) {
      const idSpec = DOC_PAPER_SIZES['id-card']
      const idDiff = Math.abs(portraitMeasured - idSpec.portraitAspect) / idSpec.portraitAspect
      if (idDiff <= snapTolerance && idDiff - bestRelDiff < 0.018) {
        bestSpec = idSpec
      }
    }

    return {
      aspect: isLandscape ? 1 / bestSpec.portraitAspect : bestSpec.portraitAspect,
      matchedPaperSize: bestSpec.id,
      snapped: true,
    }
  }

  return {
    aspect: clampedRaw,
    matchedPaperSize: null,
    snapped: false,
  }
}

export interface QuadDetectionResult {
  quad: DocQuad | null
  confidence: number
  coverageRatio: number
  isLowLight?: boolean
  meanLuminance?: number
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
 * Validates all 4 cyclic shifts against horizontal/vertical midpoint alignment so
 * mildly tilted documents of any aspect ratio never get 90°-swapped.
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

  // Verify clockwise orientation in Y-down coordinates via shoelace signed area
  let signed = 0
  for (let i = 0; i < 4; i += 1) {
    const p1 = four[i]
    const p2 = four[(i + 1) % 4]
    signed += p1.x * p2.y - p2.x * p1.y
  }
  const cw: Point2D[] = signed < 0 ? [four[0], four[3], four[2], four[1]] : four

  // Pick the cyclic rotation matching upright/mildly-tilted [TL, TR, BR, BL]:
  // top midpoint y < bottom midpoint y, left midpoint x < right midpoint x,
  // maximizing unit horizontal + vertical alignment (2*cos(theta) vs +-2*sin(theta)).
  let bestValidIdx = -1
  let bestValidScore = -Infinity
  let bestFallbackIdx = 0
  let bestFallbackScore = -Infinity

  for (let r = 0; r < 4; r += 1) {
    const tl = cw[r]
    const tr = cw[(r + 1) % 4]
    const br = cw[(r + 2) % 4]
    const bl = cw[(r + 3) % 4]

    const topMidX = (tl.x + tr.x) * 0.5
    const topMidY = (tl.y + tr.y) * 0.5
    const bottomMidX = (bl.x + br.x) * 0.5
    const bottomMidY = (bl.y + br.y) * 0.5
    const leftMidX = (tl.x + bl.x) * 0.5
    const leftMidY = (tl.y + bl.y) * 0.5
    const rightMidX = (tr.x + br.x) * 0.5
    const rightMidY = (tr.y + br.y) * 0.5

    const hx = rightMidX - leftMidX
    const hy = rightMidY - leftMidY
    const vx = bottomMidX - topMidX
    const vy = bottomMidY - topMidY
    const hLen = Math.hypot(hx, hy)
    const vLen = Math.hypot(vx, vy)
    const ux = hLen > 1e-6 ? hx / hLen : 0
    const vyUnit = vLen > 1e-6 ? vy / vLen : 0
    const score = ux + vyUnit - (tl.x + tl.y) * 1e-4

    if (score > bestFallbackScore) {
      bestFallbackScore = score
      bestFallbackIdx = r
    }

    if (topMidY < bottomMidY && leftMidX < rightMidX && score > bestValidScore) {
      bestValidScore = score
      bestValidIdx = r
    }
  }

  const pickIdx = bestValidIdx >= 0 ? bestValidIdx : bestFallbackIdx
  return [
    cw[pickIdx],
    cw[(pickIdx + 1) % 4],
    cw[(pickIdx + 2) % 4],
    cw[(pickIdx + 3) % 4],
  ]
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

export function validateQuadGeometry(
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

function computeSobelMagnitude(
  field: Float32Array,
  gw: number,
  gh: number,
): { grad: Float32Array; maxGrad: number } {
  const grad = new Float32Array(gw * gh)
  let maxGrad = 0
  for (let y = 1; y < gh - 1; y += 1) {
    const ym = (y - 1) * gw
    const yc = y * gw
    const yp = (y + 1) * gw
    for (let x = 1; x < gw - 1; x += 1) {
      const i00 = field[ym + x - 1]
      const i01 = field[ym + x]
      const i02 = field[ym + x + 1]
      const i10 = field[yc + x - 1]
      const i12 = field[yc + x + 1]
      const i20 = field[yp + x - 1]
      const i21 = field[yp + x]
      const i22 = field[yp + x + 1]

      const gx = -i00 + i02 - 2 * i10 + 2 * i12 - i20 + i22
      const gy = -i00 - 2 * i01 - i02 + i20 + 2 * i21 + i22
      const mag = Math.hypot(gx, gy)
      grad[yc + x] = mag
      if (mag > maxGrad) maxGrad = mag
    }
  }
  return { grad, maxGrad }
}

function morphClose3x3(mask: Uint8Array, gw: number, gh: number): Uint8Array {
  const total = gw * gh
  const dilated = new Uint8Array(total)
  for (let y = 0; y < gh; y += 1) {
    const y0 = y > 0 ? y - 1 : 0
    const y2 = y + 1 < gh ? y + 1 : gh - 1
    for (let x = 0; x < gw; x += 1) {
      const x0 = x > 0 ? x - 1 : 0
      const x2 = x + 1 < gw ? x + 1 : gw - 1
      let hit = 0
      for (let ky = y0; ky <= y2 && hit === 0; ky += 1) {
        const row = ky * gw
        for (let kx = x0; kx <= x2; kx += 1) {
          if (mask[row + kx] === 1) {
            hit = 1
            break
          }
        }
      }
      dilated[y * gw + x] = hit
    }
  }

  const closed = new Uint8Array(total)
  for (let y = 0; y < gh; y += 1) {
    const y0 = y > 0 ? y - 1 : 0
    const y2 = y + 1 < gh ? y + 1 : gh - 1
    for (let x = 0; x < gw; x += 1) {
      if (dilated[y * gw + x] === 0) continue
      const x0 = x > 0 ? x - 1 : 0
      const x2 = x + 1 < gw ? x + 1 : gw - 1
      let keep = 1
      for (let ky = y0; ky <= y2 && keep === 1; ky += 1) {
        const row = ky * gw
        for (let kx = x0; kx <= x2; kx += 1) {
          if (dilated[row + kx] === 0) {
            keep = 0
            break
          }
        }
      }
      closed[y * gw + x] = keep
    }
  }

  return closed
}

interface Line2D {
  a: number
  b: number
  c: number
}

function lineFromTwoPoints(p1: Point2D, p2: Point2D): Line2D | null {
  const dx = p2.x - p1.x
  const dy = p2.y - p1.y
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return null
  const a = -dy / len
  const b = dx / len
  return { a, b, c: -(a * p1.x + b * p1.y) }
}

function sampleGradBilinear(
  grad: Float32Array,
  gw: number,
  gh: number,
  fx: number,
  fy: number,
): number {
  if (fx < 1 || fx > gw - 2 || fy < 1 || fy > gh - 2) return 0
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(gw - 2, x0 + 1)
  const y1 = Math.min(gh - 2, y0 + 1)
  const tx = fx - x0
  const ty = fy - y0
  const r0 = y0 * gw
  const r1 = y1 * gw
  const v00 = grad[r0 + x0]
  const v10 = grad[r0 + x1]
  const v01 = grad[r1 + x0]
  const v11 = grad[r1 + x1]
  return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty
}

function fitOrthogonalTLS(
  samples: ReadonlyArray<{ x: number; y: number }>,
  weights: readonly number[],
): Line2D | null {
  let wSum = 0
  let mx = 0
  let my = 0
  for (let i = 0; i < samples.length; i += 1) {
    const w = weights[i]
    if (w <= 0) continue
    wSum += w
    mx += w * samples[i].x
    my += w * samples[i].y
  }
  if (wSum <= 1e-9) return null
  mx /= wSum
  my /= wSum

  let cxx = 0
  let cyy = 0
  let cxy = 0
  for (let i = 0; i < samples.length; i += 1) {
    const w = weights[i]
    if (w <= 0) continue
    const dx = samples[i].x - mx
    const dy = samples[i].y - my
    cxx += w * dx * dx
    cyy += w * dy * dy
    cxy += w * dx * dy
  }

  const trace = cxx + cyy
  if (trace <= 1e-9) return null
  const diff = cxx - cyy
  const disc = Math.hypot(diff, 2 * cxy)
  if (disc <= 1e-9) return null

  const tx = diff >= 0 ? diff + disc : 2 * cxy
  const ty = diff >= 0 ? 2 * cxy : -diff + disc
  const tLen = Math.hypot(tx, ty)
  if (tLen <= 1e-9) return null

  const ux = tx / tLen
  const uy = ty / tLen
  const a = -uy
  const b = ux
  return { a, b, c: -(a * mx + b * my) }
}

function fitWeightedLineIRLS(
  samples: ReadonlyArray<{ x: number; y: number; weight: number }>,
): Line2D | null {
  if (samples.length < 2) return null
  const weights = samples.map((s) => s.weight)
  let line = fitOrthogonalTLS(samples, weights)
  if (!line) return null

  for (let iter = 0; iter < 3; iter += 1) {
    const res = samples.map((s) => Math.abs(line!.a * s.x + line!.b * s.y + line!.c))
    const sorted = res.slice().sort((u, v) => u - v)
    const medR = sorted[Math.floor(sorted.length / 2)]
    const mad = Math.max(0.38, 1.4826 * medR)
    const huberK = Math.max(0.55, Math.min(2.0, 1.345 * mad))

    for (let i = 0; i < samples.length; i += 1) {
      const r = res[i]
      const huber = r <= huberK ? 1 : r > huberK * 2.5 ? (huberK / r) * 0.2 : huberK / r
      weights[i] = samples[i].weight * huber
    }

    const updated = fitOrthogonalTLS(samples, weights)
    if (!updated) break
    line = updated
  }

  return line
}

/**
 * Refines 4 hull corners via 11-point parabolic sub-pixel Sobel gradient peak search
 * along each edge normal, Huber-IRLS weighted line fitting (`a*x + b*y + c = 0`),
 * and 4 exact line-line intersections clamped within +-0.032 normalized.
 */
function refineQuadEdges(
  quad: DocQuad,
  grad: Float32Array,
  maxGrad: number,
  gw: number,
  gh: number,
  maxNormalRadius: number = 4,
  maxCornerShift: number = 0.032,
  minArea: number = 0.08,
): DocQuad {
  if (maxGrad < 20) return quad
  const radius = Math.max(1, Math.min(6, Math.round(maxNormalRadius)))
  const minPeak = Math.max(16, Math.min(48, maxGrad * 0.16))
  const sampleCount = 11
  const winLen = radius * 2 + 1
  const normalVals = new Float32Array(winLen)
  const gridPts: Point2D[] = quad.map((p) => ({
    x: p.x * gw - 0.5,
    y: p.y * gh - 0.5,
  }))
  const edgeLines: Array<Line2D | null> = [null, null, null, null]
  const cosMaxTilt = Math.cos((15 * Math.PI) / 180)

  for (let e = 0; e < 4; e += 1) {
    const pA = gridPts[e]
    const pB = gridPts[(e + 1) % 4]
    const baseLine = lineFromTwoPoints(pA, pB)
    edgeLines[e] = baseLine

    const ex = pB.x - pA.x
    const ey = pB.y - pA.y
    const len = Math.hypot(ex, ey)
    if (len < 12 || !baseLine) continue

    const nx = -ey / len
    const ny = ex / len
    const samples: Array<{ x: number; y: number; weight: number; u: number }> = []

    for (let s = 1; s <= sampleCount; s += 1) {
      const u = s / (sampleCount + 1)
      const px = pA.x + ex * u
      const py = pA.y + ey * u

      let bestIdx = radius
      let bestMag = -1
      let bestWeightedMag = -1
      for (let d = -radius; d <= radius; d += 1) {
        const mag = sampleGradBilinear(grad, gw, gh, px + nx * d, py + ny * d)
        const k = d + radius
        normalVals[k] = mag
        const weightedMag = mag * (1 - 0.08 * Math.abs(d))
        if (weightedMag > bestWeightedMag) {
          bestWeightedMag = weightedMag
          bestMag = mag
          bestIdx = k
        }
      }

      if (bestMag < minPeak) continue

      let delta = 0
      if (bestIdx > 0 && bestIdx < winLen - 1) {
        const yL = normalVals[bestIdx - 1]
        const yC = normalVals[bestIdx]
        const yR = normalVals[bestIdx + 1]
        const denom = 2 * (yL - 2 * yC + yR)
        if (denom < -1e-6) {
          delta = Math.max(-0.5, Math.min(0.5, (yL - yR) / denom))
        }
      }

      const dSub = bestIdx - radius + delta
      samples.push({
        x: px + nx * dSub,
        y: py + ny * dSub,
        weight: Math.min(bestMag, minPeak * 2.4),
        u,
      })
    }

    if (samples.length < 5) continue
    const spanU = samples[samples.length - 1].u - samples[0].u
    if (spanU < 0.35) continue

    const fitted = fitWeightedLineIRLS(samples)
    if (!fitted) continue

    const alignCos = Math.abs(fitted.a * nx + fitted.b * ny)
    if (alignCos >= cosMaxTilt) {
      edgeLines[e] = fitted
    }
  }

  const refinedPts: Point2D[] = []
  for (let i = 0; i < 4; i += 1) {
    const lPrev = edgeLines[(i + 3) % 4]
    const lNext = edgeLines[i]
    let nextX = quad[i].x
    let nextY = quad[i].y

    if (lPrev && lNext) {
      const det = lPrev.a * lNext.b - lNext.a * lPrev.b
      if (Math.abs(det) > 1e-5) {
        const ix = (lPrev.b * lNext.c - lNext.b * lPrev.c) / det
        const iy = (lPrev.c * lNext.a - lNext.c * lPrev.a) / det
        const normX = (ix + 0.5) / gw
        const normY = (iy + 0.5) / gh
        if (Number.isFinite(normX) && Number.isFinite(normY)) {
          const dx = Math.max(-maxCornerShift, Math.min(maxCornerShift, normX - quad[i].x))
          const dy = Math.max(-maxCornerShift, Math.min(maxCornerShift, normY - quad[i].y))
          nextX = clamp01(quad[i].x + dx)
          nextY = clamp01(quad[i].y + dy)
        }
      }
    }

    refinedPts.push({ x: nextX, y: nextY })
  }

  const ordered = orderQuadPoints(refinedPts)
  const check = validateQuadGeometry(ordered, 30, 150, minArea, 0.99)
  return check.valid ? ordered : quad
}

/**
 * Coarse-to-fine sub-pixel corner refinement on high-resolution luma gradients. Detection grids
 * (128–280 px) leave ±0.5–1 % corner error (15–40 px on a 12 MP photo), which shows up as tilted,
 * trapezoidal page edges after the warp; re-fitting each edge at 640 px then 1600 px removes it.
 */
export function refineQuadHighRes(
  quad: DocQuad,
  source: HTMLCanvasElement,
  coarsePass: boolean = true,
): DocQuad {
  let refined = quad
  // The ±1 % coarse pass is only for coarse CV/live quads; already-snapped AI quads (~0.1 % error)
  // get the ±0.3 % fine pass alone so a strong nearby seam/table edge cannot capture the page edge.
  const passes = (
    [
      [640, 6, 0.012],
      [1600, 5, 0.004],
    ] as const
  ).slice(coarsePass ? 0 : 1)
  for (const [grid, radius, maxShift] of passes) {
    const scale = Math.min(1, grid / Math.max(source.width, source.height))
    const gw = Math.max(24, Math.round(source.width * scale))
    const gh = Math.max(24, Math.round(source.height * scale))
    const tmp = document.createElement('canvas')
    tmp.width = gw
    tmp.height = gh
    let pixels: Uint8ClampedArray
    try {
      const ctx = tmp.getContext('2d', { willReadFrequently: true })
      if (!ctx) return refined
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(source, 0, 0, gw, gh)
      pixels = ctx.getImageData(0, 0, gw, gh).data
    } finally {
      tmp.width = 0
      tmp.height = 0
    }
    const luma = new Float32Array(gw * gh)
    for (let i = 0; i < luma.length; i += 1) {
      luma[i] = 0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2]
    }
    const { grad, maxGrad } = computeSobelMagnitude(luma, gw, gh)
    refined = refineQuadEdges(refined, grad, maxGrad, gw, gh, radius, maxShift, 0.02)
  }
  return refined
}

function quadCoarseIoU(a: DocQuad, b: DocQuad, gw = 48, gh = 48): number {
  let inter = 0
  let union = 0
  for (let y = 0; y < gh; y += 1) {
    const py = (y + 0.5) / gh
    for (let x = 0; x < gw; x += 1) {
      const px = (x + 0.5) / gw
      const inA = pointInConvexQuad(px, py, a)
      const inB = pointInConvexQuad(px, py, b)
      if (inA && inB) inter += 1
      if (inA || inB) union += 1
    }
  }
  return union > 0 ? inter / union : 0
}

/**
 * Tightly snaps AI-predicted document corners toward local high-gradient paper boundaries
 * (<= +-maxShiftNorm) while rejecting shifts that reduce edge support or drift far from AI prediction.
 */
export function snapAiQuadToEdges(
  quad: DocQuad,
  sourceCanvas: HTMLCanvasElement,
  maxShiftNorm: number = 0.022,
): DocQuad {
  const srcW = sourceCanvas.width
  const srcH = sourceCanvas.height
  if (srcW < 24 || srcH < 24) return quad

  const maxGrid = 192
  const scale = Math.min(1, maxGrid / Math.max(srcW, srcH))
  const gw = Math.max(24, Math.round(srcW * scale))
  const gh = Math.max(24, Math.round(srcH * scale))
  const total = gw * gh

  const tmp = document.createElement('canvas')
  tmp.width = gw
  tmp.height = gh
  let pixels: Uint8ClampedArray
  try {
    const ctx = tmp.getContext('2d', { willReadFrequently: true })
    if (!ctx) return quad
    ctx.drawImage(sourceCanvas, 0, 0, gw, gh)
    pixels = ctx.getImageData(0, 0, gw, gh).data
  } finally {
    tmp.width = 0
    tmp.height = 0
  }

  const luma = new Float32Array(total)
  const chroma = new Float32Array(total)
  for (let i = 0; i < total; i += 1) {
    const p = i * 4
    const r = pixels[p]
    const g = pixels[p + 1]
    const b = pixels[p + 2]
    luma[i] = 0.299 * r + 0.587 * g + 0.114 * b
    chroma[i] = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(b - r))
  }

  const blurred = new Float32Array(total)
  for (let y = 0; y < gh; y += 1) {
    const ym = Math.max(0, y - 1)
    const yp = Math.min(gh - 1, y + 1)
    for (let x = 0; x < gw; x += 1) {
      const xm = Math.max(0, x - 1)
      const xp = Math.min(gw - 1, x + 1)
      blurred[y * gw + x] =
        (luma[ym * gw + xm] +
          2 * luma[ym * gw + x] +
          luma[ym * gw + xp] +
          2 * luma[y * gw + xm] +
          4 * luma[y * gw + x] +
          2 * luma[y * gw + xp] +
          luma[yp * gw + xm] +
          2 * luma[yp * gw + x] +
          luma[yp * gw + xp]) /
        16
    }
  }

  const { grad: lumaGrad } = computeSobelMagnitude(blurred, gw, gh)
  const { grad: chromaGrad } = computeSobelMagnitude(chroma, gw, gh)
  const combinedGrad = new Float32Array(total)
  let maxCombined = 0
  for (let i = 0; i < total; i += 1) {
    const val = lumaGrad[i] + 1.15 * chromaGrad[i]
    combinedGrad[i] = val
    if (val > maxCombined) maxCombined = val
  }
  if (maxCombined < 18) return quad

  const snapped = refineQuadEdges(quad, combinedGrad, maxCombined, gw, gh, 3, maxShiftNorm, 0.03)
  for (let i = 0; i < 4; i += 1) {
    if (dist(snapped[i], quad[i]) > maxShiftNorm * 1.45) {
      return quad
    }
  }
  if (!validateQuadGeometry(snapped, 32, 148, 0.03, 0.99).valid) {
    return quad
  }
  if (quadCoarseIoU(quad, snapped) < 0.84) {
    return quad
  }

  const thresh = Math.max(14, maxCombined * 0.14)
  const rawSupport = measurePerimeterEdgeSupport(quad, combinedGrad, thresh, gw, gh)
  const snappedSupport = measurePerimeterEdgeSupport(snapped, combinedGrad, thresh, gw, gh)
  return snappedSupport >= rawSupport * 0.92 ? snapped : quad
}

function measurePerimeterEdgeSupport(
  quad: DocQuad,
  grad: Float32Array,
  threshold: number,
  gw: number,
  gh: number,
): number {
  let supported = 0
  const totalSamples = 40
  for (let e = 0; e < 4; e += 1) {
    const a = quad[e]
    const b = quad[(e + 1) % 4]
    for (let s = 0; s < 10; s += 1) {
      const t = (s + 0.5) / 10
      const gx = Math.round((a.x + (b.x - a.x) * t) * gw)
      const gy = Math.round((a.y + (b.y - a.y) * t) * gh)
      let localMax = 0
      for (let dy = -2; dy <= 2; dy += 1) {
        const sy = Math.min(gh - 1, Math.max(0, gy + dy))
        const row = sy * gw
        for (let dx = -2; dx <= 2; dx += 1) {
          const sx = Math.min(gw - 1, Math.max(0, gx + dx))
          const m = grad[row + sx]
          if (m > localMax) localMax = m
        }
      }
      if (localMax >= threshold) {
        supported += 1
      }
    }
  }
  return supported / totalSamples
}

interface ScoredQuadCandidate {
  quad: DocQuad
  confidence: number
  coverageRatio: number
  score: number
}

function evaluateBinaryMaskCandidates(
  mask: Uint8Array,
  totalPixels: number,
  gw: number,
  gh: number,
  grad: Float32Array,
  maxGrad: number,
  edgeThreshold: number,
  separationScore: number,
  out: ScoredQuadCandidate[],
): void {
  const compId = new Int32Array(totalPixels)
  const queue = new Int32Array(totalPixels)
  const candidates: Array<{ id: number; area: number; score: number }> = []
  let nextId = 1

  for (let start = 0; start < totalPixels; start += 1) {
    if (mask[start] === 0 || compId[start] !== 0) continue
    const id = nextId
    nextId += 1
    let head = 0
    let tail = 0
    let sumX = 0
    let sumY = 0
    queue[tail++] = start
    compId[start] = id

    while (head < tail) {
      const cur = queue[head++]
      const cx = cur % gw
      const cy = (cur - cx) / gw
      sumX += cx
      sumY += cy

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

    const compRatio = tail / totalPixels
    if (compRatio >= 0.06 && compRatio <= 0.94) {
      const centroidX = sumX / tail / gw
      const centroidY = sumY / tail / gh
      const centerDist = Math.hypot(centroidX - 0.5, centroidY - 0.5)
      const centerWeight = Math.max(0, 1 - centerDist / 0.72)
      candidates.push({ id, area: tail, score: tail * (0.65 + 0.35 * centerWeight) })
    }
  }

  candidates.sort((a, b) => b.score - a.score)

  for (let c = 0; c < Math.min(3, candidates.length); c += 1) {
    const bestComp = candidates[c].id
    const bestArea = candidates[c].area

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
    if (!reduced) continue

    const baseOrdered = orderQuadPoints(reduced)
    const baseGeom = validateQuadGeometry(baseOrdered, 30, 150, 0.06, 0.96)
    if (!baseGeom.valid) continue

    const computeCompIoU = (candQuad: DocQuad): number => {
      let inter = 0
      let quadPixels = 0
      for (let y = 0; y < gh; y += 2) {
        const py = (y + 0.5) / gh
        for (let x = 0; x < gw; x += 2) {
          const px = (x + 0.5) / gw
          const inQ = pointInConvexQuad(px, py, candQuad)
          const inC = compId[y * gw + x] === bestComp
          if (inQ) quadPixels += 1
          if (inQ && inC) inter += 1
        }
      }
      const compSample = bestArea * 0.25
      const union = quadPixels + compSample - inter
      return union > 0 ? inter / union : 0
    }

    const baseIoU = computeCompIoU(baseOrdered)
    const refined = refineQuadEdges(baseOrdered, grad, maxGrad, gw, gh, 2, 0.022, 0.06)
    const refinedGeom = validateQuadGeometry(refined, 30, 150, 0.06, 0.96)
    const refinedIoU = refinedGeom.valid ? computeCompIoU(refined) : 0
    const acceptRefined = refinedGeom.valid && refinedIoU >= baseIoU - 0.02
    const finalQuad = acceptRefined ? refined : baseOrdered
    const finalAreaRatio = acceptRefined ? refinedGeom.areaRatio : baseGeom.areaRatio
    const iou = acceptRefined ? refinedIoU : baseIoU

    if (iou >= 0.62) {
      const support =
        maxGrad > 18 ? measurePerimeterEdgeSupport(finalQuad, grad, edgeThreshold, gw, gh) : iou
      const sepScore = Math.min(1, separationScore / 70)
      const confidence = Math.min(0.99, Math.max(0.55, 0.45 * iou + 0.3 * sepScore + 0.25 * support))
      const totalScore = 0.46 * iou + 0.34 * support + 0.2 * sepScore
      out.push({
        quad: finalQuad,
        confidence: Number(confidence.toFixed(2)),
        coverageRatio: Number(finalAreaRatio.toFixed(2)),
        score: totalScore,
      })
    }
  }
}

interface HoughLinePeak {
  theta: number
  rho: number
  votes: number
  line: Line2D
}

function detectHoughFourLineCandidates(
  signal: Float32Array,
  combinedGrad: Float32Array,
  edgeThreshold: number,
  maxCombined: number,
  gw: number,
  gh: number,
  out: ScoredQuadCandidate[],
): void {
  const THETA_BINS = 72
  const RHO_BINS = 104
  const diag = Math.hypot(gw, gh)
  const halfDiag = diag * 0.5
  const cx = gw * 0.5
  const cy = gh * 0.5
  const acc = new Float32Array(THETA_BINS * RHO_BINS)

  let count = 0
  for (let y = 2; y < gh - 2; y += 1) {
    const row = y * gw
    for (let x = 2; x < gw - 2; x += 1) {
      const mag = combinedGrad[row + x]
      if (mag < edgeThreshold) continue
      const gx = signal[row + x + 1] - signal[row + x - 1]
      const gy = signal[(y + 1) * gw + x] - signal[(y - 1) * gw + x]
      if (gx * gx + gy * gy < 4) continue

      let theta = Math.atan2(gy, gx)
      if (theta < 0) theta += Math.PI
      if (theta >= Math.PI) theta -= Math.PI
      const tbCenter = Math.floor((theta / Math.PI) * THETA_BINS) % THETA_BINS

      for (let dt = -1; dt <= 1; dt += 1) {
        const tb = (tbCenter + dt + THETA_BINS) % THETA_BINS
        const t = ((tb + 0.5) / THETA_BINS) * Math.PI
        const rho = (x - cx) * Math.cos(t) + (y - cy) * Math.sin(t)
        const rb = Math.round(((rho + halfDiag) / diag) * (RHO_BINS - 1))
        if (rb >= 0 && rb < RHO_BINS) {
          acc[tb * RHO_BINS + rb] += mag * (dt === 0 ? 1 : 0.5)
        }
      }
      count += 1
      if (count > 8000) break
    }
    if (count > 8000) break
  }

  if (count < 32) return

  const peaks: HoughLinePeak[] = []
  for (let tb = 0; tb < THETA_BINS; tb += 1) {
    for (let rb = 2; rb < RHO_BINS - 2; rb += 1) {
      const val = acc[tb * RHO_BINS + rb]
      if (val <= edgeThreshold * 4) continue
      let isMax = true
      for (let dt = -3; dt <= 3 && isMax; dt += 1) {
        const ntb = (tb + dt + THETA_BINS) % THETA_BINS
        // Across the θ=0/π wrap the same line has negated rho, so mirror the rho bin
        const wraps = tb + dt < 0 || tb + dt >= THETA_BINS
        for (let dr = -4; dr <= 4; dr += 1) {
          if (dt === 0 && dr === 0) continue
          const nrb = wraps ? RHO_BINS - 1 - (rb + dr) : rb + dr
          if (nrb < 0 || nrb >= RHO_BINS) continue
          if (acc[ntb * RHO_BINS + nrb] > val) {
            isMax = false
            break
          }
        }
      }
      if (isMax) {
        const theta = ((tb + 0.5) / THETA_BINS) * Math.PI
        const rho = (rb / (RHO_BINS - 1)) * diag - halfDiag
        const a = Math.cos(theta)
        const b = Math.sin(theta)
        const c = -(a * cx + b * cy + rho)
        peaks.push({ theta, rho, votes: val, line: { a, b, c } })
      }
    }
  }

  if (peaks.length < 4) return
  peaks.sort((a, b) => b.votes - a.votes)
  const top = peaks.slice(0, 12)
  const cosParallel = Math.cos((20 * Math.PI) / 180)
  const cosOrtho = Math.cos((54 * Math.PI) / 180)

  const parallelPairs: Array<[HoughLinePeak, HoughLinePeak]> = []
  for (let i = 0; i < top.length; i += 1) {
    for (let j = i + 1; j < top.length; j += 1) {
      const p1 = top[i]
      const p2 = top[j]
      const dot = p1.line.a * p2.line.a + p1.line.b * p2.line.b
      if (Math.abs(dot) < cosParallel) continue
      const sign = dot >= 0 ? 1 : -1
      const c2 = p2.line.c * sign
      const gap = Math.abs(
        p1.line.a * cx +
          p1.line.b * cy +
          p1.line.c -
          (p2.line.a * sign * cx + p2.line.b * sign * cy + c2),
      )
      if (gap >= 0.14 * diag) {
        parallelPairs.push([p1, p2])
      }
    }
  }

  let bestHough: ScoredQuadCandidate | null = null
  const maxPairs = Math.min(10, parallelPairs.length)
  for (let i = 0; i < maxPairs; i += 1) {
    const [p1a, p1b] = parallelPairs[i]
    for (let j = i + 1; j < maxPairs; j += 1) {
      const [p2a, p2b] = parallelPairs[j]
      const crossDot = p1a.line.a * p2a.line.a + p1a.line.b * p2a.line.b
      if (Math.abs(crossDot) > cosOrtho) continue

      const pairs: Array<[Line2D, Line2D]> = [
        [p1a.line, p2a.line],
        [p1a.line, p2b.line],
        [p1b.line, p2b.line],
        [p1b.line, p2a.line],
      ]
      const pts: Point2D[] = []
      let validPts = true
      for (const [l1, l2] of pairs) {
        const det = l1.a * l2.b - l2.a * l1.b
        if (Math.abs(det) < 1e-4) {
          validPts = false
          break
        }
        const ix = (l1.b * l2.c - l2.b * l1.c) / det
        const iy = (l1.c * l2.a - l2.c * l1.a) / det
        const nx = (ix + 0.5) / gw
        const ny = (iy + 0.5) / gh
        if (nx < -0.05 || nx > 1.05 || ny < -0.05 || ny > 1.05) {
          validPts = false
          break
        }
        pts.push({ x: clamp01(nx), y: clamp01(ny) })
      }
      if (!validPts || pts.length !== 4) continue

      const ordered = orderQuadPoints(pts)
      const geom = validateQuadGeometry(ordered, 38, 142, 0.08, 0.94)
      if (!geom.valid) continue

      const refined = refineQuadEdges(ordered, combinedGrad, maxCombined, gw, gh, 3, 0.025, 0.08)
      const refinedGeom = validateQuadGeometry(refined, 38, 142, 0.08, 0.94)
      const finalQuad = refinedGeom.valid ? refined : ordered
      const finalArea = refinedGeom.valid ? refinedGeom.areaRatio : geom.areaRatio

      const support = measurePerimeterEdgeSupport(
        finalQuad,
        combinedGrad,
        edgeThreshold * 0.72,
        gw,
        gh,
      )
      if (support >= 0.45) {
        const conf = Math.min(0.95, Math.max(0.58, 0.44 + 0.51 * support))
        const cand: ScoredQuadCandidate = {
          quad: finalQuad,
          confidence: Number(conf.toFixed(2)),
          coverageRatio: Number(finalArea.toFixed(2)),
          score: 0.62 * support + 0.22 * Math.min(1, finalArea / 0.65),
        }
        if (!bestHough || cand.score > bestHough.score) {
          bestHough = cand
        }
      }
    }
  }

  if (bestHough) {
    out.push(bestHough)
  }
}

function medianSorted(values: number[]): number {
  if (values.length === 0) return 0
  values.sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  return values.length % 2 === 0 ? (values[mid - 1] + values[mid]) * 0.5 : values[mid]
}

/**
 * Multi-strategy client-side document boundary detector:
 * 1) Adaptive Otsu luminance segmentation + morphology + IoU verification
 * 2) Border-color perceptual RGB distance segmentation (light/beige/textured desks)
 * 3) Gradient-guided 4-line Hough peak clustering (clean straight corners under glare/shadows)
 * 4) Chroma-augmented Sobel edge hull fallback
 */
export function detectDocumentQuad(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): QuadDetectionResult {
  if (width < 24 || height < 24 || rgba.length < width * height * 4) {
    return { quad: null, confidence: 0, coverageRatio: 0, isLowLight: false, meanLuminance: 0 }
  }

  const maxGrid = 192
  const scale = Math.min(1, maxGrid / Math.max(width, height))
  const gw = Math.max(24, Math.round(width * scale))
  const gh = Math.max(24, Math.round(height * scale))
  const totalPixels = gw * gh

  const rawR = new Float32Array(totalPixels)
  const rawG = new Float32Array(totalPixels)
  const rawB = new Float32Array(totalPixels)
  const rawLum = new Float32Array(totalPixels)
  const chroma = new Float32Array(totalPixels)
  const rawHist = new Int32Array(256)
  const borderR: number[] = []
  const borderG: number[] = []
  const borderB: number[] = []
  let sumLum = 0

  for (let gy = 0; gy < gh; gy += 1) {
    const sy = Math.min(height - 1, Math.floor((gy + 0.5) * (height / gh)))
    const rowOff = sy * width * 4
    const gRow = gy * gw
    const isBorderY = gy < 4 || gy >= gh - 4
    for (let gx = 0; gx < gw; gx += 1) {
      const sx = Math.min(width - 1, Math.floor((gx + 0.5) * (width / gw)))
      const idx = rowOff + sx * 4
      const r = rgba[idx]
      const g = rgba[idx + 1]
      const b = rgba[idx + 2]
      const l = 0.299 * r + 0.587 * g + 0.114 * b
      const pos = gRow + gx
      rawR[pos] = r
      rawG[pos] = g
      rawB[pos] = b
      rawLum[pos] = l
      chroma[pos] = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(b - r))
      sumLum += l
      const bin = Math.min(255, Math.max(0, Math.round(l)))
      rawHist[bin] += 1

      if (isBorderY || gx < 4 || gx >= gw - 4) {
        borderR.push(r)
        borderG.push(g)
        borderB.push(b)
      }
    }
  }

  const meanLuma = sumLum / totalPixels

  const lowTarget = Math.floor(totalPixels * 0.02)
  const highTarget = Math.floor(totalPixels * 0.02)
  let p02 = 0
  let p98 = 255
  let acc = 0
  for (let i = 0; i < 256; i += 1) {
    acc += rawHist[i]
    if (acc >= lowTarget) {
      p02 = i
      break
    }
  }
  acc = 0
  for (let i = 255; i >= 0; i -= 1) {
    acc += rawHist[i]
    if (acc >= highTarget) {
      p98 = i
      break
    }
  }
  // A dark table around a well-lit card is not low light
  const isLowLight = meanLuma < 68 && p98 < 150
  const dynRange = p98 - p02
  const stretched = new Float32Array(totalPixels)
  if ((dynRange >= 16 && dynRange < 155) || (meanLuma < 80 && dynRange >= 16)) {
    const invSpan = 1 / Math.max(16, dynRange)
    const gamma = meanLuma < 85 ? 0.72 : 0.88
    for (let i = 0; i < totalPixels; i += 1) {
      const norm = Math.min(1, Math.max(0, (rawLum[i] - p02) * invSpan))
      stretched[i] = Math.pow(norm, gamma) * 255
    }
  } else {
    stretched.set(rawLum)
  }

  const blurred = new Float32Array(totalPixels)
  const hist = new Int32Array(256)
  for (let y = 0; y < gh; y += 1) {
    const ym = Math.max(0, y - 1)
    const yp = Math.min(gh - 1, y + 1)
    for (let x = 0; x < gw; x += 1) {
      const xm = Math.max(0, x - 1)
      const xp = Math.min(gw - 1, x + 1)
      const val =
        (stretched[ym * gw + xm] +
          2 * stretched[ym * gw + x] +
          stretched[ym * gw + xp] +
          2 * stretched[y * gw + xm] +
          4 * stretched[y * gw + x] +
          2 * stretched[y * gw + xp] +
          stretched[yp * gw + xm] +
          2 * stretched[yp * gw + x] +
          stretched[yp * gw + xp]) /
        16

      blurred[y * gw + x] = val
      const bin = Math.min(255, Math.max(0, Math.round(val)))
      hist[bin] += 1
    }
  }

  const { grad, maxGrad } = computeSobelMagnitude(blurred, gw, gh)
  const { grad: chromaGrad } = computeSobelMagnitude(chroma, gw, gh)
  const combinedGrad = new Float32Array(totalPixels)
  const signalMix = new Float32Array(totalPixels)
  let maxCombined = 0
  for (let y = 2; y < gh - 2; y += 1) {
    const row = y * gw
    for (let x = 2; x < gw - 2; x += 1) {
      const idx = row + x
      const val = grad[idx] + 1.35 * chromaGrad[idx]
      combinedGrad[idx] = val
      signalMix[idx] = blurred[idx] + 0.65 * chroma[idx]
      if (val > maxCombined) maxCombined = val
    }
  }

  const scoredCandidates: ScoredQuadCandidate[] = []

  // Strategy 1: Otsu luminance foreground segmentation
  const { threshold, separation } = computeOtsu(hist, totalPixels)
  if (separation >= 16) {
    const rawMask = new Uint8Array(totalPixels)
    for (let i = 0; i < totalPixels; i += 1) {
      rawMask[i] = blurred[i] >= threshold ? 1 : 0
    }
    const mask = morphClose3x3(rawMask, gw, gh)
    evaluateBinaryMaskCandidates(
      mask,
      totalPixels,
      gw,
      gh,
      combinedGrad,
      maxCombined,
      Math.max(18, Math.min(42, maxCombined * 0.14)),
      separation,
      scoredCandidates,
    )
  }

  // Strategy 2: Border-color perceptual RGB distance segmentation (light/wood/beige desks)
  if (borderR.length >= 16) {
    const bgR = medianSorted(borderR)
    const bgG = medianSorted(borderG)
    const bgB = medianSorted(borderB)
    const colorDist = new Float32Array(totalPixels)
    const distHist = new Int32Array(256)

    for (let i = 0; i < totalPixels; i += 1) {
      const dr = rawR[i] - bgR
      const dg = rawG[i] - bgG
      const db = rawB[i] - bgB
      const d = Math.min(96, Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 2.2)
      colorDist[i] = d
      distHist[Math.min(255, Math.max(0, Math.round(d)))] += 1
    }

    const { threshold: distThresh, separation: distSep } = computeOtsu(distHist, totalPixels)
    if (distSep >= 12) {
      const distMask = new Uint8Array(totalPixels)
      for (let i = 0; i < totalPixels; i += 1) {
        distMask[i] = colorDist[i] >= distThresh ? 1 : 0
      }
      const closedDist = morphClose3x3(distMask, gw, gh)
      evaluateBinaryMaskCandidates(
        closedDist,
        totalPixels,
        gw,
        gh,
        combinedGrad,
        maxCombined,
        Math.max(16, Math.min(38, maxCombined * 0.13)),
        distSep * 1.15,
        scoredCandidates,
      )
    }
  }

  // Strategy 3 & 4: Gradient-guided 4-line Hough clustering + Chroma-Sobel edge hull fallback
  if (maxCombined >= 30 || maxGrad >= 24) {
    const effectiveGrad = maxCombined >= 30 ? combinedGrad : grad
    const effectiveMax = maxCombined >= 30 ? maxCombined : maxGrad
    const binCount = 256
    const gradHist = new Int32Array(binCount)
    let interiorCount = 0
    for (let y = 2; y < gh - 2; y += 1) {
      const row = y * gw
      for (let x = 2; x < gw - 2; x += 1) {
        const bin = Math.min(
          binCount - 1,
          Math.floor((effectiveGrad[row + x] / effectiveMax) * (binCount - 1)),
        )
        gradHist[bin] += 1
        interiorCount += 1
      }
    }

    const topTarget = Math.max(24, Math.floor(interiorCount * 0.12))
    let gAcc = 0
    let p88Bin = binCount - 1
    for (let b = binCount - 1; b >= 0; b -= 1) {
      gAcc += gradHist[b]
      if (gAcc >= topTarget) {
        p88Bin = b
        break
      }
    }
    const edgeThreshold = Math.max(24, (p88Bin / (binCount - 1)) * effectiveMax)

    detectHoughFourLineCandidates(
      signalMix,
      effectiveGrad,
      edgeThreshold,
      effectiveMax,
      gw,
      gh,
      scoredCandidates,
    )

    const edgePts: Point2D[] = []
    for (let y = 2; y < gh - 2; y += 1) {
      const row = y * gw
      for (let x = 2; x < gw - 2; x += 1) {
        if (effectiveGrad[row + x] >= edgeThreshold) {
          edgePts.push({ x: (x + 0.5) / gw, y: (y + 0.5) / gh })
        }
      }
    }

    if (edgePts.length >= 24) {
      const hull = convexHull(edgePts)
      const reduced = reduceHullToQuad(hull)
      if (reduced) {
        const baseOrdered = orderQuadPoints(reduced)
        const baseGeom = validateQuadGeometry(baseOrdered, 38, 142, 0.12, 0.92)
        if (baseGeom.valid) {
          const refined = refineQuadEdges(baseOrdered, effectiveGrad, effectiveMax, gw, gh, 4, 0.032, 0.12)
          const refinedGeom = validateQuadGeometry(refined, 38, 142, 0.12, 0.92)
          const finalQuad = refinedGeom.valid ? refined : baseOrdered
          const finalArea = refinedGeom.valid ? refinedGeom.areaRatio : baseGeom.areaRatio

          const support = measurePerimeterEdgeSupport(
            finalQuad,
            effectiveGrad,
            edgeThreshold * 0.75,
            gw,
            gh,
          )
          if (support >= 0.42) {
            const confidence = Math.min(0.9, Math.max(0.55, 0.42 + 0.48 * support))
            scoredCandidates.push({
              quad: finalQuad,
              confidence: Number(confidence.toFixed(2)),
              coverageRatio: Number(finalArea.toFixed(2)),
              score: 0.65 * support + 0.25 * Math.min(1, finalArea / 0.65),
            })
          }
        }
      }
    }
  }

  if (scoredCandidates.length > 0) {
    scoredCandidates.sort((a, b) => b.score - a.score)
    const winner = scoredCandidates[0]
    return {
      quad: winner.quad,
      confidence: winner.confidence,
      coverageRatio: winner.coverageRatio,
      isLowLight,
      meanLuminance: Math.round(meanLuma),
    }
  }

  return {
    quad: null,
    confidence: 0,
    coverageRatio: 0,
    isLowLight,
    meanLuminance: Math.round(meanLuma),
  }
}

function medianOf3(a: number, b: number, c: number): number {
  if (a > b) {
    if (b > c) return b
    return a > c ? c : a
  }
  if (a > c) return a
  return b > c ? c : b
}

export const AUTO_CAPTURE_COOLDOWN_MS = 3800

export interface QuadStabilityPushResult {
  stableProgress: number
  shouldAutoCapture: boolean
  smoothedQuad: DocQuad | null
  cooldownRemainingMs: number
  isInCooldown: boolean
}

/**
 * Temporal median + velocity-adaptive EMA + micro-deadband quad tracker
 * eliminating live viewfinder corner jitter and ignoring brief 1-2 frame focus drops.
 */
export class QuadStabilityTracker {
  private readonly requiredFrames: number
  private readonly maxCornerDrift: number
  private readonly maxTotalDrift = 0.02
  private readonly minConfidence: number
  private readonly cooldownMs: number
  private readonly maxMissedFrames: number
  private readonly deadband: number

  private stableCount = 0
  private missedCount = 0
  private smoothedQuad: DocQuad | null = null
  private history: DocQuad[] = []
  /** Unsmoothed outlines of the last `requiredFrames` frames. */
  private recent: DocQuad[] = []
  private cooldownUntilMs = -Infinity

  constructor(options?: {
    requiredFrames?: number
    maxCornerDrift?: number
    minConfidence?: number
    cooldownMs?: number
    maxMissedFrames?: number
    deadband?: number
  }) {
    this.requiredFrames = options?.requiredFrames ?? 6
    this.maxCornerDrift = options?.maxCornerDrift ?? 0.032
    this.minConfidence = options?.minConfidence ?? 0.68
    this.cooldownMs = options?.cooldownMs ?? AUTO_CAPTURE_COOLDOWN_MS
    this.maxMissedFrames = options?.maxMissedFrames ?? 2
    this.deadband = options?.deadband ?? 0.0035
  }

  reset(): void {
    this.stableCount = 0
    this.missedCount = 0
    this.smoothedQuad = null
    this.history = []
    this.recent = []
    this.cooldownUntilMs = -Infinity
  }

  startCooldown(nowMs: number): void {
    this.cooldownUntilMs = nowMs + this.cooldownMs
    this.stableCount = 0
    this.missedCount = 0
    this.history = []
    this.recent = []
  }

  getCooldownRemainingMs(nowMs: number): number {
    if (!Number.isFinite(this.cooldownUntilMs)) return 0
    return Math.max(0, Math.round(this.cooldownUntilMs - nowMs))
  }

  getCooldownDurationMs(): number {
    return this.cooldownMs
  }

  push(
    result: QuadDetectionResult,
    nowMs: number,
    allowAutoCapture: boolean = true,
  ): QuadStabilityPushResult {
    const rawRemaining = this.getCooldownRemainingMs(nowMs)
    const cooldownRemainingMs = allowAutoCapture ? rawRemaining : 0
    const isInCooldown = cooldownRemainingMs > 0

    if (!result.quad || result.confidence < this.minConfidence) {
      this.missedCount += 1
      if (this.missedCount <= this.maxMissedFrames && this.smoothedQuad) {
        this.stableCount =
          !allowAutoCapture || isInCooldown ? 0 : Math.max(0, this.stableCount - 1)
        return {
          stableProgress:
            allowAutoCapture && !isInCooldown
              ? Number((this.stableCount / this.requiredFrames).toFixed(2))
              : 0,
          shouldAutoCapture: false,
          smoothedQuad: this.smoothedQuad,
          cooldownRemainingMs,
          isInCooldown,
        }
      }
      this.stableCount = 0
      this.smoothedQuad = null
      this.history = []
      return {
        stableProgress: 0,
        shouldAutoCapture: false,
        smoothedQuad: null,
        cooldownRemainingMs,
        isInCooldown,
      }
    }

    this.missedCount = 0

    if (!this.smoothedQuad) {
      this.smoothedQuad = result.quad
      this.history = [result.quad]
      this.stableCount = isInCooldown || !allowAutoCapture ? 0 : 1
    } else {
      let maxDrift = 0
      for (let i = 0; i < 4; i += 1) {
        maxDrift = Math.max(maxDrift, dist(result.quad[i], this.smoothedQuad[i]))
      }

      if (maxDrift <= this.maxCornerDrift) {
        this.stableCount =
          isInCooldown || !allowAutoCapture
            ? 0
            : Math.min(this.requiredFrames, this.stableCount + 1)
        this.history.push(result.quad)
        if (this.history.length > 3) {
          this.history.shift()
        }

        // Compute median (at 3 frames) or midpoint target to suppress single-frame outlier spikes
        const targetQuad: Point2D[] = []
        for (let i = 0; i < 4; i += 1) {
          if (this.history.length === 3) {
            targetQuad.push({
              x: medianOf3(this.history[0][i].x, this.history[1][i].x, this.history[2][i].x),
              y: medianOf3(this.history[0][i].y, this.history[1][i].y, this.history[2][i].y),
            })
          } else if (this.history.length === 2) {
            targetQuad.push({
              x: (this.history[0][i].x + this.history[1][i].x) * 0.5,
              y: (this.history[0][i].y + this.history[1][i].y) * 0.5,
            })
          } else {
            targetQuad.push(this.history[0][i])
          }
        }

        let filteredDrift = 0
        for (let i = 0; i < 4; i += 1) {
          filteredDrift = Math.max(filteredDrift, dist(targetQuad[i], this.smoothedQuad[i]))
        }

        if (filteredDrift >= this.deadband) {
          const alpha = Math.min(0.48, Math.max(0.14, 0.14 + filteredDrift * 9))
          const next: Point2D[] = []
          for (let i = 0; i < 4; i += 1) {
            const cornerDrift = dist(targetQuad[i], this.smoothedQuad[i])
            if (cornerDrift < this.deadband) {
              next.push({ x: this.smoothedQuad[i].x, y: this.smoothedQuad[i].y })
            } else {
              next.push({
                x: this.smoothedQuad[i].x * (1 - alpha) + targetQuad[i].x * alpha,
                y: this.smoothedQuad[i].y * (1 - alpha) + targetQuad[i].y * alpha,
              })
            }
          }
          this.smoothedQuad = orderQuadPoints(next)
        }
      } else {
        this.smoothedQuad = result.quad
        this.history = [result.quad]
        this.stableCount = isInCooldown || !allowAutoCapture ? 0 : 1
      }
    }

    if (!allowAutoCapture) {
      this.stableCount = 0
      return {
        stableProgress: 0,
        shouldAutoCapture: false,
        smoothedQuad: this.smoothedQuad,
        cooldownRemainingMs: 0,
        isInCooldown: false,
      }
    }

    if (isInCooldown) {
      this.stableCount = 0
      return {
        stableProgress: 0,
        shouldAutoCapture: false,
        smoothedQuad: this.smoothedQuad,
        cooldownRemainingMs,
        isInCooldown: true,
      }
    }

    // Each step alone may be small while the page keeps sliding, and the smoothed outline trails behind
    const latest = result.quad
    this.recent.push(latest)
    if (this.recent.length > this.requiredFrames) this.recent.shift()
    const drifted = this.recent[0].some((corner, i) => dist(corner, latest[i]) > this.maxTotalDrift)

    if (this.stableCount >= this.requiredFrames && !drifted) {
      const captured = this.smoothedQuad
      this.cooldownUntilMs = nowMs + this.cooldownMs
      this.stableCount = 0
      this.smoothedQuad = null
      this.history = []
      return {
        stableProgress: 1,
        shouldAutoCapture: true,
        smoothedQuad: captured,
        cooldownRemainingMs: this.cooldownMs,
        isInCooldown: true,
      }
    }

    return {
      stableProgress: Number((this.stableCount / this.requiredFrames).toFixed(2)),
      shouldAutoCapture: false,
      smoothedQuad: this.smoothedQuad,
      cooldownRemainingMs: 0,
      isInCooldown: false,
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
      throw new Error(
        tr('Sudut dokumen tidak bisa dihitung. Geser salah satu sudutnya.', 'These corners cannot be used. Move one of them.'),
      )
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
  if (!ctx) {
    out.width = 0
    out.height = 0
    input.width = 0
    input.height = 0
    throw new Error(tr('Memori browser tidak cukup untuk memproses halaman ini.', 'Not enough browser memory to process this page.'))
  }

  try {
    ctx.save()
    ctx.translate(out.width / 2, out.height / 2)
    ctx.rotate((rotationDeg * Math.PI) / 180)
    ctx.drawImage(input, -srcW / 2, -srcH / 2)
    ctx.restore()
  } catch (err) {
    out.width = 0
    out.height = 0
    throw err
  }

  input.width = 0
  input.height = 0
  return out
}

function catmullRomWeights(t: number, out: Float32Array): void {
  const t2 = t * t
  const t3 = t2 * t
  out[0] = -0.5 * t + t2 - 0.5 * t3
  out[1] = 1 - 2.5 * t2 + 1.5 * t3
  out[2] = 0.5 * t + 2 * t2 - 1.5 * t3
  out[3] = -0.5 * t2 + 0.5 * t3
}

function det3(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): number {
  return ax * (by - cy) - ay * (bx - cx) + (bx * cy - by * cx)
}

/**
 * Recovers rectangle aspect ratio (W/H) from 4 projected corners using Zhang & He (2007)
 * closed-form projective foreshortening with principal point `(srcW/2, srcH/2)`, blending
 * smoothly to orthographic `max(topW, bottomW) / max(leftH, rightH)` when nearly parallel.
 */
export function estimateProjectiveAspectRatio(
  srcPts: readonly Point2D[],
  srcW: number,
  srcH: number,
  refW: number,
  refH: number,
): number {
  const orthoAspect = clampAspect(refW / Math.max(1, refH))
  const u0 = srcW * 0.5
  const v0 = srcH * 0.5

  const u1 = srcPts[0].x - u0
  const v1 = srcPts[0].y - v0
  const u2 = srcPts[1].x - u0
  const v2 = srcPts[1].y - v0
  const u3 = srcPts[2].x - u0
  const v3 = srcPts[2].y - v0
  const u4 = srcPts[3].x - u0
  const v4 = srcPts[3].y - v0

  const d0 = det3(u2, v2, u3, v3, u4, v4)
  if (Math.abs(d0) < 1e-6) return orthoAspect

  const k2 = det3(u1, v1, u3, v3, u4, v4) / d0
  const k4 = det3(u1, v1, u2, v2, u3, v3) / d0
  if (
    !Number.isFinite(k2) ||
    !Number.isFinite(k4) ||
    k2 <= 0.15 ||
    k4 <= 0.15 ||
    k2 > 6 ||
    k4 > 6
  ) {
    return orthoAspect
  }

  const dn2 = k2 - 1
  const dn4 = k4 - 1
  const conv = Math.max(Math.abs(dn2), Math.abs(dn4))
  if (conv < 0.02) return orthoAspect

  const dxW = k2 * u2 - u1
  const dyW = k2 * v2 - v1
  const dxH = k4 * u4 - u1
  const dyH = k4 * v4 - v1

  const diag = Math.hypot(srcW, srcH)
  let f = diag * 0.72

  if (Math.abs(dn2) >= 0.03 && Math.abs(dn4) >= 0.03) {
    const fSq = -(dxW * dxH + dyW * dyH) / (dn2 * dn4)
    if (fSq > 0) {
      const fSolved = Math.sqrt(fSq)
      if (fSolved >= diag * 0.35 && fSolved <= diag * 3.5) {
        f = fSolved
      }
    }
  }

  const w3D = Math.hypot(dxW, dyW, dn2 * f)
  const h3D = Math.hypot(dxH, dyH, dn4 * f)
  if (w3D <= 1e-4 || h3D <= 1e-4) return orthoAspect

  const projAspect = w3D / h3D
  if (!Number.isFinite(projAspect)) return orthoAspect

  const t = Math.min(1, Math.max(0, (conv - 0.02) / 0.06))
  const blend = t * t * (3 - 2 * t)
  const blended = orthoAspect * (1 - blend) + projAspect * blend
  return clampAspect(blended)
}

function sampleBorderPaperRgb(canvas: HTMLCanvasElement): [number, number, number] {
  const w = canvas.width
  const h = canvas.height
  if (w < 4 || h < 4) return [248, 248, 248]
  const sw = Math.min(160, w)
  const sh = Math.min(160, h)
  const tmp = document.createElement('canvas')
  tmp.width = sw
  tmp.height = sh
  try {
    const tCtx = tmp.getContext('2d', { willReadFrequently: true })
    if (!tCtx) return [248, 248, 248]
    tCtx.drawImage(canvas, 0, 0, sw, sh)
    const d = tCtx.getImageData(0, 0, sw, sh).data
    const rs: number[] = []
    const gs: number[] = []
    const bs: number[] = []
    const pad = 4
    for (let y = 0; y < sh; y += 2) {
      for (let x = 0; x < sw; x += 2) {
        if (x >= pad && x < sw - pad && y >= pad && y < sh - pad) continue
        const p = (y * sw + x) * 4
        rs.push(d[p])
        gs.push(d[p + 1])
        bs.push(d[p + 2])
      }
    }
    if (rs.length < 4) return [248, 248, 248]
    return [
      Math.round(medianSorted(rs)),
      Math.round(medianSorted(gs)),
      Math.round(medianSorted(bs)),
    ]
  } finally {
    tmp.width = 0
    tmp.height = 0
  }
}

/**
 * Estimates small residual rotational skew (degrees, +-maxAngleDeg) of a warped page from
 * horizontal ink-projection variance on an illumination-subtracted inner crop; 0 when unsure.
 * The caller bakes the correction into the single perspective resample (no extra blur pass).
 */
function estimateResidualSkewDeg(canvas: HTMLCanvasElement, maxAngleDeg: number = 6): number {
  const srcW = canvas.width
  const srcH = canvas.height
  if (srcW < 80 || srcH < 80 || maxAngleDeg <= 0.2) return 0

  const maxWork = 640
  const scale = Math.min(1, maxWork / Math.max(srcW, srcH))
  const w = Math.max(48, Math.round(srcW * scale))
  const h = Math.max(48, Math.round(srcH * scale))
  const tmp = document.createElement('canvas')
  tmp.width = w
  tmp.height = h
  let rgba: Uint8ClampedArray
  try {
    const tCtx = tmp.getContext('2d', { willReadFrequently: true })
    if (!tCtx) return 0
    tCtx.imageSmoothingQuality = 'high'
    tCtx.drawImage(canvas, 0, 0, w, h)
    rgba = tCtx.getImageData(0, 0, w, h).data
  } finally {
    tmp.width = 0
    tmp.height = 0
  }

  const total = w * h
  const gray = new Float32Array(total)
  for (let i = 0; i < total; i += 1) {
    const p = i * 4
    gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]
  }

  const bg = boxBlurFloat(gray, w, h, Math.max(4, Math.round(Math.max(w, h) / 40)))
  const ink = new Float32Array(total)
  const xStart = Math.max(2, Math.floor(w * 0.06))
  const xEnd = Math.min(w - 2, Math.ceil(w * 0.94))
  const yStart = Math.max(2, Math.floor(h * 0.06))
  const yEnd = Math.min(h - 2, Math.ceil(h * 0.94))

  // 97th-percentile ink contrast: one black logo/stamp must not raise the threshold above body text
  const inkHist = new Int32Array(256)
  let inkCount = 0
  for (let y = yStart; y < yEnd; y += 1) {
    const row = y * w
    for (let x = xStart; x < xEnd; x += 1) {
      const v = Math.max(0, bg[row + x] - gray[row + x])
      ink[row + x] = v
      if (v >= 1) {
        inkHist[Math.min(255, Math.round(v))] += 1
        inkCount += 1
      }
    }
  }
  let p97 = 0
  for (let acc = 0, b = 0; b < 256; b += 1) {
    acc += inkHist[b]
    if (acc >= inkCount * 0.97) {
      p97 = b
      break
    }
  }
  if (p97 < 16) return 0

  const inkThresh = Math.max(10, p97 * 0.35)
  const ptsX: number[] = []
  const ptsY: number[] = []
  const ptsW: number[] = []
  const cx = w * 0.5
  const cy = h * 0.5
  const innerPixels = Math.max(1, (xEnd - xStart) * (yEnd - yStart))

  for (let y = yStart; y < yEnd; y += 1) {
    const row = y * w
    for (let x = xStart; x < xEnd; x += 1) {
      const v = ink[row + x]
      if (v >= inkThresh) {
        ptsX.push(x - cx)
        ptsY.push(y - cy)
        ptsW.push(Math.min(1, v / p97))
      }
    }
  }

  const inkRatio = ptsX.length / innerPixels
  if (inkRatio < 0.008 || inkRatio > 0.55 || ptsX.length < 60) return 0

  const maxBinSpan = Math.ceil(Math.hypot(w, h)) + 8
  const halfBin = Math.floor(maxBinSpan * 0.5)
  const rowBins = new Float32Array(maxBinSpan)

  const scoreAngle = (angleDeg: number): number => {
    rowBins.fill(0)
    const rad = (angleDeg * Math.PI) / 180
    const s = Math.sin(rad)
    const c = Math.cos(rad)
    for (let i = 0; i < ptsX.length; i += 1) {
      const yr = Math.round(-ptsX[i] * s + ptsY[i] * c) + halfBin
      if (yr >= 0 && yr < maxBinSpan) {
        rowBins[yr] += ptsW[i]
      }
    }
    let energy = 0
    for (let b = 0; b < maxBinSpan; b += 1) {
      const v = rowBins[b]
      if (v > 0) energy += v * v
    }
    return energy
  }

  const zeroScore = scoreAngle(0)
  let bestAngle = 0
  let bestScore = zeroScore

  for (let a = -maxAngleDeg; a <= maxAngleDeg + 1e-6; a += 0.5) {
    const sc = scoreAngle(a)
    if (sc > bestScore) {
      bestScore = sc
      bestAngle = a
    }
  }

  const fineMin = Math.max(-maxAngleDeg, bestAngle - 0.5)
  const fineMax = Math.min(maxAngleDeg, bestAngle + 0.5)
  for (let a = fineMin; a <= fineMax + 1e-6; a += 0.05) {
    const sc = scoreAngle(a)
    if (sc > bestScore) {
      bestScore = sc
      bestAngle = a
    }
  }

  if (Math.abs(bestAngle) < 0.2 || bestScore < zeroScore * 1.04) return 0
  return bestAngle
}

function isConvexQuad(pts: readonly Point2D[]): boolean {
  let sign = 0
  for (let i = 0; i < 4; i += 1) {
    const c = cross2D(pts[i], pts[(i + 1) % 4], pts[(i + 2) % 4])
    if (Math.abs(c) < 1e-9) return false
    if (sign === 0) sign = Math.sign(c)
    else if (Math.sign(c) !== sign) return false
  }
  return true
}

export interface WarpDocumentOptions {
  rotationDeg?: 0 | 90 | 180 | 270
  maxLongEdge?: number
  paperSizePreset?: DocPaperSizePreset
  fineDeskew?: boolean
}

export interface WarpDocumentResult {
  canvas: HTMLCanvasElement
  matchedPaperSize: StandardPaperSizeId | null
  fineDeskewAngleDeg: number
  aspectRatio: number
}

/**
 * Performs planar perspective deskew & crop with standard paper aspect-ratio snapping
 * and optional post-warp fine horizontal baseline deskewing.
 */
export function warpPerspectiveDocumentWithMeta(
  sourceCanvas: HTMLCanvasElement,
  quad: DocQuad,
  options: WarpDocumentOptions = {},
): WarpDocumentResult {
  const rotationDeg = options.rotationDeg ?? 0
  const maxLongEdge = options.maxLongEdge ?? 2400
  const paperPreset = options.paperSizePreset ?? 'auto'
  const enableFineDeskew = options.fineDeskew ?? true

  const srcW = sourceCanvas.width
  const srcH = sourceCanvas.height
  if (srcW < 4 || srcH < 4) {
    throw new Error(
      tr('Resolusi foto terlalu kecil untuk diluruskan.', 'The photo is too small to straighten.'),
    )
  }

  const ordered = orderQuadPoints(quad)
  const srcPts = ordered.map((p) => ({
    x: clamp01(p.x) * (srcW - 1),
    y: clamp01(p.y) * (srcH - 1),
  }))
  // Concave/collinear corners flip the homography sign mid-page and fold the output silently
  if (!isConvexQuad(srcPts)) {
    throw new Error(
      tr(
        'Keempat sudut tidak membentuk segi empat yang wajar. Atur ulang sudutnya lalu coba lagi.',
        'The four corners do not form a proper rectangle. Adjust them and try again.',
      ),
    )
  }
  if (polygonArea(ordered) < 0.0005) {
    throw new Error(
      tr('Area yang dipilih terlalu kecil. Perlebar sudutnya.', 'The selected area is too small. Move the corners apart.'),
    )
  }

  const topW = dist(srcPts[0], srcPts[1])
  const bottomW = dist(srcPts[3], srcPts[2])
  const leftH = dist(srcPts[0], srcPts[3])
  const rightH = dist(srcPts[1], srcPts[2])

  const refW = Math.max(topW, bottomW)
  const refH = Math.max(leftH, rightH)
  const rawAspect = estimateProjectiveAspectRatio(srcPts, srcW, srcH, refW, refH)
  // Corners on the photo's own corners: no page was found, or the user wants the whole photo
  const isWholePhoto = ordered.every((p) => Math.min(p.x, 1 - p.x) < 0.005 && Math.min(p.y, 1 - p.y) < 0.005)
  const resolved = resolveDocumentAspectRatio(rawAspect, paperPreset, isWholePhoto ? 0.012 : undefined)
  const aspect = resolved.aspect

  // Estimate residual skew on a cheap 800 px probe, then bake it into the one full-size resample
  // (2D rotations about the center commute, so the probe may already carry the 90° rotation).
  let skewDeg = 0
  let fill: [number, number, number] = [248, 248, 248]
  if (enableFineDeskew) {
    const probe = rotateCanvas(
      warpPerspectiveCore(sourceCanvas, srcPts, srcW, srcH, refW, refH, aspect, 800),
      rotationDeg,
    )
    try {
      skewDeg = estimateResidualSkewDeg(probe, 6)
      if (skewDeg !== 0) fill = sampleBorderPaperRgb(probe)
    } finally {
      probe.width = 0
      probe.height = 0
    }
  }
  const warped = rotateCanvas(
    warpPerspectiveCore(sourceCanvas, srcPts, srcW, srcH, refW, refH, aspect, maxLongEdge, skewDeg, fill, isWholePhoto),
    rotationDeg,
  )

  return {
    canvas: warped,
    matchedPaperSize: resolved.matchedPaperSize,
    fineDeskewAngleDeg: skewDeg === 0 ? 0 : Number((-skewDeg).toFixed(2)),
    aspectRatio: Number(aspect.toFixed(3)),
  }
}

/**
 * Performs planar perspective deskew & crop via exact 8x8 inverse homography
 * with 4x4 Catmull-Rom bicubic resampling (falling back to bilinear above 12 MP).
 */
export function warpPerspectiveDocument(
  sourceCanvas: HTMLCanvasElement,
  quad: DocQuad,
  rotationDeg: 0 | 90 | 180 | 270 = 0,
  maxLongEdge: number = 2400,
): HTMLCanvasElement {
  return warpPerspectiveDocumentWithMeta(sourceCanvas, quad, {
    rotationDeg,
    maxLongEdge,
    paperSizePreset: 'auto',
    fineDeskew: false,
  }).canvas
}

function warpPerspectiveCore(
  sourceCanvas: HTMLCanvasElement,
  srcPts: Point2D[],
  srcW: number,
  srcH: number,
  refW: number,
  refH: number,
  aspect: number,
  maxLongEdge: number,
  skewDeg: number = 0,
  fill: readonly [number, number, number] = [248, 248, 248],
  /** Shrinks a tilted page a little so its corners stay inside, for photos without a known margin. */
  keepCorners: boolean = false,
): HTMLCanvasElement {
  const rawW = Math.max(refW, refH * aspect)
  const rawH = rawW / aspect

  let outW = Math.max(64, Math.round(rawW))
  let outH = Math.max(64, Math.round(rawH))

  const longest = Math.max(outW, outH)
  if (longest > maxLongEdge) {
    const ratio = maxLongEdge / longest
    outW = Math.max(64, Math.round(outW * ratio))
    outH = Math.max(64, Math.round(outH * ratio))
  }

  // Point-sampling a page shrunk below ~0.6× aliases thin strokes into jagged text/moiré:
  // low-pass via the browser's high-quality downscale (≤2× per step) to 1.4× the output size,
  // leaving the last mild reduction to bicubic so the page is not blurred twice.
  let sampleCanvas = sourceCanvas
  let pts = srcPts
  let sw = srcW
  let sh = srcH
  const shrink = outW / rawW
  const temps: HTMLCanvasElement[] = []
  try {
    if (shrink < 0.6) {
      const targetW = Math.max(8, Math.round(srcW * shrink * 1.4))
      while (sw > targetW) {
        const nextW = Math.max(targetW, Math.round(sw / 2))
        const nextH = Math.max(8, Math.round((srcH * nextW) / srcW))
        const tmp = document.createElement('canvas')
        temps.push(tmp)
        tmp.width = nextW
        tmp.height = nextH
        const tCtx = tmp.getContext('2d')
        if (!tCtx) break
        tCtx.imageSmoothingQuality = 'high'
        tCtx.drawImage(sampleCanvas, 0, 0, nextW, nextH)
        sampleCanvas = tmp
        sw = nextW
        sh = nextH
      }
      const kx = (sw - 1) / Math.max(1, srcW - 1)
      const ky = (sh - 1) / Math.max(1, srcH - 1)
      pts = srcPts.map((p) => ({ x: p.x * kx, y: p.y * ky }))
    }

    const srcCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })
    if (!srcCtx) {
      throw new Error(tr('Memori browser tidak cukup untuk memproses halaman ini.', 'Not enough browser memory to process this page.'))
    }
    const srcData = srcCtx.getImageData(0, 0, sw, sh).data

    const h = computeInverseHomography(outW, outH, pts)
    const outCanvas = document.createElement('canvas')
    outCanvas.width = outW
    outCanvas.height = outH
    const outCtx = outCanvas.getContext('2d')
    if (!outCtx) {
      outCanvas.width = 0
      outCanvas.height = 0
      throw new Error(tr('Memori browser tidak cukup untuk memproses halaman ini.', 'Not enough browser memory to process this page.'))
    }

    const dstImage = outCtx.createImageData(outW, outH)
    const dstData = dstImage.data
    const useBicubic = outW * outH <= 12_000_000
    const rad = (skewDeg * Math.PI) / 180
    const rotate = skewDeg !== 0
    const tilt = Math.abs(Math.tan(rad))
    const grow = keepCorners ? Math.cos(rad) * (1 + tilt * Math.max(outW / outH, outH / outW)) : 1
    const cosA = Math.cos(rad) * grow
    const sinA = Math.sin(rad) * grow
    const cx = (outW - 1) / 2
    const cy = (outH - 1) / 2
    const wx = new Float32Array(4)
    const wy = new Float32Array(4)
    const xs = new Int32Array(4)
    const ys = new Int32Array(4)

    for (let y = 0; y < outH; y += 1) {
      const dstRow = y * outW * 4
      for (let x = 0; x < outW; x += 1) {
        const dstIdx = dstRow + x * 4
        let ux = x
        let uy = y
        if (rotate) {
          const dx = x - cx
          const dy = y - cy
          ux = cx + cosA * dx - sinA * dy
          uy = cy + sinA * dx + cosA * dy
          if (ux < -0.5 || uy < -0.5 || ux > outW - 0.5 || uy > outH - 0.5) {
            dstData[dstIdx] = fill[0]
            dstData[dstIdx + 1] = fill[1]
            dstData[dstIdx + 2] = fill[2]
            dstData[dstIdx + 3] = 255
            continue
          }
        }
        const denom = h[6] * ux + h[7] * uy + 1
        const invDenom = Math.abs(denom) > 1e-8 ? 1 / denom : 0
        const sx = Math.min(sw - 1, Math.max(0, (h[0] * ux + h[1] * uy + h[2]) * invDenom))
        const sy = Math.min(sh - 1, Math.max(0, (h[3] * ux + h[4] * uy + h[5]) * invDenom))
        const ix = Math.floor(sx)
        const iy = Math.floor(sy)

        if (useBicubic) {
          catmullRomWeights(sx - ix, wx)
          catmullRomWeights(sy - iy, wy)
          for (let k = 0; k < 4; k += 1) {
            xs[k] = Math.min(sw - 1, Math.max(0, ix - 1 + k))
            ys[k] = Math.min(sh - 1, Math.max(0, iy - 1 + k))
          }
          let accR = 0
          let accG = 0
          let accB = 0
          for (let ky = 0; ky < 4; ky += 1) {
            const wY = wy[ky]
            const rowOff = ys[ky] * sw
            let rRow = 0
            let gRow = 0
            let bRow = 0
            for (let kx = 0; kx < 4; kx += 1) {
              const wX = wx[kx]
              const p = (rowOff + xs[kx]) * 4
              rRow += srcData[p] * wX
              gRow += srcData[p + 1] * wX
              bRow += srcData[p + 2] * wX
            }
            accR += rRow * wY
            accG += gRow * wY
            accB += bRow * wY
          }
          dstData[dstIdx] = accR <= 0 ? 0 : accR >= 255 ? 255 : Math.round(accR)
          dstData[dstIdx + 1] = accG <= 0 ? 0 : accG >= 255 ? 255 : Math.round(accG)
          dstData[dstIdx + 2] = accB <= 0 ? 0 : accB >= 255 ? 255 : Math.round(accB)
        } else {
          const x1 = Math.min(sw - 1, ix + 1)
          const y1 = Math.min(sh - 1, iy + 1)
          const fx = sx - ix
          const fy = sy - iy
          const i00 = (iy * sw + ix) * 4
          const i10 = (iy * sw + x1) * 4
          const i01 = (y1 * sw + ix) * 4
          const i11 = (y1 * sw + x1) * 4
          for (let c = 0; c < 3; c += 1) {
            const top = srcData[i00 + c] + (srcData[i10 + c] - srcData[i00 + c]) * fx
            const bot = srcData[i01 + c] + (srcData[i11 + c] - srcData[i01 + c]) * fx
            dstData[dstIdx + c] = Math.round(top + (bot - top) * fy)
          }
        }
        dstData[dstIdx + 3] = 255
      }
    }

    outCtx.putImageData(dstImage, 0, 0)
    return outCanvas
  } finally {
    for (const t of temps) {
      t.width = 0
      t.height = 0
    }
  }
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

/**
 * Separable O(W*H) sliding-window morphological grayscale dilation (van Herk / monotonic deque).
 */
function dilateBoxFloat(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const win = radius * 2 + 1
  const temp = new Float32Array(width * height)
  const dst = new Float32Array(width * height)
  const rowPad = new Float32Array(width + radius * 2)
  const colPad = new Float32Array(height + radius * 2)
  const deque = new Int32Array(Math.max(width, height) + radius * 2)

  for (let y = 0; y < height; y += 1) {
    const rowOff = y * width
    for (let i = 0; i < radius; i += 1) {
      rowPad[i] = src[rowOff]
    }
    for (let x = 0; x < width; x += 1) {
      rowPad[radius + x] = src[rowOff + x]
    }
    const lastVal = src[rowOff + width - 1]
    for (let i = 0; i < radius; i += 1) {
      rowPad[radius + width + i] = lastVal
    }

    let head = 0
    let tail = 0
    const total = width + radius * 2
    for (let i = 0; i < total; i += 1) {
      const val = rowPad[i]
      while (head < tail && rowPad[deque[tail - 1]] <= val) {
        tail -= 1
      }
      deque[tail] = i
      tail += 1
      if (deque[head] <= i - win) {
        head += 1
      }
      if (i >= win - 1) {
        temp[rowOff + (i - (win - 1))] = rowPad[deque[head]]
      }
    }
  }

  for (let x = 0; x < width; x += 1) {
    for (let i = 0; i < radius; i += 1) {
      colPad[i] = temp[x]
    }
    for (let y = 0; y < height; y += 1) {
      colPad[radius + y] = temp[y * width + x]
    }
    const lastVal = temp[(height - 1) * width + x]
    for (let i = 0; i < radius; i += 1) {
      colPad[radius + height + i] = lastVal
    }

    let head = 0
    let tail = 0
    const total = height + radius * 2
    for (let i = 0; i < total; i += 1) {
      const val = colPad[i]
      while (head < tail && colPad[deque[tail - 1]] <= val) {
        tail -= 1
      }
      deque[tail] = i
      tail += 1
      if (deque[head] <= i - win) {
        head += 1
      }
      if (i >= win - 1) {
        dst[(i - (win - 1)) * width + x] = colPad[deque[head]]
      }
    }
  }

  return dst
}

interface PaperIlluminationGrid {
  bw: number
  bh: number
  bgR: Float32Array
  bgG: Float32Array
  bgB: Float32Array
}

/**
 * Estimates the smooth per-channel paper illumination envelope across cast shadows & lighting
 * via downscaled morphological closing (dilation + multi-pass box smoothing), avoiding ink halos.
 */
function estimatePaperIllumination(src: Uint8ClampedArray, w: number, h: number): PaperIlluminationGrid {
  const maxDim = 220
  const scale = Math.min(1, maxDim / Math.max(w, h))
  const bw = Math.max(16, Math.round(w * scale))
  const bh = Math.max(16, Math.round(h * scale))
  const count = bw * bh

  const smallR = new Float32Array(count)
  const smallG = new Float32Array(count)
  const smallB = new Float32Array(count)

  // Box-average each cell (not one point sample): glare specks and hot pixels no longer get
  // spread by the dilation into bright bands around shadow edges.
  const cellCount = new Float32Array(count)
  for (let y = 0; y < h; y += 1) {
    const bRow = Math.min(bh - 1, Math.floor((y * bh) / h)) * bw
    const sRow = y * w * 4
    for (let x = 0; x < w; x += 1) {
      const c = bRow + Math.min(bw - 1, Math.floor((x * bw) / w))
      const p = sRow + x * 4
      smallR[c] += src[p]
      smallG[c] += src[p + 1]
      smallB[c] += src[p + 2]
      cellCount[c] += 1
    }
  }
  for (let c = 0; c < count; c += 1) {
    const n = Math.max(1, cellCount[c])
    smallR[c] /= n
    smallG[c] /= n
    smallB[c] /= n
  }

  const dilRadius = Math.max(5, Math.round(Math.min(bw, bh) * 0.045))
  const blurRadius = Math.max(4, Math.round(Math.min(bw, bh) * 0.06))

  const bgR = boxBlurFloat(
    boxBlurFloat(dilateBoxFloat(smallR, bw, bh, dilRadius), bw, bh, blurRadius),
    bw,
    bh,
    blurRadius,
  )
  const bgG = boxBlurFloat(
    boxBlurFloat(dilateBoxFloat(smallG, bw, bh, dilRadius), bw, bh, blurRadius),
    bw,
    bh,
    blurRadius,
  )
  const bgB = boxBlurFloat(
    boxBlurFloat(dilateBoxFloat(smallB, bw, bh, dilRadius), bw, bh, blurRadius),
    bw,
    bh,
    blurRadius,
  )

  return { bw, bh, bgR, bgG, bgB }
}

/**
 * Bilinear lookup of the paper-illumination grid at full-res pixel (x, y), edge-clamped so the
 * outer half cell is not extrapolated. Returns a reused [r, g, b] tuple (read it before the next call).
 */
function createIlluminationSampler(
  illum: PaperIlluminationGrid,
  w: number,
  h: number,
): (x: number, y: number) => [number, number, number] {
  const { bw, bh, bgR, bgG, bgB } = illum
  const out: [number, number, number] = [0, 0, 0]
  return (x, y) => {
    const fby = Math.min(bh - 1, Math.max(0, ((y + 0.5) * bh) / h - 0.5))
    const fbx = Math.min(bw - 1, Math.max(0, ((x + 0.5) * bw) / w - 0.5))
    const by0 = Math.floor(fby)
    const bx0 = Math.floor(fbx)
    const by1 = Math.min(bh - 1, by0 + 1)
    const bx1 = Math.min(bw - 1, bx0 + 1)
    const wy = fby - by0
    const wx = fbx - bx0
    const i00 = by0 * bw + bx0
    const i10 = by0 * bw + bx1
    const i01 = by1 * bw + bx0
    const i11 = by1 * bw + bx1
    const w00 = (1 - wx) * (1 - wy)
    const w10 = wx * (1 - wy)
    const w01 = (1 - wx) * wy
    const w11 = wx * wy
    out[0] = bgR[i00] * w00 + bgR[i10] * w10 + bgR[i01] * w01 + bgR[i11] * w11
    out[1] = bgG[i00] * w00 + bgG[i10] * w10 + bgG[i01] * w01 + bgG[i11] * w11
    out[2] = bgB[i00] * w00 + bgB[i10] * w10 + bgB[i01] * w01 + bgB[i11] * w11
    return out
  }
}

function applyDocumentSharpenInPlace(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
  threshold: number,
): void {
  if (width < 3 || height < 3) return
  const rowPrev = new Float32Array(width)
  const rowCurr = new Float32Array(width)
  const rowNext = new Float32Array(width)

  const readLuma = (y: number, dest: Float32Array) => {
    const base = y * width * 4
    for (let x = 0; x < width; x += 1) {
      const i = base + x * 4
      dest[x] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]
    }
  }

  readLuma(0, rowCurr)
  rowPrev.set(rowCurr)
  readLuma(height > 1 ? 1 : 0, rowNext)

  for (let y = 0; y < height; y += 1) {
    const rowByteBase = y * width * 4
    for (let x = 0; x < width; x += 1) {
      const xm = x > 0 ? x - 1 : 0
      const xp = x + 1 < width ? x + 1 : width - 1

      const c = rowCurr[x]
      const blur =
        (rowPrev[xm] +
          2 * rowPrev[x] +
          rowPrev[xp] +
          2 * rowCurr[xm] +
          4 * c +
          2 * rowCurr[xp] +
          rowNext[xm] +
          2 * rowNext[x] +
          rowNext[xp]) *
        0.0625

      const diff = c - blur
      if (Math.abs(diff) > threshold) {
        const minL = Math.min(c, rowPrev[x], rowCurr[xm], rowCurr[xp], rowNext[x])
        const maxL = Math.max(c, rowPrev[x], rowCurr[xm], rowCurr[xp], rowNext[x])
        const targetL = Math.min(Math.min(255, maxL + 10), Math.max(Math.max(0, minL - 10), c + diff * amount))
        const delta = targetL - c
        const p = rowByteBase + x * 4
        rgba[p] = Math.round(rgba[p] + delta)
        rgba[p + 1] = Math.round(rgba[p + 1] + delta)
        rgba[p + 2] = Math.round(rgba[p + 2] + delta)
      }
    }

    rowPrev.set(rowCurr)
    rowCurr.set(rowNext)
    if (y + 2 < height) {
      readLuma(y + 2, rowNext)
    }
  }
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
    acc += hist[i]
    if (acc >= total - highTarget) {
      highBin = i
      break
    }
  }

  // A narrow spread means a blank or nearly blank page: stretching it would only amplify paper grain
  if (highBin <= lowBin + 48) {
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
 * Applies genuine client-side document enhancement filters (v2.2):
 * - `original`: clean unmodified warp
 * - `magic`: one global white balance + luma-only shading correction + adaptive levels +
 *    ink chroma preservation + unsharp
 * - `grayscale`: partial shadow-lifted luminance + percentile auto-levels + light unsharp
 * - `bw`: shadow-normalized luminance + Sauvola adaptive threshold (mean & variance integrals) +
 *    4-tone edge anti-aliasing + isolated speckle removal for razor-sharp print PDF/PNG
 */
export function applyDocumentFilter(
  sourceCanvas: HTMLCanvasElement,
  filter: DocFilterId,
  /** For ID cards: their background colour is part of the card, not a tint of the light. */
  keepPaperColor: boolean = false,
): HTMLCanvasElement {
  const out = document.createElement('canvas')
  try {
    return renderDocumentFilter(sourceCanvas, filter, keepPaperColor, out)
  } catch (err) {
    out.width = 0
    out.height = 0
    throw err
  }
}

function renderDocumentFilter(
  sourceCanvas: HTMLCanvasElement,
  filter: DocFilterId,
  keepPaperColor: boolean,
  out: HTMLCanvasElement,
): HTMLCanvasElement {
  const w = sourceCanvas.width
  const h = sourceCanvas.height
  out.width = w
  out.height = h
  const outCtx = out.getContext('2d')
  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true })
  if (!outCtx || !srcCtx) {
    throw new Error(tr('Memori browser tidak cukup untuk memproses halaman ini.', 'Not enough browser memory to process this page.'))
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
  const illum = estimatePaperIllumination(src, w, h)
  const sampleIllum = createIlluminationSampler(illum, w, h)

  if (filter === 'grayscale') {
    const lumArr = new Uint8ClampedArray(count)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const [estR, estG, estB] = sampleIllum(x, y)
        const bgL = Math.max(48, 0.299 * estR + 0.587 * estG + 0.114 * estB)
        const i = y * w + x
        const p = i * 4
        const rawL = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]
        const normL = Math.min(255, rawL * Math.min(3.0, 246 / bgL))
        // Mostly shadow-normalized; a 15% raw share keeps a natural (not posterized) tone
        lumArr[i] = Math.round(normL * 0.85 + rawL * 0.15)
      }
    }

    const lut = percentileStretchLut(lumArr, 0.015, 0.96)
    for (let i = 0; i < count; i += 1) {
      const p = i * 4
      const v = lut[lumArr[i]]
      dst[p] = v
      dst[p + 1] = v
      dst[p + 2] = v
      dst[p + 3] = 255
    }
    applyDocumentSharpenInPlace(dst, w, h, 0.25, 6)
    outCtx.putImageData(dstImg, 0, 0)
    return out
  }

  if (filter === 'bw') {
    // Shadow-normalized luminance + 2D integral images (sum & sumSq) for Sauvola adaptive thresholding
    const normLum = new Float32Array(count)
    const integral = new Float64Array((w + 1) * (h + 1))
    const integralSq = new Float64Array((w + 1) * (h + 1))

    for (let y = 0; y < h; y += 1) {
      let rowSum = 0
      let rowSumSq = 0
      const rowOff = y * w
      const intRow = (y + 1) * (w + 1)
      const prevRow = y * (w + 1)

      for (let x = 0; x < w; x += 1) {
        const [estR, estG, estB] = sampleIllum(x, y)
        const bgL = Math.max(48, 0.299 * estR + 0.587 * estG + 0.114 * estB)

        const p = (rowOff + x) * 4
        const l = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]
        const nl = Math.min(255, l * Math.min(3.2, 246 / bgL))

        normLum[rowOff + x] = nl
        rowSum += nl
        rowSumSq += nl * nl
        integral[intRow + x + 1] = integral[prevRow + x + 1] + rowSum
        integralSq[intRow + x + 1] = integralSq[prevRow + x + 1] + rowSumSq
      }
    }

    const r = Math.max(9, Math.min(28, Math.round(Math.min(w, h) * 0.022)))
    const sauvolaK = 0.22
    const band = 6
    const grayGrid = new Uint8Array(count)
    // Inside a large black block the local paper estimate is dark too, so ink is judged on the raw page
    const pageLum = medianSorted(
      Array.from(illum.bgR, (v, i) => 0.299 * v + 0.587 * illum.bgG[i] + 0.114 * illum.bgB[i]),
    )
    const solidInk = pageLum * 0.3

    for (let y = 0; y < h; y += 1) {
      const y0 = Math.max(0, y - r)
      const y1 = Math.min(h - 1, y + r)
      const intY0 = y0 * (w + 1)
      const intY1 = (y1 + 1) * (w + 1)

      for (let x = 0; x < w; x += 1) {
        const x0 = Math.max(0, x - r)
        const x1 = Math.min(w - 1, x + r)
        const boxArea = (x1 - x0 + 1) * (y1 - y0 + 1)
        const sum =
          integral[intY1 + x1 + 1] -
          integral[intY0 + x1 + 1] -
          integral[intY1 + x0] +
          integral[intY0 + x0]
        const sumSq =
          integralSq[intY1 + x1 + 1] -
          integralSq[intY0 + x1 + 1] -
          integralSq[intY1 + x0] +
          integralSq[intY0 + x0]

        const mean = sum / boxArea
        const variance = Math.max(0, sumSq / boxArea - mean * mean)
        const std = Math.sqrt(variance)
        const threshold = mean * (1 + sauvolaK * (std / 128 - 1))

        const curLum = normLum[y * w + x]
        const delta = curLum - threshold
        let val: number
        // Solid near-black areas wider than the window have std≈0 → Sauvola would hollow them out white
        // (mid-gray fills and shadowed paper stay above 50 and keep the adaptive threshold)
        const p = (y * w + x) * 4
        const isSolidInk = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2] < solidInk
        if (curLum < 50 || isSolidInk || delta <= -band) val = 0
        else if (delta < 0) val = 85
        else if (delta < band) val = 170
        else val = 255

        grayGrid[y * w + x] = val
      }
    }

    // Remove isolated single-pixel dark speckles (no dark 8-neighbor); a two-pixel dot can be a decimal point
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = y * w + x
        let v = grayGrid[idx]
        if (v < 128 && x > 0 && x < w - 1 && y > 0 && y < h - 1) {
          let darkNeighbors = 0
          for (let ky = -1; ky <= 1; ky += 1) {
            const kRow = (y + ky) * w
            for (let kx = -1; kx <= 1; kx += 1) {
              if (kx === 0 && ky === 0) continue
              if (grayGrid[kRow + x + kx] < 200) darkNeighbors += 1
            }
          }
          if (darkNeighbors === 0) {
            v = 255
          }
        }
        const p = idx * 4
        dst[p] = v
        dst[p + 1] = v
        dst[p + 2] = v
        dst[p + 3] = 255
      }
    }

    outCtx.putImageData(dstImg, 0, 0)
    return out
  }

  // 'magic': global white balance + local luma shading division + adaptive contrast + white-paper cleanup + sharpen.
  // Per-channel local division would also "white-balance" large pastel/colored fills into gray/white
  // blotches, so color cast is removed once from the median paper color and shading is fixed on luma only.
  const normLum = new Uint8ClampedArray(count)
  const tempRgb = new Uint8ClampedArray(count * 3)
  const paperR = Math.max(48, medianSorted(Array.from(illum.bgR)))
  const paperG = Math.max(48, medianSorted(Array.from(illum.bgG)))
  const paperB = Math.max(48, medianSorted(Array.from(illum.bgB)))
  const paperL = 0.299 * paperR + 0.587 * paperG + 0.114 * paperB
  const wbR = keepPaperColor ? 1 : paperL / paperR
  const wbG = keepPaperColor ? 1 : paperL / paperG
  const wbB = keepPaperColor ? 1 : paperL / paperB

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [estR, estG, estB] = sampleIllum(x, y)
      const shade = Math.min(3.2, 246 / Math.max(48, 0.299 * estR * wbR + 0.587 * estG * wbG + 0.114 * estB * wbB))

      const i = y * w + x
      const p4 = i * 4
      const p3 = i * 3

      const gainR = shade * wbR
      const gainG = shade * wbG
      const gainB = shade * wbB

      const nr = Math.min(255, Math.max(0, Math.round(src[p4] * gainR)))
      const ng = Math.min(255, Math.max(0, Math.round(src[p4 + 1] * gainG)))
      const nb = Math.min(255, Math.max(0, Math.round(src[p4 + 2] * gainB)))

      tempRgb[p3] = nr
      tempRgb[p3 + 1] = ng
      tempRgb[p3 + 2] = nb
      normLum[i] = Math.round(0.299 * nr + 0.587 * ng + 0.114 * nb)
    }
  }

  const magicLut = percentileStretchLut(normLum, 0.015, 0.94)

  for (let i = 0; i < count; i += 1) {
    const p3 = i * 3
    const p4 = i * 4
    const curL = normLum[i]
    const chroma =
      Math.max(tempRgb[p3], tempRgb[p3 + 1], tempRgb[p3 + 2]) -
      Math.min(tempRgb[p3], tempRgb[p3 + 1], tempRgb[p3 + 2])
    // One continuous colorfulness weight (smoothstep 14→40) instead of a hard chroma=26 switch, so
    // tinted paper does not flicker between "neutralize" and "boost" (speckle), and highlighter or
    // pastel fills are not bleached by the white push.
    const t = Math.min(1, Math.max(0, (chroma - 14) / 26))
    const k = t * t * (3 - 2 * t)
    let targetL = magicLut[curL]
    if (targetL > 232) {
      targetL = Math.min(255, Math.round(targetL + (255 - targetL) * 0.65 * (1 - k)))
    }

    const scaleL = curL > 1 ? targetL / curL : 0
    let r = tempRgb[p3] * scaleL
    let g = tempRgb[p3 + 1] * scaleL
    let b = tempRgb[p3 + 2] * scaleL

    const neutralMix = Math.max(0, Math.min(1, (targetL - 224) / 20)) * (1 - k)
    const sat = 1 + 0.1 * k
    r = targetL + (r - targetL) * sat * (1 - neutralMix)
    g = targetL + (g - targetL) * sat * (1 - neutralMix)
    b = targetL + (b - targetL) * sat * (1 - neutralMix)

    dst[p4] = r <= 0 ? 0 : r >= 255 ? 255 : Math.round(r)
    dst[p4 + 1] = g <= 0 ? 0 : g >= 255 ? 255 : Math.round(g)
    dst[p4 + 2] = b <= 0 ? 0 : b >= 255 ? 255 : Math.round(b)
    dst[p4 + 3] = 255
  }

  applyDocumentSharpenInPlace(dst, w, h, 0.45, 5)
  outCtx.putImageData(dstImg, 0, 0)
  return out
}

const HEX_POPCOUNT = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4] as const

function hexNibbleValue(code: number): number {
  if (code >= 48 && code <= 57) return code - 48
  if (code >= 65 && code <= 70) return code - 55
  if (code >= 97 && code <= 102) return code - 87
  return -1
}

function encodeBitsToHex64(bits: Uint8Array): string {
  let hex = ''
  for (let i = 0; i < 64; i += 4) {
    const nibble = (bits[i] << 3) | (bits[i + 1] << 2) | (bits[i + 2] << 1) | bits[i + 3]
    hex += nibble.toString(16)
  }
  return hex
}

/**
 * Computes upright and 180-degree rotated 64-bit difference hashes (dHash)
 * over a 9x8 grid of `canvas`. Each cell is measured against its own paper brightness, so uneven room
 * light does not make different pages look alike. Temporary canvases are released.
 */
export function computeDocumentPerceptualHashes(canvas: HTMLCanvasElement): {
  hash: string
  hashRotated180: string
} {
  const zero = '0000000000000000'
  if (canvas.width < 1 || canvas.height < 1) {
    return { hash: zero, hashRotated180: zero }
  }

  const cell = 12
  const tmp = document.createElement('canvas')
  tmp.width = 9 * cell
  tmp.height = 8 * cell
  try {
    const ctx = tmp.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      return { hash: zero, hashRotated180: zero }
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(canvas, 0, 0, tmp.width, tmp.height)
    const rgba = ctx.getImageData(0, 0, tmp.width, tmp.height).data

    const gray = new Float32Array(72)
    const lumas = new Float32Array(cell * cell)
    for (let i = 0; i < 72; i += 1) {
      const x0 = (i % 9) * cell
      const y0 = Math.floor(i / 9) * cell
      let sum = 0
      for (let k = 0; k < lumas.length; k += 1) {
        const p = ((y0 + Math.floor(k / cell)) * tmp.width + x0 + (k % cell)) * 4
        lumas[k] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]
        sum += lumas[k]
      }
      lumas.sort()
      const paper = lumas[Math.floor(lumas.length * 0.95)]
      gray[i] = sum / lumas.length / Math.max(1, paper)
    }

    const uprightBits = new Uint8Array(64)
    const rotatedBits = new Uint8Array(64)
    for (let y = 0; y < 8; y += 1) {
      const row = y * 9
      const rotRow = (7 - y) * 9
      for (let x = 0; x < 8; x += 1) {
        const bitIdx = y * 8 + x
        uprightBits[bitIdx] = gray[row + x] > gray[row + x + 1] ? 1 : 0
        rotatedBits[bitIdx] = gray[rotRow + (8 - x)] > gray[rotRow + (7 - x)] ? 1 : 0
      }
    }

    return {
      hash: encodeBitsToHex64(uprightBits),
      hashRotated180: encodeBitsToHex64(rotatedBits),
    }
  } finally {
    tmp.width = 0
    tmp.height = 0
  }
}

/**
 * Computes a 64-bit perceptual difference hash (dHash) over a 9x8 grayscale
 * downsampled warped document canvas, returning a 16-character lowercase hex string.
 */
export function computeDocumentPerceptualHash(canvas: HTMLCanvasElement): string {
  return computeDocumentPerceptualHashes(canvas).hash
}

/**
 * Returns the Hamming bit distance (0..64) between two 64-bit hex hashes.
 */
export function hammingDistanceHex64(a: string, b: string): number {
  const ca = a.trim()
  const cb = b.trim()
  if (ca.length !== 16 || cb.length !== 16) {
    return 64
  }
  let bits = 0
  for (let i = 0; i < 16; i += 1) {
    const na = hexNibbleValue(ca.charCodeAt(i))
    const nb = hexNibbleValue(cb.charCodeAt(i))
    if (na < 0 || nb < 0) return 64
    bits += HEX_POPCOUNT[na ^ nb]
  }
  return bits
}

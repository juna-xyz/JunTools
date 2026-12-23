import type { AiSrModelId } from './ai-sr-engine'

export type ImageSrLevelId = 'l1-fast' | 'l2-balanced' | 'l3-ultra'

export type ImageSrScale = 1.5 | 2 | 3 | 4

export type ImageSrOutputMime = 'image/png' | 'image/webp' | 'image/jpeg'

export interface ImageSrLevelSpec {
  id: ImageSrLevelId
  badge: string
  name: string
  nameEn: string
  engineKind: 'dsp' | 'ai'
  modelId?: AiSrModelId
  engineBadge: string
  algorithm: string
  description: string
  descriptionEn: string
  allowedScales: readonly ImageSrScale[]
  defaultScaleDesktop: ImageSrScale
  defaultScaleMobile: ImageSrScale
}

export const IMAGE_SR_LEVELS: Record<ImageSrLevelId, ImageSrLevelSpec> = {
  'l1-fast': {
    id: 'l1-fast',
    badge: 'Level 1',
    name: 'Fast DSP',
    nameEn: 'Fast DSP',
    engineKind: 'dsp',
    engineBadge: 'DSP · 0 KB',
    algorithm: 'Catmull-Rom Cubic + Fast CAS',
    description:
      'Tanpa unduh model AI (0 KB). Resampling Catmull-Rom Bicubic super cepat + penajaman CAS ringan di Web Worker untuk hasil instan.',
    descriptionEn:
      'Zero model download (0 KB). Ultra-fast Catmull-Rom cubic resampling + lightweight luminance CAS in a Web Worker for instant crispness.',
    allowedScales: [1.5, 2],
    defaultScaleDesktop: 2,
    defaultScaleMobile: 2,
  },
  'l2-balanced': {
    id: 'l2-balanced',
    badge: 'Level 2',
    name: 'Balanced AI',
    nameEn: 'Balanced AI',
    engineKind: 'ai',
    modelId: 'espcn-x3',
    engineBadge: 'AI · ~242 KB',
    algorithm: 'Pre-Denoise + ESPCN 3× + Edge Detail',
    description:
      'Model neural ringan (~242 KB + engine AI ~6 MB sekali unduh, cache lokal) dengan pre-denoise tepi-terjaga, tile overlap mulus & detail adaptif yang lebih bersih dari Level 1.',
    descriptionEn:
      'Lightweight neural SR (~242 KB + one-time ~6 MB AI engine, locally cached) with edge-preserving pre-denoise, seamless feathered tiling & balanced detail cleaner than Level 1.',
    allowedScales: [2, 3],
    defaultScaleDesktop: 3,
    defaultScaleMobile: 2,
  },
  'l3-ultra': {
    id: 'l3-ultra',
    badge: 'Level 3',
    name: 'High-Detail AI + Deblur',
    nameEn: 'High-Detail AI + Deblur',
    engineKind: 'ai',
    modelId: 'realesr-general-x4v3',
    engineBadge: 'AI Deblur · ~4.6 MB',
    algorithm: 'Real-ESRGAN v3 + Natural Detail',
    description:
      'Restorasi AI resolusi tinggi (~4.6 MB, cache lokal) dengan tile overlap lebar + restorasi detail frekuensi natural tanpa efek plastik/halo.',
    descriptionEn:
      'High-detail AI restoration (~4.6 MB, locally cached) with wide raised-cosine tiling & natural frequency-separated detail with zero plastic/halo.',
    allowedScales: [3, 4],
    defaultScaleDesktop: 4,
    defaultScaleMobile: 3,
  },
}

export const SR_IMAGE_MAX_BYTES_MOBILE = 12 * 1024 * 1024 // 12 MB
export const SR_IMAGE_MAX_BYTES_DESKTOP = 25 * 1024 * 1024 // 25 MB

export const SR_IMAGE_MAX_EDGE_MOBILE = 3072
export const SR_IMAGE_MAX_PIXELS_MOBILE = 9_000_000 // 9 MP

export const SR_IMAGE_MAX_EDGE_DESKTOP = 4096
export const SR_IMAGE_MAX_PIXELS_DESKTOP = 16_000_000 // 16 MP

/** Largest full-scale (3×/4×) picture the AI levels build before fitting it to the target. */
export const SR_NATIVE_MAX_PIXELS_MOBILE = 36_000_000
export const SR_NATIVE_MAX_PIXELS_DESKTOP = 64_000_000

/** Pixels of the pictures a level holds at the same time, for the memory figure in the interface. */
const AI_LEVEL_MEMORY = {
  'l2-balanced': { nativeScale: 3, tileMobile: 192, tileDesktop: 256, extraTargets: 0 },
  'l3-ultra': { nativeScale: 4, tileMobile: 96, tileDesktop: 144, extraTargets: 1 },
} as const

function estimateRamBytes(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  level: ImageSrLevelId,
  isMobile: boolean,
): number {
  const base = srcW * srcH * 4 + dstW * dstH * 4
  // Level 1 keeps one intermediate picture with 16-bit channels
  if (level === 'l1-fast') return base + dstW * srcH * 8
  const spec = AI_LEVEL_MEMORY[level]
  const cap = isMobile ? SR_NATIVE_MAX_PIXELS_MOBILE : SR_NATIVE_MAX_PIXELS_DESKTOP
  const shrink = Math.min(1, Math.sqrt(cap / (srcW * srcH)) / spec.nativeScale)
  const nativeW = srcW * shrink * spec.nativeScale
  const nativeH = srcH * shrink * spec.nativeScale
  const bandH = Math.min(nativeH, (isMobile ? spec.tileMobile : spec.tileDesktop) * spec.nativeScale)
  const whileTiling = nativeW * nativeH * 4 + nativeW * bandH * 16
  const whileFitting = nativeW * nativeH * 4 + dstW * nativeH * 8
  return base + spec.extraTargets * dstW * dstH * 4 + Math.max(whileTiling, whileFitting)
}

export interface SafeSrImageTarget {
  requestedWidth: number
  requestedHeight: number
  targetWidth: number
  targetHeight: number
  effectiveScaleX: number
  effectiveScaleY: number
  wasClamped: boolean
  alreadyAtCap: boolean
  estimatedMegapixels: number
  estimatedRamMb: number
  maxEdgeCeiling: number
  maxPixelCeiling: number
}

export function computeSafeSrImageTarget(
  srcWidth: number,
  srcHeight: number,
  desiredScale: number,
  isMobile: boolean,
  level: ImageSrLevelId,
): SafeSrImageTarget {
  const maxEdge = isMobile ? SR_IMAGE_MAX_EDGE_MOBILE : SR_IMAGE_MAX_EDGE_DESKTOP
  const maxPixels = isMobile ? SR_IMAGE_MAX_PIXELS_MOBILE : SR_IMAGE_MAX_PIXELS_DESKTOP

  const safeSrcW = Math.max(1, Math.round(srcWidth))
  const safeSrcH = Math.max(1, Math.round(srcHeight))
  const requestedWidth = Math.max(1, Math.round(safeSrcW * desiredScale))
  const requestedHeight = Math.max(1, Math.round(safeSrcH * desiredScale))

  let clampFactor = 1
  const longest = Math.max(requestedWidth, requestedHeight)
  if (longest > maxEdge) {
    clampFactor = Math.min(clampFactor, maxEdge / longest)
  }
  const area = requestedWidth * requestedHeight
  if (area * clampFactor * clampFactor > maxPixels) {
    clampFactor = Math.min(clampFactor, Math.sqrt(maxPixels / area))
  }

  const targetWidth =
    clampFactor >= 1 ? requestedWidth : Math.max(1, Math.floor(requestedWidth * clampFactor))
  const targetHeight =
    clampFactor >= 1 ? requestedHeight : Math.max(1, Math.floor(requestedHeight * clampFactor))

  const wasClamped = targetWidth < requestedWidth || targetHeight < requestedHeight
  const alreadyAtCap = targetWidth <= safeSrcW && targetHeight <= safeSrcH

  const estimatedRamMb = Math.max(
    1,
    Math.ceil(
      estimateRamBytes(safeSrcW, safeSrcH, targetWidth, targetHeight, level, isMobile) / (1024 * 1024),
    ),
  )

  return {
    requestedWidth,
    requestedHeight,
    targetWidth,
    targetHeight,
    effectiveScaleX: targetWidth / safeSrcW,
    effectiveScaleY: targetHeight / safeSrcH,
    wasClamped,
    alreadyAtCap,
    estimatedMegapixels: Number(((targetWidth * targetHeight) / 1_000_000).toFixed(2)),
    estimatedRamMb,
    maxEdgeCeiling: maxEdge,
    maxPixelCeiling: maxPixels,
  }
}

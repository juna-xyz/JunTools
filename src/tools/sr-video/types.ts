import type { VideoFormatLabel } from '../../core/file-validator'

export type VideoSrLevelId = 'l1-fast' | 'l2-balanced' | 'l3-ultra'

export interface VideoSrLevelSpec {
  id: VideoSrLevelId
  badge: string
  name: string
  scaleFactor: number
  algorithm: string
  description: string
  maxWidthDesktop: number
  maxHeightDesktop: number
  maxWidthMobile: number
  maxHeightMobile: number
  crf: number
  audioBitrate: string
}

export const VIDEO_SR_LEVELS: Record<VideoSrLevelId, VideoSrLevelSpec> = {
  'l1-fast': {
    id: 'l1-fast',
    badge: 'Level 1',
    name: 'Fast Crisp (1.5×)',
    scaleFactor: 1.5,
    algorithm: 'Lanczos + Unsharp 3×3 · Maks 1080p',
    description:
      'Resampling Lanczos akurat dengan penajaman cepat untuk memperjelas video 480p/720p menjadi Full HD.',
    maxWidthDesktop: 1920,
    maxHeightDesktop: 1080,
    maxWidthMobile: 1920,
    maxHeightMobile: 1080,
    crf: 22,
    audioBitrate: '128k',
  },
  'l2-balanced': {
    id: 'l2-balanced',
    badge: 'Level 2',
    name: 'Balanced Detail (2×)',
    scaleFactor: 2,
    algorithm: 'hqdn3d + Lanczos + CAS · Maks 1440p',
    description:
      'Denoise temporal ringan (hqdn3d), upscale Lanczos penuh chroma, lalu Contrast Adaptive Sharpen (CAS).',
    maxWidthDesktop: 2560,
    maxHeightDesktop: 1440,
    maxWidthMobile: 1920,
    maxHeightMobile: 1080,
    crf: 20,
    audioBitrate: '128k',
  },
  'l3-ultra': {
    id: 'l3-ultra',
    badge: 'Level 3',
    name: 'High-Detail Multi-Pass (3×)',
    scaleFactor: 3,
    algorithm: 'hqdn3d + 2-Pass Lanczos + CAS · Maks 4K',
    description:
      'Denoise 3D kuat, upscale progresif 2 tahap dengan penajaman antar-tahap, serta CAS tinggi hingga 4K (desktop).',
    maxWidthDesktop: 3840,
    maxHeightDesktop: 2160,
    maxWidthMobile: 2560,
    maxHeightMobile: 1440,
    crf: 18,
    audioBitrate: '160k',
  },
}

export interface VideoSrSettings {
  level: VideoSrLevelId
  muteAudio: boolean
}

export interface LoadedSrVideoInfo {
  file: File
  name: string
  size: number
  formatLabel: VideoFormatLabel
  extension: string
  previewUrl: string
  duration: number | null
  width: number | null
  height: number | null
}

export interface VideoSrResult {
  blob: Blob
  previewUrl: string
  fileName: string
  inputSize: number
  outputSize: number
  inputWidth: number | null
  inputHeight: number | null
  outputWidth: number | null
  outputHeight: number | null
  level: VideoSrLevelId
  elapsedMs: number
  threadingMode: 'multi-thread' | 'single-thread'
}

export const DEFAULT_VIDEO_SR_SETTINGS: VideoSrSettings = {
  level: 'l1-fast',
  muteAudio: false,
}

export const SR_VIDEO_HARD_MAX_DESKTOP_BYTES = 120 * 1024 * 1024 // 120 MB
export const SR_VIDEO_HARD_MAX_MOBILE_BYTES = 40 * 1024 * 1024 // 40 MB

export const SR_VIDEO_SOFT_BYTES_DESKTOP = 50 * 1024 * 1024 // 50 MB
export const SR_VIDEO_SOFT_BYTES_MOBILE = 20 * 1024 * 1024 // 20 MB
export const SR_VIDEO_SOFT_DURATION_DESKTOP_SEC = 45
export const SR_VIDEO_SOFT_DURATION_MOBILE_SEC = 20

export interface SafeSrVideoTarget {
  targetWidth: number
  targetHeight: number
  midWidth: number
  midHeight: number
  capWidth: number
  capHeight: number
  wasClamped: boolean
  alreadyAtCap: boolean
}

function toEvenDim(value: number): number {
  const floored = Math.floor(value)
  return Math.max(2, floored - (floored % 2))
}

export function computeSafeSrVideoTarget(
  srcWidth: number | null,
  srcHeight: number | null,
  levelId: VideoSrLevelId,
  isMobile: boolean,
): SafeSrVideoTarget | null {
  if (!srcWidth || !srcHeight || srcWidth <= 0 || srcHeight <= 0) {
    return null
  }

  const spec = VIDEO_SR_LEVELS[levelId]
  const capW = isMobile ? spec.maxWidthMobile : spec.maxWidthDesktop
  const capH = isMobile ? spec.maxHeightMobile : spec.maxHeightDesktop

  const rawW = srcWidth * spec.scaleFactor
  const rawH = srcHeight * spec.scaleFactor

  const clampScale = Math.min(1, capW / rawW, capH / rawH)
  const targetWidth = toEvenDim(rawW * clampScale)
  const targetHeight = toEvenDim(rawH * clampScale)

  const midWidth = toEvenDim(Math.sqrt(srcWidth * targetWidth))
  const midHeight = toEvenDim(Math.sqrt(srcHeight * targetHeight))

  const wasClamped = clampScale < 1
  const alreadyAtCap = targetWidth <= srcWidth && targetHeight <= srcHeight

  return {
    targetWidth,
    targetHeight,
    midWidth,
    midHeight,
    capWidth: capW,
    capHeight: capH,
    wasClamped,
    alreadyAtCap,
  }
}

export function buildSrVideoFilterChain(
  levelId: VideoSrLevelId,
  target: SafeSrVideoTarget | null,
): string {
  const spec = VIDEO_SR_LEVELS[levelId]
  const s = spec.scaleFactor
  const wExpr = target
    ? String(target.targetWidth)
    : `trunc(min(${spec.maxWidthDesktop},iw*${s})/2)*2`
  const hExpr = target
    ? String(target.targetHeight)
    : `trunc(min(${spec.maxHeightDesktop},ih*${s})/2)*2`

  if (levelId === 'l1-fast') {
    return `scale=${wExpr}:${hExpr}:flags=lanczos+accurate_rnd,unsharp=3:3:0.35:3:3:0.0`
  }

  if (levelId === 'l2-balanced') {
    return `hqdn3d=1.2:0.9:2.5:2.0,scale=${wExpr}:${hExpr}:flags=lanczos+accurate_rnd+full_chroma_int,cas=strength=0.35,unsharp=5:5:0.45:5:5:0.0`
  }

  // Level 3: multi-pass progressive enhancement
  if (
    target &&
    target.midWidth > 2 &&
    target.midHeight > 2 &&
    target.midWidth < target.targetWidth &&
    target.midHeight < target.targetHeight
  ) {
    return [
      'hqdn3d=2.0:1.5:3.5:2.5',
      `scale=${target.midWidth}:${target.midHeight}:flags=lanczos+accurate_rnd+full_chroma_int`,
      'unsharp=3:3:0.30:3:3:0.0',
      `scale=${wExpr}:${hExpr}:flags=lanczos+accurate_rnd+full_chroma_int`,
      'cas=strength=0.55',
      'unsharp=5:5:0.55:5:5:0.0',
    ].join(',')
  }

  return [
    'hqdn3d=2.0:1.5:3.5:2.5',
    `scale=${wExpr}:${hExpr}:flags=lanczos+accurate_rnd+full_chroma_int`,
    'cas=strength=0.55',
    'unsharp=5:5:0.65:5:5:0.0',
  ].join(',')
}

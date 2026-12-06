import type { VideoFormatLabel } from '../../core/file-validator'
import type { AiSrModelId } from '../../core/sr/ai-sr-engine'

export type VideoSrLevelId = 'l1-fast' | 'l2-balanced' | 'l3-ultra'

export type VideoAiFps = 10 | 12 | 15 | 24

export interface VideoSrLevelSpec {
  id: VideoSrLevelId
  badge: string
  name: string
  nameEn: string
  engineKind: 'dsp' | 'ai'
  modelId?: AiSrModelId
  engineBadge: string
  scaleFactor: number
  algorithm: string
  description: string
  descriptionEn: string
  maxWidthDesktop: number
  maxHeightDesktop: number
  maxWidthMobile: number
  maxHeightMobile: number
  crf: number
  audioBitrate: string
  aiMaxBytesDesktop?: number
  aiMaxBytesMobile?: number
  aiMaxDurationDesktopSec?: number
  aiMaxDurationMobileSec?: number
  aiMaxFramesDesktop?: number
  aiMaxFramesMobile?: number
}

export const VIDEO_SR_LEVELS: Record<VideoSrLevelId, VideoSrLevelSpec> = {
  'l1-fast': {
    id: 'l1-fast',
    badge: 'Level 1',
    name: 'Fast DSP (1.5×)',
    nameEn: 'Fast DSP (1.5×)',
    engineKind: 'dsp',
    engineBadge: 'FFmpeg · 0 KB',
    scaleFactor: 1.5,
    algorithm: 'Lanczos + Unsharp 3×3 · Maks 1080p',
    description:
      'Tanpa unduh model AI (0 KB). Resampling Lanczos cepat di FFmpeg WASM untuk memperjelas video 480p/720p ke 1080p.',
    descriptionEn:
      'Zero model download (0 KB). Fast FFmpeg WASM Lanczos resampling + unsharp for crisp 480p/720p to 1080p upgrades.',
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
    name: 'Balanced AI (2×)',
    nameEn: 'Balanced AI (2×)',
    engineKind: 'ai',
    modelId: 'espcn-x3',
    engineBadge: 'AI · ~242 KB',
    scaleFactor: 2,
    algorithm: 'ESPCN ONNX Frame-by-Frame · Maks 1080p',
    description:
      'Inferensi AI per-frame memakai ESPCN (~242 KB, cache lokal) + re-mux H.264 untuk klip singkat hingga 15 detik.',
    descriptionEn:
      'Frame-by-frame client-side ESPCN AI inference (~242 KB, cached locally) + H.264 mux for short clips up to 15s.',
    maxWidthDesktop: 1920,
    maxHeightDesktop: 1080,
    maxWidthMobile: 1280,
    maxHeightMobile: 720,
    crf: 20,
    audioBitrate: '128k',
    aiMaxBytesDesktop: 50 * 1024 * 1024,
    aiMaxBytesMobile: 20 * 1024 * 1024,
    aiMaxDurationDesktopSec: 15,
    aiMaxDurationMobileSec: 10,
    aiMaxFramesDesktop: 180,
    aiMaxFramesMobile: 90,
  },
  'l3-ultra': {
    id: 'l3-ultra',
    badge: 'Level 3',
    name: 'High-Detail AI + Deblur (3×)',
    nameEn: 'High-Detail AI + Deblur (3×)',
    engineKind: 'ai',
    modelId: 'realesr-general-x4v3',
    engineBadge: 'AI Deblur · ~4.6 MB',
    scaleFactor: 3,
    algorithm: 'Real-ESRGAN Compact v3 (Tiled AI) · Maks 1440p',
    description:
      'Restorasi AI & deblur per-frame dengan Real-ESRGAN Compact (~4.6 MB, tiled aman RAM) untuk klip blur ≤ 10 detik.',
    descriptionEn:
      'Per-frame AI restoration & deblurring via Real-ESRGAN Compact (~4.6 MB, memory-safe tiling) for blurry clips ≤ 10s.',
    maxWidthDesktop: 2560,
    maxHeightDesktop: 1440,
    maxWidthMobile: 1920,
    maxHeightMobile: 1080,
    crf: 18,
    audioBitrate: '160k',
    aiMaxBytesDesktop: 30 * 1024 * 1024,
    aiMaxBytesMobile: 12 * 1024 * 1024,
    aiMaxDurationDesktopSec: 10,
    aiMaxDurationMobileSec: 6,
    aiMaxFramesDesktop: 90,
    aiMaxFramesMobile: 45,
  },
}

export const VIDEO_AI_FPS_OPTIONS: readonly VideoAiFps[] = [10, 12, 15, 24]

export interface VideoSrSettings {
  level: VideoSrLevelId
  muteAudio: boolean
  aiFps: VideoAiFps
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
  aiBackend?: string
  processedFrames?: number
  fromCache?: boolean
}

export const DEFAULT_VIDEO_SR_SETTINGS: VideoSrSettings = {
  level: 'l1-fast',
  muteAudio: false,
  aiFps: 12,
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

  return [
    'hqdn3d=2.0:1.5:3.5:2.5',
    `scale=${wExpr}:${hExpr}:flags=lanczos+accurate_rnd+full_chroma_int`,
    'cas=strength=0.55',
    'unsharp=5:5:0.65:5:5:0.0',
  ].join(',')
}

import type { VideoFormatLabel } from '../../core/file-validator'

export type VideoCompressionPreset = 'wa' | 'light' | 'balanced' | 'extra-small'

export interface VideoPresetSpec {
  id: VideoCompressionPreset
  label: string
  specLabel: string
  /** Limits for the long and the short side, so an upright phone video keeps the same quality. */
  maxLongSide: number
  maxShortSide: number
  crf: number
  ffmpegPreset: 'ultrafast' | 'veryfast'
  audioBitrate: string
  /** When set, encode with a bitrate computed from the video duration so the file lands under this size (decimal bytes). */
  targetBytes?: number
}

export const VIDEO_PRESETS: Record<VideoCompressionPreset, VideoPresetSpec> = {
  wa: {
    id: 'wa',
    label: 'Status / Chat WA',
    specLabel: 'Maks 720p · target < 16 MB',
    maxLongSide: 1280,
    maxShortSide: 720,
    crf: 28, // only used when the duration is unknown and no bitrate can be computed
    ffmpegPreset: 'veryfast',
    audioBitrate: '96k',
    targetBytes: 16_000_000,
  },
  light: {
    id: 'light',
    label: 'Ringan (LMS / Chat)',
    specLabel: 'Maks 720p · H.264 CRF 28 · cepat',
    maxLongSide: 1280,
    maxShortSide: 720,
    crf: 28,
    ffmpegPreset: 'ultrafast',
    audioBitrate: '96k',
  },
  balanced: {
    id: 'balanced',
    label: 'Seimbang (HD)',
    specLabel: 'Maks 1080p · H.264 CRF 24 · tajam',
    maxLongSide: 1920,
    maxShortSide: 1080,
    crf: 24,
    ffmpegPreset: 'veryfast',
    audioBitrate: '128k',
  },
  'extra-small': {
    id: 'extra-small',
    label: 'Ekstra Kecil',
    specLabel: 'Maks 480p · H.264 CRF 32 · hemat kuota',
    maxLongSide: 854,
    maxShortSide: 480,
    crf: 32,
    ffmpegPreset: 'ultrafast',
    audioBitrate: '64k',
  },
}

/** FFmpeg filter that fits the video inside the preset without enlarging it, with even sides for H.264. */
export function buildScaleFilter({ maxLongSide, maxShortSide }: VideoPresetSpec): string {
  const width = `if(gte(iw,ih),min(${maxLongSide},iw),min(${maxShortSide},iw))`
  const height = `if(gte(iw,ih),min(${maxShortSide},ih),min(${maxLongSide},ih))`
  return `scale='${width}':'${height}':force_original_aspect_ratio=decrease,scale='max(2,trunc(iw/2)*2)':'max(2,trunc(ih/2)*2)'`
}

/** Leave ~8% of the budget for the MP4 container and rate-control drift. */
const TARGET_SIZE_SAFETY = 0.92
const MIN_VIDEO_KBPS = 150
const MAX_VIDEO_KBPS = 2500
const LOW_QUALITY_VIDEO_KBPS = 350

export interface TargetBitratePlan {
  videoKbps: number
  /** Computed bitrate is so low the picture will look noticeably soft. */
  lowQuality: boolean
}

/** Video bitrate that should fit `spec.targetBytes`; `null` when the preset has no target or the duration is unknown. */
export function planTargetBitrate(
  spec: VideoPresetSpec,
  durationSec: number | null,
  muted: boolean,
  sourceBytes: number,
): TargetBitratePlan | null {
  if (!spec.targetBytes || !durationSec || !Number.isFinite(durationSec) || durationSec <= 0) return null
  const audioKbps = muted ? 0 : Number.parseInt(spec.audioBitrate, 10) || 0
  const totalKbps = (spec.targetBytes * 8 * TARGET_SIZE_SAFETY) / durationSec / 1000
  const wantedKbps = Math.round(totalKbps - audioKbps)
  const fitKbps = Math.min(MAX_VIDEO_KBPS, Math.max(MIN_VIDEO_KBPS, wantedKbps))
  // ABR can't beat the source: never ask for more bitrate than the original already averages
  const sourceKbps = Math.floor((sourceBytes * 8) / durationSec / 1000)
  return {
    videoKbps: Math.min(fitKbps, Math.max(MIN_VIDEO_KBPS, sourceKbps)),
    lowQuality: wantedKbps < LOW_QUALITY_VIDEO_KBPS,
  }
}

export interface VideoCompressorSettings {
  preset: VideoCompressionPreset
  muteAudio: boolean
}

export interface LoadedVideoInfo {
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

export interface VideoCompressionResult {
  blob: Blob
  previewUrl: string
  fileName: string
  inputSize: number
  outputSize: number
  elapsedMs: number
  completedAt: number
  /** Size budget of the preset this result was made with (decimal bytes), if any. */
  targetBytes?: number
}

export type EngineLoadState = 'idle' | 'loading' | 'ready' | 'error'

export const DEFAULT_VIDEO_SETTINGS: VideoCompressorSettings = {
  preset: 'light',
  muteAudio: false,
}

export const VIDEO_SOFT_WARNING_DESKTOP_BYTES = 100 * 1024 * 1024 // 100 MB
export const VIDEO_SOFT_WARNING_MOBILE_BYTES = 50 * 1024 * 1024 // 50 MB
/** Hard caps: FFmpeg.wasm keeps the whole input + output in tab memory (≈2 GB ArrayBuffer ceiling); past this it OOM-crashes. */
export const VIDEO_HARD_MAX_DESKTOP_BYTES = 2000 * 1024 * 1024 // ~2 GB
export const VIDEO_HARD_MAX_MOBILE_BYTES = 512 * 1024 * 1024 // 512 MB

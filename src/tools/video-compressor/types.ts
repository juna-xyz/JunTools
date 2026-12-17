import type { VideoFormatLabel } from '../../core/file-validator'

export type VideoCompressionPreset = 'light' | 'balanced' | 'extra-small'

export interface VideoPresetSpec {
  id: VideoCompressionPreset
  label: string
  specLabel: string
  maxWidth: number
  maxHeight: number
  crf: number
  ffmpegPreset: 'ultrafast' | 'veryfast'
  audioBitrate: string
}

export const VIDEO_PRESETS: Record<VideoCompressionPreset, VideoPresetSpec> = {
  light: {
    id: 'light',
    label: 'Ringan (WA / LMS)',
    specLabel: 'Maks 720p · H.264 CRF 28 · cepat',
    maxWidth: 1280,
    maxHeight: 720,
    crf: 28,
    ffmpegPreset: 'ultrafast',
    audioBitrate: '96k',
  },
  balanced: {
    id: 'balanced',
    label: 'Seimbang (HD)',
    specLabel: 'Maks 1080p · H.264 CRF 24 · tajam',
    maxWidth: 1920,
    maxHeight: 1080,
    crf: 24,
    ffmpegPreset: 'veryfast',
    audioBitrate: '128k',
  },
  'extra-small': {
    id: 'extra-small',
    label: 'Ekstra Kecil',
    specLabel: 'Maks 480p · H.264 CRF 32 · hemat kuota',
    maxWidth: 854,
    maxHeight: 480,
    crf: 32,
    ffmpegPreset: 'ultrafast',
    audioBitrate: '64k',
  },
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

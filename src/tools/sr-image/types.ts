import type { ImageFormatLabel } from '../../core/file-validator'
import type {
  ImageSrLevelId,
  ImageSrOutputMime,
  ImageSrScale,
} from '../../core/sr/image-sr-types'

export interface ImageSrSettings {
  level: ImageSrLevelId
  scale: ImageSrScale
  outputMime: ImageSrOutputMime
  qualityPercent: number
}

export interface LoadedSrImageInfo {
  file: File
  name: string
  size: number
  formatLabel: ImageFormatLabel
  sourceMime: string
  previewUrl: string
  naturalWidth: number
  naturalHeight: number
  hasAlpha: boolean
  needsMainThreadFallback: boolean
}

export interface ImageSrResult {
  blob: Blob
  previewUrl: string
  fileName: string
  mime: ImageSrOutputMime
  inputSize: number
  outputSize: number
  inputWidth: number
  inputHeight: number
  outputWidth: number
  outputHeight: number
  level: ImageSrLevelId
  elapsedMs: number
  engineLabel: string
  fromCache?: boolean
  completedAt: number
}

export const DEFAULT_IMAGE_SR_SETTINGS: ImageSrSettings = {
  level: 'l2-balanced',
  scale: 3,
  outputMime: 'image/png',
  qualityPercent: 92,
}

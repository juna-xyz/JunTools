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
  /** Has at least one see-through pixel. */
  hasAlpha: boolean
  /** Several frames, of which only the first is processed. */
  animated: boolean
  /** Original size of a HEIC that this browser could only open smaller. */
  reducedFrom: string | null
  needsMainThreadFallback: boolean
}

export interface ImageSrResult {
  blob: Blob
  previewUrl: string
  mime: ImageSrOutputMime
  inputSize: number
  outputSize: number
  inputWidth: number
  inputHeight: number
  outputWidth: number
  outputHeight: number
  /** The settings that produced this file, which may differ from the ones on screen by now. */
  settings: ImageSrSettings
  elapsedMs: number
  engineLabel: string
  fromCache?: boolean
  completedAt: number
  /** Name used when the user has not typed one. */
  defaultStem: string
}

export const DEFAULT_IMAGE_SR_SETTINGS: ImageSrSettings = {
  level: 'l2-balanced',
  scale: 3,
  outputMime: 'image/png',
  qualityPercent: 92,
}

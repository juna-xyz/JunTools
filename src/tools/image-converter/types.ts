import type { ImageFormatLabel, UniversalImageMime } from '../../core/file-validator'
import type { OutputImageMime } from '../../workers/image-process.types'

export type ResizeOption = 'original' | '1920' | '1280'

export interface ImageConverterSettings {
  outputMime: OutputImageMime
  /** Integer 50..100 */
  qualityPercent: number
  resize: ResizeOption
}

export interface ConverterItemOutput {
  blob: Blob
  fileName: string
  mime: OutputImageMime
  size: number
  width: number
  height: number
}

export interface ConverterQueueItem {
  id: string
  file: File
  name: string
  size: number
  sourceMime: UniversalImageMime
  formatLabel: ImageFormatLabel
  thumbnailUrl: string
  naturalWidth: number
  naturalHeight: number
  output: ConverterItemOutput | null
  error: string | null
  needsMainThreadFallback?: boolean
}

export interface ConverterRejectedFile {
  id: string
  fileName: string
  size: number
  reason: string
}

export const DEFAULT_CONVERTER_SETTINGS: ImageConverterSettings = {
  outputMime: 'image/jpeg',
  qualityPercent: 85,
  resize: 'original',
}

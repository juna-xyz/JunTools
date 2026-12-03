import type { ImageFormatLabel, UniversalImageMime } from '../../core/file-validator'
import type { OutputImageMime } from '../../workers/image-process.types'

export type CompressorPreset = 'balanced' | 'lms-small' | 'custom'
export type CompressorFormatStrategy = 'auto' | 'image/jpeg' | 'image/webp'

export interface ImageCompressorSettings {
  preset: CompressorPreset
  /** Quality 30..95 (used in custom mode; preset modes define exact defaults). */
  customQuality: number
  /** Max longest side in pixels (`null` = keep original dimensions). */
  customMaxWidth: number | null
  formatStrategy: CompressorFormatStrategy
}

export interface CompressedOutput {
  blob: Blob
  fileName: string
  mime: OutputImageMime
  size: number
  width: number
  height: number
}

export interface CompressorQueueItem {
  id: string
  file: File
  name: string
  size: number
  sourceMime: UniversalImageMime
  formatLabel: ImageFormatLabel
  thumbnailUrl: string
  naturalWidth: number
  naturalHeight: number
  output: CompressedOutput | null
  error: string | null
  needsMainThreadFallback?: boolean
}

export interface CompressorRejectedFile {
  id: string
  fileName: string
  size: number
  reason: string
}

export const DEFAULT_COMPRESSOR_SETTINGS: ImageCompressorSettings = {
  preset: 'balanced',
  customQuality: 78,
  customMaxWidth: 1920,
  formatStrategy: 'auto',
}

export function resolveCompressorParams(settings: ImageCompressorSettings): {
  quality: number
  maxDimension: number | null
} {
  if (settings.preset === 'balanced') {
    return { quality: 0.8, maxDimension: 2000 }
  }
  if (settings.preset === 'lms-small') {
    return { quality: 0.65, maxDimension: 1400 }
  }
  return {
    quality: Math.min(0.95, Math.max(0.3, settings.customQuality / 100)),
    maxDimension: settings.customMaxWidth,
  }
}

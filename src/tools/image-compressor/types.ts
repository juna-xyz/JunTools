import type { ImageFormatLabel, UniversalImageMime } from '../../core/file-validator'
import { kbToBytes } from '../../core/target-size'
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
  /** Hard per-photo size ceiling in bytes (`null` = no limit). */
  targetBytes: number | null
  /** Quality floor for the size search before pixels shrink instead (encoder default 0.45). */
  minQuality?: number
}

export interface CompressedOutput {
  blob: Blob
  fileName: string
  mime: OutputImageMime
  size: number
  width: number
  height: number
  /** Set only when a size limit was requested: false = smallest result is still above it. */
  metTarget?: boolean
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
  targetBytes: null,
}

export type CompressorQuickPresetId = 'wa' | 'hrd' | 'cpns'

/** One-tap presets only fill in the manual controls; `minQuality` is explicit so it always resets. */
export const COMPRESSOR_QUICK_PRESETS: Record<CompressorQuickPresetId, ImageCompressorSettings> = {
  wa: {
    preset: 'custom',
    customQuality: 80,
    customMaxWidth: 1600,
    formatStrategy: 'image/jpeg',
    targetBytes: null,
    minQuality: undefined,
  },
  hrd: {
    preset: 'custom',
    customQuality: 85,
    customMaxWidth: 2000,
    formatStrategy: 'image/jpeg',
    targetBytes: kbToBytes(500),
    minQuality: 0.55,
  },
  cpns: {
    preset: 'custom',
    customQuality: 82,
    customMaxWidth: 2000,
    formatStrategy: 'image/jpeg',
    targetBytes: kbToBytes(300),
    minQuality: 0.45,
  },
}

/** Which quick preset the current manual controls still match (`null` once the user tweaked them). */
export function matchCompressorQuickPreset(
  settings: ImageCompressorSettings,
): CompressorQuickPresetId | null {
  const ids = Object.keys(COMPRESSOR_QUICK_PRESETS) as CompressorQuickPresetId[]
  return (
    ids.find((id) => {
      const p = COMPRESSOR_QUICK_PRESETS[id]
      return (
        settings.preset === p.preset &&
        settings.customQuality === p.customQuality &&
        settings.customMaxWidth === p.customMaxWidth &&
        settings.formatStrategy === p.formatStrategy &&
        settings.targetBytes === p.targetBytes
      )
    }) ?? null
  )
}

export function resolveCompressorParams(settings: ImageCompressorSettings): {
  quality: number
  maxDimension: number | null
  targetBytes: number | null
  minQuality: number | undefined
} {
  const { targetBytes, minQuality } = settings
  if (settings.preset === 'balanced') {
    return { quality: 0.8, maxDimension: 2000, targetBytes, minQuality }
  }
  if (settings.preset === 'lms-small') {
    return { quality: 0.65, maxDimension: 1400, targetBytes, minQuality }
  }
  return {
    quality: Math.min(0.95, Math.max(0.3, settings.customQuality / 100)),
    maxDimension: settings.customMaxWidth,
    targetBytes,
    minQuality,
  }
}

/** `500000` -> `500 KB`, `1000000` -> `1 MB` (decimal units, matching `kbToBytes`). */
export function formatSizeLimit(bytes: number): string {
  return bytes >= 1_000_000 ? `${bytes / 1_000_000} MB` : `${Math.round(bytes / 1000)} KB`
}

import type { ImageFormatLabel, UniversalImageMime } from '../../core/file-validator'
import { kbToBytes } from '../../core/target-size'
import type { OutputImageMime } from '../../workers/image-process.types'

export type ResizeOption = 'original' | '1920' | '1600' | '1280'

export interface ImageConverterSettings {
  outputMime: OutputImageMime
  /** Integer 50..100 */
  qualityPercent: number
  resize: ResizeOption
  /** Hard per-photo size ceiling in bytes (`null` = no limit). */
  targetBytes: number | null
  /** Quality floor for the size search before pixels shrink instead (encoder default 0.45). */
  minQuality?: number
}

export interface ConverterItemOutput {
  blob: Blob
  fileName: string
  mime: OutputImageMime
  size: number
  width: number
  height: number
  /** Set only when a size limit was requested: false = smallest result is still above it. */
  metTarget?: boolean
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
  targetBytes: null,
}

export type ConverterQuickPresetId = 'wa' | 'hrd' | 'cpns'

/** One-tap presets only fill in the manual controls; `minQuality` is explicit so it always resets. */
export const CONVERTER_QUICK_PRESETS: Record<ConverterQuickPresetId, ImageConverterSettings> = {
  wa: {
    outputMime: 'image/jpeg',
    qualityPercent: 80,
    resize: '1600',
    targetBytes: null,
    minQuality: undefined,
  },
  hrd: {
    outputMime: 'image/jpeg',
    qualityPercent: 85,
    resize: '1920',
    targetBytes: kbToBytes(500),
    minQuality: 0.55,
  },
  cpns: {
    outputMime: 'image/jpeg',
    qualityPercent: 82,
    resize: '1920',
    targetBytes: kbToBytes(300),
    minQuality: 0.45,
  },
}

/** Which quick preset the current manual controls still match (`null` once the user tweaked them). */
export function matchConverterQuickPreset(
  settings: ImageConverterSettings,
): ConverterQuickPresetId | null {
  const ids = Object.keys(CONVERTER_QUICK_PRESETS) as ConverterQuickPresetId[]
  return (
    ids.find((id) => {
      const p = CONVERTER_QUICK_PRESETS[id]
      return (
        settings.outputMime === p.outputMime &&
        settings.qualityPercent === p.qualityPercent &&
        settings.resize === p.resize &&
        settings.targetBytes === p.targetBytes
      )
    }) ?? null
  )
}

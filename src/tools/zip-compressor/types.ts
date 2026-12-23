import type { ZipCompressionPreset } from '../../workers/zip-archive.types'

export interface ZipQueueItem {
  id: string
  /** Null stands for an empty folder. */
  file: File | null
  relativePath: string
  /** `relativePath` as it will be named inside the archive. */
  displayPath: string
  size: number
  isSystemJunk: boolean
}

export interface ZipProgressState {
  stage: 'reading' | 'compressing' | 'finalizing'
  current: number
  total: number
  percent: number
  fileName: string
}

export interface ZipArchiveResult {
  blob: Blob
  includedCount: number
  folderCount: number
  originalBytes: number
  zipBytes: number
  skippedFiles: string[]
  completedAt: number
}

export interface ZipPresetOption {
  value: ZipCompressionPreset
  label: string
  labelEn: string
  badge: string
  badgeEn: string
  description: string
  descriptionEn: string
}

export const ZIP_PRESET_OPTIONS: readonly ZipPresetOption[] = [
  {
    value: 'fast',
    label: 'Cepat',
    labelEn: 'Fast',
    badge: 'Level 1',
    badgeEn: 'Level 1',
    description:
      'Paling cepat untuk banyak file: DEFLATE level 1, dan foto/video/arsip disimpan apa adanya.',
    descriptionEn:
      'Fastest for many files: DEFLATE level 1, with photos, videos and archives stored as they are.',
  },
  {
    value: 'smart',
    label: 'Seimbang / Smart',
    labelEn: 'Balanced / Smart',
    badge: 'Rekomendasi',
    badgeEn: 'Recommended',
    description:
      'Foto, video, dan arsip (.jpg, .mp4, .zip) disimpan apa adanya; teks, dokumen, CSV, JSON, dan kode dikompresi DEFLATE level 6.',
    descriptionEn:
      'Photos, videos and archives (.jpg, .mp4, .zip) are stored as they are; text, documents, CSV, JSON and code use DEFLATE level 6.',
  },
  {
    value: 'max',
    label: 'Maksimal',
    labelEn: 'Maximum',
    badge: 'Level 9',
    badgeEn: 'Level 9',
    description: 'Hasil terkecil, tapi paling lambat: semua file dikompresi DEFLATE level 9.',
    descriptionEn: 'Smallest result but slowest: every file is compressed with DEFLATE level 9.',
  },
] as const

/** Soft memory warnings for large client-side ZIP archives (250 MB desktop / 100 MB mobile). */
export const ZIP_SOFT_WARNING_DESKTOP_BYTES = 250 * 1024 * 1024
export const ZIP_SOFT_WARNING_MOBILE_BYTES = 100 * 1024 * 1024

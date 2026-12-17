import type { ZipCompressionPreset, ZipSkippedFileReport } from '../../workers/zip-archive.types'

export interface ZipQueueItem {
  id: string
  file: File
  name: string
  relativePath: string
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
  originalBytes: number
  zipBytes: number
  skippedFiles: ZipSkippedFileReport[]
  entryNames: string[]
  preset: ZipCompressionPreset
  completedAt: number
}

export interface ZipPresetOption {
  value: ZipCompressionPreset
  label: string
  badge: string
  description: string
}

export const ZIP_PRESET_OPTIONS: readonly ZipPresetOption[] = [
  {
    value: 'fast',
    label: 'Cepat',
    badge: 'Level 1',
    description: 'Kompresi ringan & paling cepat untuk bundling banyak file sekaligus.',
  },
  {
    value: 'smart',
    label: 'Seimbang / Smart',
    badge: 'Rekomendasi',
    description:
      'Otomatis mode Store untuk foto/video/arsip (.jpg, .mp4, .zip) dan DEFLATE level 6 untuk teks, dokumen, CSV, JSON, & kode.',
  },
  {
    value: 'max',
    label: 'Maksimal',
    badge: 'Level 9',
    description: 'Rasio pengecilan tertinggi untuk dokumen teks, JSON, CSV, log, dan kode sumber.',
  },
] as const

/** Soft memory warnings for large client-side ZIP archives (250 MB desktop / 100 MB mobile). */
export const ZIP_SOFT_WARNING_DESKTOP_BYTES = 250 * 1024 * 1024
export const ZIP_SOFT_WARNING_MOBILE_BYTES = 100 * 1024 * 1024

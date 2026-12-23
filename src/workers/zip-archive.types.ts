import type { LocaleCode } from '../core/locale'

export type ZipCompressionPreset = 'fast' | 'smart' | 'max'

// Past these limits a ZIP needs the Zip64 extension, which many unzip apps still cannot open, and
// 4 GB is also about as much as a tab can hold (64 MiB of headroom for the headers)
export const ZIP_MAX_TOTAL_BYTES = 4 * 1024 ** 3 - 64 * 1024 ** 2
export const ZIP_MAX_ENTRIES = 65_535

export interface ZipWorkerInputItem {
  /** Null stands for an empty folder. */
  file: File | null
  relativePath: string
  /** Size when the file was added; a different length later means the file changed. */
  size: number
}

export type ZipWorkerRequest =
  | {
      type: 'compress'
      jobId: string
      items: ZipWorkerInputItem[]
      preset: ZipCompressionPreset
      locale?: LocaleCode
    }
  | {
      type: 'cancel'
      jobId: string
    }

export type ZipWorkerResponse =
  | {
      type: 'progress'
      jobId: string
      stage: 'reading' | 'compressing' | 'finalizing'
      current: number
      total: number
      percent: number
      fileName: string
    }
  | {
      type: 'complete'
      jobId: string
      zipBlob: Blob
      includedCount: number
      folderCount: number
      originalBytes: number
      /** Paths of files that could not be read and are missing from the archive. */
      skippedFiles: string[]
    }
  | {
      type: 'cancelled'
      jobId: string
    }
  | {
      type: 'error'
      jobId: string
      message: string
    }

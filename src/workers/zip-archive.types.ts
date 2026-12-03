export type ZipCompressionPreset = 'fast' | 'smart' | 'max'

export interface ZipWorkerInputItem {
  id: string
  file: File
  relativePath: string
}

export type ZipWorkerRequest =
  | {
      type: 'compress'
      jobId: string
      items: ZipWorkerInputItem[]
      preset: ZipCompressionPreset
    }
  | {
      type: 'cancel'
      jobId: string
    }

export interface ZipSkippedFileReport {
  fileName: string
  reason: string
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
      zipBuffer: ArrayBuffer
      includedCount: number
      originalBytes: number
      zipBytes: number
      skippedFiles: ZipSkippedFileReport[]
      entryNames: string[]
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

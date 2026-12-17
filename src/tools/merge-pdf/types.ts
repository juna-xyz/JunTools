export interface MergePdfQueueItem {
  id: string
  file: File
  name: string
  size: number
  pageCount: number
}

export interface MergePdfRejectedFile {
  id: string
  fileName: string
  size: number
  reason: string
}

export interface MergePdfResult {
  blob: Blob
  outputSize: number
  inputSize: number
  pageCount: number
  fileCount: number
  completedAt: number
}

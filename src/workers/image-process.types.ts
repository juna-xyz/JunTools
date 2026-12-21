export type OutputImageMime = 'image/jpeg' | 'image/png' | 'image/webp'

export interface ImageProcessTaskItem {
  id: string
  file: File
  fileName: string
  outputMime: OutputImageMime
}

export interface ImageProcessOptions {
  /** Quality between 0.1 and 1.0 (used for JPEG & WebP; ignored by PNG). */
  quality: number
  /** Optional maximum dimension on the longest edge (never upscales). `null` keeps original size. */
  maxDimension: number | null
  /** Optional hard ceiling in bytes: quality, then pixel size, is lowered until the file fits. */
  targetBytes?: number | null
  /** Quality floor for the `targetBytes` search before pixels shrink instead (default 0.45). */
  minQuality?: number
}

export type ImageProcessWorkerRequest =
  | {
      type: 'process'
      jobId: string
      items: ImageProcessTaskItem[]
      options: ImageProcessOptions
    }
  | {
      type: 'cancel'
      jobId: string
    }

export type ImageProcessWorkerResponse =
  | {
      type: 'progress'
      jobId: string
      current: number
      total: number
      fileName: string
    }
  | {
      type: 'item-complete'
      jobId: string
      id: string
      outputBytes: ArrayBuffer
      outputMime: OutputImageMime
      outputWidth: number
      outputHeight: number
      /** Present only when `targetBytes` was requested: false = smallest result still above target. */
      metTarget?: boolean
    }
  | {
      type: 'item-error'
      jobId: string
      id: string
      fileName: string
      reason: string
    }
  | {
      type: 'complete'
      jobId: string
      processedCount: number
      failedCount: number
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

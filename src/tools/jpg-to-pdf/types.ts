import type { ImageFormatLabel } from '../../core/file-validator'
import type {
  PdfConversionSettings,
  RotationDegrees,
  WorkerPdfImageMime,
  WorkerStage,
} from '../../workers/image-pdf.types'

export interface ImageQueueItem {
  id: string
  file: File
  name: string
  size: number
  mimeType: WorkerPdfImageMime
  formatLabel: ImageFormatLabel
  thumbnailUrl: string
  naturalWidth: number
  naturalHeight: number
  rotation: RotationDegrees
  needsMainThreadFallback?: boolean
}

export interface RejectedFileError {
  id: string
  fileName: string
  size: number
  reason: string
}

export interface ConversionProgress {
  current: number
  total: number
  fileName: string
  stage: WorkerStage
}

export interface PdfOutputResult {
  blob: Blob
  outputSize: number
  inputSize: number
  pageCount: number
  skippedCount: number
  generatedAt: number
}

export const DEFAULT_PDF_SETTINGS: PdfConversionSettings = {
  pageSize: 'a4',
  orientation: 'auto',
  margin: 'thin',
  compression: 'balanced',
}

export const SOFT_WARNING_BYTES_THRESHOLD = 100 * 1024 * 1024 // 100 MB
export const SOFT_WARNING_MOBILE_FILE_COUNT = 50

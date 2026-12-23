import type { LocaleCode } from '../core/locale'

export type WorkerPdfImageMime = 'image/jpeg' | 'image/png' | 'image/webp'

export type PageSizeOption = 'a4' | 'f4' | 'letter' | 'fit'
export type OrientationOption = 'auto' | 'portrait' | 'landscape'
export type MarginOption = 'none' | 'thin' | 'normal'
export type CompressionPreset = 'original' | 'balanced' | 'small'
export type RotationDegrees = 0 | 90 | 180 | 270

export interface PdfConversionSettings {
  pageSize: PageSizeOption
  orientation: OrientationOption
  margin: MarginOption
  compression: CompressionPreset
}

export interface WorkerImageInput {
  id: string
  file: File
  fileName: string
  mimeType: WorkerPdfImageMime
  rotation: RotationDegrees
}

export type WorkerRequest =
  | {
      type: 'convert'
      jobId: string
      locale: LocaleCode
      items: WorkerImageInput[]
      settings: PdfConversionSettings
    }
  | {
      type: 'cancel'
      jobId: string
    }

export type WorkerStage = 'loading-engine' | 'processing-image' | 'saving-pdf'

export type WorkerResponse =
  | {
      type: 'progress'
      jobId: string
      current: number
      total: number
      fileName: string
      stage: WorkerStage
    }
  | {
      type: 'skipped-file'
      jobId: string
      id: string
      fileName: string
      reason: string
    }
  | {
      type: 'complete'
      jobId: string
      pdfBytes: ArrayBuffer
      pageCount: number
      skippedCount: number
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

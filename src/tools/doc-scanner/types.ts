import type {
  DocFilterId,
  DocPaperSizePreset,
  DocQuad,
  StandardPaperSizeId,
} from '../../core/doc-scanner/vision'

export type DocCaptureMode = 'auto' | 'manual'

export type DocExportImageFormat = 'jpg' | 'png' | 'webp'

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable'

export interface ScannedDocPage {
  id: string
  originalBlob: Blob
  renderedBlob: Blob
  previewUrl: string
  quad: DocQuad
  rotation: 0 | 90 | 180 | 270
  filter: DocFilterId
  width: number
  height: number
  sourceLabel: string
  /** Name of the imported photo; missing for a camera shot. */
  sourceFileName?: string
  createdAtMs: number
  perceptualHash: string
  perceptualHashRotated?: string
  paperSize?: DocPaperSizePreset
  detectedPaperSize?: StandardPaperSizeId | null
  fineDeskewAngleDeg?: number
  detectionEngine?: 'ai' | 'cv'
}

export interface DuplicatePageAlert {
  newPageId: string
  occurrenceCount: number
  matchedPageNumbers: number[]
}

export interface PendingCropDraft {
  /** Present when editing an existing deck page; null when capturing/importing a new page. */
  targetPageId: string | null
  sourceBlob: Blob
  previewUrl: string
  sourceWidth: number
  sourceHeight: number
  quad: DocQuad
  rotation: 0 | 90 | 180 | 270
  filter: DocFilterId
  detectedConfidence: number
  sourceLabel: string
  sourceFileName?: string
  paperSize?: DocPaperSizePreset
  detectedPaperSize?: StandardPaperSizeId | null
  detectionEngine?: 'ai' | 'cv'
}

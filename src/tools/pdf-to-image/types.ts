export type PdfImageOutputFormat = 'image/jpeg' | 'image/png'
export type PdfRenderScale = 1 | 2 | 3
export type PdfPageSelectionMode = 'all' | 'range'

export interface PdfToImageSettings {
  selectionMode: PdfPageSelectionMode
  rangeExpression: string
  format: PdfImageOutputFormat
  scale: PdfRenderScale
}

export interface LoadedPdfInfo {
  file: File
  name: string
  size: number
  pageCount: number
}

export interface RenderedPageItem {
  pageNumber: number
  fileName: string
  blob: Blob
  thumbnailUrl: string
  width: number
  height: number
  size: number
  format: PdfImageOutputFormat
}

export const DEFAULT_PDF_TO_IMAGE_SETTINGS: PdfToImageSettings = {
  selectionMode: 'all',
  rangeExpression: '',
  format: 'image/jpeg',
  scale: 2,
}

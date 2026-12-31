import type { LocaleCode } from '../core/locale'

export interface MergePdfInputItem {
  id: string
  file: File
  fileName: string
}

export type PdfToolsWorkerRequest = { locale: LocaleCode } & (
  | {
      type: 'inspect'
      jobId: string
      file: File
    }
  | {
      type: 'merge'
      jobId: string
      items: MergePdfInputItem[]
    }
  | {
      type: 'split-range'
      jobId: string
      file: File
      /** Ordered 1-based page numbers to extract into a single PDF. */
      pages: number[]
      /** Clockwise turn for each of `pages`, on top of the rotation the page already has. */
      turns?: number[]
    }
  | {
      type: 'split-all'
      jobId: string
      file: File
    }
  | {
      type: 'cancel'
      jobId: string
    }
)

export interface SplitPageOutput {
  pageNumber: number
  bytes: ArrayBuffer
}

export type PdfToolsWorkerResponse =
  | {
      type: 'inspect-result'
      jobId: string
      pageCount: number
    }
  | {
      type: 'progress'
      jobId: string
      current: number
      total: number
      label: string
    }
  | {
      type: 'merge-complete'
      jobId: string
      pdfBytes: ArrayBuffer
      pageCount: number
    }
  | {
      type: 'split-range-complete'
      jobId: string
      pdfBytes: ArrayBuffer
      pageCount: number
    }
  | {
      type: 'split-all-complete'
      jobId: string
      pages: SplitPageOutput[]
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

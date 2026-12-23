import type { LocaleCode } from '../core/locale'
import type { ImageSrOutputMime } from '../core/sr/image-sr-types'

export type ImageSrWorkerRequest =
  | {
      type: 'upscale'
      jobId: string
      file: Blob
      locale: LocaleCode
      targetWidth: number
      targetHeight: number
      outputMime: ImageSrOutputMime
      quality: number
      formatLabel?: string
    }
  | {
      type: 'cancel'
      jobId: string
    }

export type ImageSrWorkerResponse =
  | {
      type: 'progress'
      jobId: string
      percent: number
      stageLabel: string
    }
  | {
      type: 'complete'
      jobId: string
      outputBytes: ArrayBuffer
      outputMime: ImageSrOutputMime
      outputWidth: number
      outputHeight: number
      elapsedMs: number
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

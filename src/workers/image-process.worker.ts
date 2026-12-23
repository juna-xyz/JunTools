import {
  classifyImageDecodeError,
  createEncodeError,
  fitOutputSize,
  safeCreateImageBitmap,
} from '../core/bitmap-utils'
import { setWorkerLocale, tr } from '../core/locale'
import { encodeWithinLimits } from '../core/target-size'
import type {
  ImageProcessOptions,
  ImageProcessPageContext,
  ImageProcessTaskItem,
  ImageProcessWorkerRequest,
  ImageProcessWorkerResponse,
  OutputImageMime,
} from './image-process.types'

interface WorkerGlobal {
  postMessage(message: ImageProcessWorkerResponse, transfer?: Transferable[]): void
  onmessage: ((event: MessageEvent<ImageProcessWorkerRequest>) => void) | null
}

const workerScope = self as unknown as WorkerGlobal

const cancelledJobIds = new Set<string>()
let activeJobId: string | null = null

async function encodeSingleImage(
  item: ImageProcessTaskItem,
  options: ImageProcessOptions,
  page: ImageProcessPageContext,
  isCancelled: () => boolean,
): Promise<{
  bytes: ArrayBuffer
  mime: OutputImageMime
  width: number
  height: number
  metTarget?: boolean
  loweredQuality?: number
}> {
  const bitmap = await safeCreateImageBitmap(item.file)

  try {
    const base = fitOutputSize(bitmap.width, bitmap.height, {
      maxDimension: options.maxDimension,
      outputMime: item.outputMime,
      iosCanvas: page.iosCanvas,
    })
    let finalMime: OutputImageMime = item.outputMime

    // Renders the decoded bitmap at `pixelScale` of the base size and encodes at `quality`
    const encodeAt = async (pixelScale: number, quality: number) => {
      const targetW = Math.max(1, Math.round(base.width * pixelScale))
      const targetH = Math.max(1, Math.round(base.height * pixelScale))
      const canvas = new OffscreenCanvas(targetW, targetH)
      try {
        const ctx = canvas.getContext('2d')
        if (!ctx) throw createEncodeError()

        const draw = (fillWhite: boolean) => {
          ctx.clearRect(0, 0, targetW, targetH)
          // Always fill solid white behind transparent images when converting to JPEG
          if (fillWhite) {
            ctx.fillStyle = '#FFFFFF'
            ctx.fillRect(0, 0, targetW, targetH)
          }
          ctx.imageSmoothingEnabled = true
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(bitmap, 0, 0, targetW, targetH)
        }
        draw(finalMime === 'image/jpeg')

        try {
          let blob = await canvas.convertToBlob({ type: finalMime, quality })
          // Fallback if browser doesn't support WebP encoding in OffscreenCanvas
          if (finalMime === 'image/webp' && blob.type !== 'image/webp') {
            finalMime = 'image/jpeg'
            draw(true)
            blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
          }
          return { blob, width: targetW, height: targetH }
        } catch (err) {
          throw createEncodeError(err)
        }
      } finally {
        canvas.width = 0
        canvas.height = 0
      }
    }

    const result = await encodeWithinLimits(encodeAt, {
      quality: options.quality,
      targetBytes: options.targetBytes,
      minQuality: options.minQuality,
      belowBytes: item.belowBytes,
      lossless: finalMime === 'image/png',
      isCancelled,
    })
    return {
      bytes: await result.blob.arrayBuffer(),
      mime: finalMime,
      width: result.width,
      height: result.height,
      metTarget: result.metTarget,
      loweredQuality: result.loweredQuality,
    }
  } finally {
    bitmap.close()
  }
}

async function handleProcess(
  jobId: string,
  items: ImageProcessTaskItem[],
  options: ImageProcessOptions,
  page: ImageProcessPageContext,
): Promise<void> {
  const isCancelled = () => cancelledJobIds.has(jobId) || activeJobId !== jobId

  const total = items.length
  if (total === 0) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: tr('Tidak ada gambar yang diproses.', 'There are no images to process.'),
    })
    return
  }

  let processedCount = 0
  let failedCount = 0

  for (let i = 0; i < total; i += 1) {
    if (isCancelled()) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    const item = items[i]
    workerScope.postMessage({
      type: 'progress',
      jobId,
      current: i + 1,
      total,
      fileName: item.fileName,
    })

    try {
      const encoded = await encodeSingleImage(item, options, page, isCancelled)
      if (isCancelled()) {
        workerScope.postMessage({ type: 'cancelled', jobId })
        return
      }
      processedCount += 1
      workerScope.postMessage(
        {
          type: 'item-complete',
          jobId,
          id: item.id,
          outputBytes: encoded.bytes,
          outputMime: encoded.mime,
          outputWidth: encoded.width,
          outputHeight: encoded.height,
          metTarget: encoded.metTarget,
          loweredQuality: encoded.loweredQuality,
        },
        [encoded.bytes],
      )
    } catch (err) {
      if (isCancelled()) {
        workerScope.postMessage({ type: 'cancelled', jobId })
        return
      }
      failedCount += 1
      const classified = classifyImageDecodeError(err)
      workerScope.postMessage({
        type: 'item-error',
        jobId,
        id: item.id,
        fileName: item.fileName,
        reason: classified.message,
      })
    }
  }

  if (isCancelled()) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  workerScope.postMessage({
    type: 'complete',
    jobId,
    processedCount,
    failedCount,
  })
}

workerScope.onmessage = (event: MessageEvent<ImageProcessWorkerRequest>) => {
  const msg = event.data

  if (msg.type === 'cancel') {
    cancelledJobIds.add(msg.jobId)
    if (activeJobId === msg.jobId) {
      activeJobId = null
    }
    return
  }

  if (msg.type === 'process') {
    activeJobId = msg.jobId
    cancelledJobIds.delete(msg.jobId)
    setWorkerLocale(msg.page?.locale)
    handleProcess(msg.jobId, msg.items, msg.options, msg.page ?? {})
      .catch((err: unknown) => {
        if (cancelledJobIds.has(msg.jobId)) {
          workerScope.postMessage({ type: 'cancelled', jobId: msg.jobId })
          return
        }
        workerScope.postMessage({
          type: 'error',
          jobId: msg.jobId,
          message:
            err instanceof Error && err.message
              ? err.message
              : tr('Terjadi kesalahan saat memproses gambar.', 'Something went wrong while processing the images.'),
        })
      })
      .finally(() => {
        cancelledJobIds.delete(msg.jobId)
      })
  }
}

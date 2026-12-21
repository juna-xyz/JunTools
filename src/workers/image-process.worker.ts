import { classifyImageDecodeError, safeCreateImageBitmap } from '../core/bitmap-utils'
import { assertSafeImageDimensions, clampCanvasDimensions } from '../core/limits'
import { encodeToFitBytes } from '../core/target-size'
import type {
  ImageProcessOptions,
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
  isCancelled: () => boolean,
): Promise<{
  bytes: ArrayBuffer
  mime: OutputImageMime
  width: number
  height: number
  metTarget?: boolean
}> {
  const bitmap = await safeCreateImageBitmap(item.file)

  try {
    const srcW = bitmap.width
    const srcH = bitmap.height
    assertSafeImageDimensions(srcW, srcH)

    const longest = Math.max(srcW, srcH)
    const maxDim =
      options.maxDimension !== null &&
      Number.isFinite(options.maxDimension) &&
      options.maxDimension > 0
        ? options.maxDimension
        : null
    const scale = maxDim !== null && longest > maxDim ? maxDim / longest : 1

    const rawTargetW = Math.max(1, Math.round(srcW * scale))
    const rawTargetH = Math.max(1, Math.round(srcH * scale))
    const { width: baseW, height: baseH } = clampCanvasDimensions(rawTargetW, rawTargetH)

    const clampedQuality = Number.isFinite(options.quality)
      ? Math.min(1, Math.max(0.1, options.quality))
      : 0.85
    let finalMime: OutputImageMime = item.outputMime

    // Renders the decoded bitmap at `pixelScale` of the base size and encodes at `quality`
    const encodeAt = async (pixelScale: number, quality: number) => {
      const targetW = Math.max(1, Math.round(baseW * pixelScale))
      const targetH = Math.max(1, Math.round(baseH * pixelScale))
      const canvas = new OffscreenCanvas(targetW, targetH)
      try {
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          throw new Error('Context 2D OffscreenCanvas tidak tersedia.')
        }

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

        let blob: Blob
        if (finalMime === 'image/png') {
          blob = await canvas.convertToBlob({ type: 'image/png' })
        } else {
          blob = await canvas.convertToBlob({ type: finalMime, quality })
          // Fallback if browser doesn't support WebP encoding in OffscreenCanvas
          if (finalMime === 'image/webp' && blob.type !== 'image/webp') {
            finalMime = 'image/jpeg'
            draw(true)
            blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
          }
        }
        return { blob, width: targetW, height: targetH }
      } finally {
        canvas.width = 0
        canvas.height = 0
      }
    }

    const targetBytes =
      typeof options.targetBytes === 'number' && options.targetBytes > 0 ? options.targetBytes : null

    if (targetBytes === null) {
      const single = await encodeAt(1, clampedQuality)
      const bytes = await single.blob.arrayBuffer()
      return { bytes, mime: finalMime, width: single.width, height: single.height }
    }

    const fitted = await encodeToFitBytes(encodeAt, {
      targetBytes,
      startQuality: clampedQuality,
      minQuality: options.minQuality,
      lossless: finalMime === 'image/png',
      isCancelled,
    })
    const bytes = await fitted.blob.arrayBuffer()
    return {
      bytes,
      mime: finalMime,
      width: fitted.width,
      height: fitted.height,
      metTarget: fitted.metTarget,
    }
  } finally {
    bitmap.close()
  }
}

async function handleProcess(
  jobId: string,
  items: ImageProcessTaskItem[],
  options: ImageProcessOptions,
): Promise<void> {
  const isCancelled = () => cancelledJobIds.has(jobId) || activeJobId !== jobId

  const total = items.length
  if (total === 0) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: 'Tidak ada gambar yang diproses.',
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
      const encoded = await encodeSingleImage(item, options, isCancelled)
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
    handleProcess(msg.jobId, msg.items, msg.options)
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
              : 'Terjadi kesalahan saat memproses gambar.',
        })
      })
      .finally(() => {
        cancelledJobIds.delete(msg.jobId)
      })
  }
}

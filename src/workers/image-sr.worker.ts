import { classifyImageDecodeError, safeCreateImageBitmap } from '../core/bitmap-utils'
import { assertSafeImageDimensions, clampCanvasDimensions } from '../core/limits'
import { upscaleImagePixels } from '../core/sr/image-sr-dsp'
import type { ImageSrOutputMime } from '../core/sr/image-sr-types'
import type { ImageSrWorkerRequest, ImageSrWorkerResponse } from './image-sr.types'

interface WorkerGlobal {
  postMessage(message: ImageSrWorkerResponse, transfer?: Transferable[]): void
  onmessage: ((event: MessageEvent<ImageSrWorkerRequest>) => void) | null
}

const workerScope = self as unknown as WorkerGlobal

let cancelledJobId: string | null = null

function compositeWhiteBackgroundInPlace(rgba: Uint8ClampedArray): void {
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3]
    if (a < 255) {
      const alpha = a / 255
      const inv = 1 - alpha
      rgba[i] = Math.round(rgba[i] * alpha + 255 * inv)
      rgba[i + 1] = Math.round(rgba[i + 1] * alpha + 255 * inv)
      rgba[i + 2] = Math.round(rgba[i + 2] * alpha + 255 * inv)
      rgba[i + 3] = 255
    }
  }
}

async function handleUpscale(
  req: Extract<ImageSrWorkerRequest, { type: 'upscale' }>,
): Promise<void> {
  const { jobId, file, level, targetWidth, targetHeight, outputMime, quality, formatLabel } = req
  const startMs = performance.now()

  let bitmap: ImageBitmap
  try {
    bitmap = await safeCreateImageBitmap(file)
  } catch (err) {
    const classified = classifyImageDecodeError(err, { formatLabel })
    workerScope.postMessage({ type: 'error', jobId, message: classified.message })
    return
  }

  try {
    const srcW = bitmap.width
    const srcH = bitmap.height
    assertSafeImageDimensions(srcW, srcH)

    const safeTarget = clampCanvasDimensions(targetWidth, targetHeight)
    const dstW = safeTarget.width
    const dstH = safeTarget.height

    const srcCanvas = new OffscreenCanvas(srcW, srcH)
    let srcPixels: Uint8ClampedArray
    try {
      const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })
      if (!srcCtx) {
        throw new Error('Context 2D OffscreenCanvas sumber tidak tersedia.')
      }
      srcCtx.drawImage(bitmap, 0, 0, srcW, srcH)
      srcPixels = srcCtx.getImageData(0, 0, srcW, srcH).data
    } finally {
      srcCanvas.width = 0
      srcCanvas.height = 0
      bitmap.close()
    }

    if (cancelledJobId === jobId) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    let lastReportedPct = -1
    const outputPixels = upscaleImagePixels(
      srcPixels,
      srcW,
      srcH,
      { level, targetWidth: dstW, targetHeight: dstH },
      {
        isCancelled: () => cancelledJobId === jobId,
        onProgress: (percent, stageLabel) => {
          if (percent !== lastReportedPct) {
            lastReportedPct = percent
            workerScope.postMessage({ type: 'progress', jobId, percent, stageLabel })
          }
        },
      },
    )

    if (!outputPixels || cancelledJobId === jobId) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    if (outputMime === 'image/jpeg') {
      compositeWhiteBackgroundInPlace(outputPixels)
    }

    workerScope.postMessage({
      type: 'progress',
      jobId,
      percent: 99,
      stageLabel: 'Mengkodekan file hasil…',
    })

    const dstCanvas = new OffscreenCanvas(dstW, dstH)
    try {
      const dstCtx = dstCanvas.getContext('2d')
      if (!dstCtx) {
        throw new Error('Context 2D OffscreenCanvas target tidak tersedia.')
      }
      const imageData = new ImageData(new Uint8ClampedArray(outputPixels), dstW, dstH)
      dstCtx.putImageData(imageData, 0, 0)

      const clampedQuality = Math.min(1, Math.max(0.1, quality))
      let finalMime: ImageSrOutputMime = outputMime
      let outBlob: Blob

      if (finalMime === 'image/png') {
        outBlob = await dstCanvas.convertToBlob({ type: 'image/png' })
      } else {
        outBlob = await dstCanvas.convertToBlob({ type: finalMime, quality: clampedQuality })
        if (finalMime === 'image/webp' && outBlob.type !== 'image/webp') {
          finalMime = 'image/jpeg'
          compositeWhiteBackgroundInPlace(outputPixels)
          dstCtx.putImageData(new ImageData(new Uint8ClampedArray(outputPixels), dstW, dstH), 0, 0)
          outBlob = await dstCanvas.convertToBlob({ type: 'image/jpeg', quality: clampedQuality })
        }
      }

      const outputBytes = await outBlob.arrayBuffer()
      if (cancelledJobId === jobId) {
        workerScope.postMessage({ type: 'cancelled', jobId })
        return
      }

      workerScope.postMessage(
        {
          type: 'complete',
          jobId,
          outputBytes,
          outputMime: finalMime,
          outputWidth: dstW,
          outputHeight: dstH,
          elapsedMs: Math.round(performance.now() - startMs),
        },
        [outputBytes],
      )
    } finally {
      dstCanvas.width = 0
      dstCanvas.height = 0
    }
  } catch (err) {
    const classified = classifyImageDecodeError(err, { formatLabel })
    workerScope.postMessage({ type: 'error', jobId, message: classified.message })
  }
}

workerScope.onmessage = (event: MessageEvent<ImageSrWorkerRequest>) => {
  const data = event.data
  if (data.type === 'cancel') {
    cancelledJobId = data.jobId
    return
  }

  if (data.type === 'upscale') {
    if (cancelledJobId === data.jobId) {
      cancelledJobId = null
    }
    void handleUpscale(data)
  }
}

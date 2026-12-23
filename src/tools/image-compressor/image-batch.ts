import {
  assertDecodableImageHeader,
  classifyImageDecodeError,
  ImageDecodeError,
  isImageCutOff,
} from '../../core/bitmap-utils'
import {
  validateUniversalImageFile,
  type ImageFormatLabel,
  type UniversalImageMime,
} from '../../core/file-validator'
import {
  canUseImageWorker,
  createSafariSafeThumbnail,
  decodeHeic,
  encodeImageOnMainThread,
} from '../../core/image-decoder'
import { isIosOrWebKitMobile } from '../../core/limits'
import { getActiveLocale, tr } from '../../core/locale'
import type { ObjectUrlRegistry } from '../../core/memory'
import { canEncodeWebp } from '../../core/webp-support'
import type {
  ImageProcessOptions,
  ImageProcessTaskItem,
  ImageProcessWorkerRequest,
  ImageProcessWorkerResponse,
  OutputImageMime,
} from '../../workers/image-process.types'

export interface ImportedImage {
  /** What gets decoded: the original, or a JPG/PNG made from a HEIC. */
  file: File
  /** The user's own file, byte for byte. */
  original: File
  name: string
  size: number
  sourceMime: UniversalImageMime
  formatLabel: ImageFormatLabel
  thumbnailUrl: string
  /** Size of the photo itself, even when `file` had to be smaller. */
  naturalWidth: number
  naturalHeight: number
  hasTransparency: boolean
  /** Holds several frames, of which only one still survives a canvas export. */
  animated: boolean
  /** The file ends before its picture does. */
  cutOff: boolean
  /** Only the page, not a worker, managed to decode this file. */
  needsMainThread: boolean
}

/** Validates and decodes one file for the queue; rejects with a message meant for the user. */
export async function importImage(
  file: File,
  registry: ObjectUrlRegistry,
  heicMime: 'image/jpeg' | 'image/png',
): Promise<ImportedImage> {
  const validation = await validateUniversalImageFile(file)
  if (!validation.valid) throw new ImageDecodeError('UNSUPPORTED_FORMAT', validation.reason)
  const { mimeType: sourceMime, formatLabel } = validation
  const isHeic = sourceMime === 'image/heic'

  try {
    const header = await assertDecodableImageHeader(file)
    const cutOff = await isImageCutOff(file)
    const heic = isHeic ? await decodeHeic(file, heicMime, 0.94) : null
    const decodable = heic?.file ?? file
    const thumb = await createSafariSafeThumbnail(
      decodable,
      heic ? decodable.type : sourceMime,
      registry,
      320,
      formatLabel,
      true,
    )
    if (cutOff && thumb.isEmpty) {
      registry.revoke(thumb.thumbnailUrl)
      throw new Error('Nothing of the cut-off picture could be drawn')
    }
    return {
      file: decodable,
      original: file,
      name: file.name || `${tr('gambar', 'image')}.${formatLabel.toLowerCase()}`,
      size: file.size,
      sourceMime,
      formatLabel,
      thumbnailUrl: thumb.thumbnailUrl,
      naturalWidth: heic?.originalWidth ?? thumb.naturalWidth,
      naturalHeight: heic?.originalHeight ?? thumb.naturalHeight,
      hasTransparency: thumb.hasTransparency,
      animated: header?.animated ?? false,
      cutOff,
      needsMainThread: thumb.usedMainThreadFallback,
    }
  } catch (err) {
    throw classifyImageDecodeError(err, { isHeic, formatLabel })
  }
}

/** Safari cannot write WebP: there, pictures with transparency become PNG and all others JPG. */
export function encodableMime(mime: OutputImageMime, item: ImportedImage): OutputImageMime {
  if (mime !== 'image/webp' || canEncodeWebp()) return mime
  return item.hasTransparency ? 'image/png' : 'image/jpeg'
}

export interface BatchTask extends ImageProcessTaskItem {
  needsMainThread: boolean
}

export interface EncodedImage {
  blob: Blob
  mime: OutputImageMime
  width: number
  height: number
  metTarget?: boolean
  loweredQuality?: number
}

export interface BatchHandlers {
  onProgress: (current: number, total: number, fileName: string) => void
  onEncoded: (id: string, image: EncodedImage) => void
  onFailed: (id: string, reason: string) => void
}

type RelayHandlers = Omit<BatchHandlers, 'onProgress'> & { onStart: (fileName: string) => void }

/** Resolves when the worker is done, was aborted, or died; whatever it did not report is left over. */
function runInWorker(
  tasks: readonly BatchTask[],
  options: ImageProcessOptions,
  relay: RelayHandlers,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('../../workers/image-process.worker.ts', import.meta.url), {
        type: 'module',
      })
    } catch {
      resolve()
      return
    }
    const finish = () => {
      worker.terminate()
      signal.removeEventListener('abort', finish)
      resolve()
    }
    signal.addEventListener('abort', finish)
    worker.onerror = finish
    worker.onmessage = (event: MessageEvent<ImageProcessWorkerResponse>) => {
      const msg = event.data
      if (msg.type === 'progress') {
        relay.onStart(msg.fileName)
      } else if (msg.type === 'item-complete') {
        relay.onEncoded(msg.id, {
          blob: new Blob([msg.outputBytes], { type: msg.outputMime }),
          mime: msg.outputMime,
          width: msg.outputWidth,
          height: msg.outputHeight,
          metTarget: msg.metTarget,
          loweredQuality: msg.loweredQuality,
        })
      } else if (msg.type === 'item-error') {
        relay.onFailed(msg.id, msg.reason)
      } else {
        finish()
      }
    }
    const request: ImageProcessWorkerRequest = {
      type: 'process',
      jobId: 'batch',
      items: [...tasks],
      options,
      page: { locale: getActiveLocale(), iosCanvas: isIosOrWebKitMobile() },
    }
    worker.postMessage(request)
  })
}

/**
 * Encodes a batch in a worker, and on the page only the photos a worker cannot decode, so one odd
 * file never changes how the others are treated. No handler runs after `signal` is aborted.
 */
export async function runImageBatch(
  tasks: readonly BatchTask[],
  options: ImageProcessOptions,
  handlers: BatchHandlers,
  signal: AbortSignal,
): Promise<void> {
  const settled = new Set<string>()
  const relay: RelayHandlers = {
    onStart: (fileName) => handlers.onProgress(settled.size + 1, tasks.length, fileName),
    onEncoded: (id, image) => {
      settled.add(id)
      handlers.onEncoded(id, image)
    },
    onFailed: (id, reason) => {
      settled.add(id)
      handlers.onFailed(id, reason)
    },
  }

  const forWorker = canUseImageWorker() ? tasks.filter((task) => !task.needsMainThread) : []
  if (forWorker.length > 0) await runInWorker(forWorker, options, relay, signal)

  for (const task of tasks) {
    if (signal.aborted) return
    if (settled.has(task.id)) continue
    relay.onStart(task.fileName)
    // Yield one macrotask so the page stays responsive between photos
    await new Promise((resolve) => window.setTimeout(resolve, 0))
    if (signal.aborted) return
    try {
      const image = await encodeImageOnMainThread(task.file, {
        ...options,
        outputMime: task.outputMime,
        belowBytes: task.belowBytes,
        isCancelled: () => signal.aborted,
      })
      if (signal.aborted) return
      relay.onEncoded(task.id, image)
    } catch (err) {
      if (signal.aborted) return
      relay.onFailed(task.id, classifyImageDecodeError(err).message)
    }
  }
}

function formatName(mime: UniversalImageMime): string {
  if (mime === 'image/jpeg') return 'JPG'
  if (mime === 'image/webp') return 'WebP'
  return mime.slice('image/'.length).toUpperCase()
}

/** Distinct formats of a batch for buttons and summaries: "JPG", or "JPG, PNG" when mixed. */
export function formatNames(mimes: readonly UniversalImageMime[]): string {
  return [...new Set(mimes.map(formatName))].join(', ')
}

/** "-42%", "0%" or "+8%"; never "-100%", because no file shrinks to nothing. */
export function formatSizeDelta(inputBytes: number, outputBytes: number): string {
  const pct = inputBytes > 0 ? Math.round(((outputBytes - inputBytes) / inputBytes) * 100) : 0
  return pct > 0 ? `+${pct}%` : `${Math.max(-99, pct)}%`
}

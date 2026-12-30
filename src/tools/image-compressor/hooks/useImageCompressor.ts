import type { OutputImageMime } from '../../../workers/image-process.types'
import { encodableMime } from '../image-batch'
import {
  DEFAULT_COMPRESSOR_SETTINGS,
  resolveCompressorParams,
  type ImageCompressorSettings,
} from '../types'
import { useImageBatch, type BatchItem, type ImageBatchConfig } from './useImageBatch'

function chooseOutputMime(
  item: BatchItem,
  { formatStrategy, targetBytes }: ImageCompressorSettings,
): OutputImageMime {
  if (formatStrategy !== 'auto') return encodableMime(formatStrategy, item)
  // Size limits come from upload forms, which almost always want a plain JPG
  if (targetBytes !== null) return 'image/jpeg'
  // Formats that may hold transparency
  if (['image/png', 'image/webp', 'image/avif', 'image/gif'].includes(item.sourceMime)) {
    return encodableMime('image/webp', item)
  }
  return 'image/jpeg'
}

/** Whether the user's own file already is everything the settings ask for. */
function canKeepOriginal(item: BatchItem, settings: ImageCompressorSettings): boolean {
  const { maxDimension, targetBytes } = resolveCompressorParams(settings)
  if (item.cutOff) return false
  if (maxDimension !== null && Math.max(item.naturalWidth, item.naturalHeight) > maxDimension) return false
  if (targetBytes !== null && item.size > targetBytes) return false
  if (settings.formatStrategy === 'auto' && targetBytes === null) {
    // Not every program and upload form opens these two, so they are always converted
    return item.sourceMime !== 'image/heic' && item.sourceMime !== 'image/bmp'
  }
  return item.sourceMime === (settings.formatStrategy === 'auto' ? 'image/jpeg' : settings.formatStrategy)
}

const COMPRESSOR_CONFIG: ImageBatchConfig<ImageCompressorSettings> = {
  zipName: ['foto-kompres', 'compressed-photos'],
  nameSuffix: ['kompres', 'compressed'],
  heicMime: 'image/jpeg',
  defaultSettings: DEFAULT_COMPRESSOR_SETTINGS,
  resolveOptions: resolveCompressorParams,
  planItem: (item, settings) => ({
    outputMime: chooseOutputMime(item, settings),
    belowBytes: canKeepOriginal(item, settings) ? undefined : item.size,
  }),
  finishItem: async (item, image, settings) => {
    if (image.blob.size < item.size || !canKeepOriginal(item, settings)) return image
    // Copied, so the result survives the source being moved or overwritten before the download
    const bytes = await item.original.arrayBuffer()
    return {
      blob: new Blob([bytes], { type: item.sourceMime }),
      mime: item.sourceMime,
      width: item.naturalWidth,
      height: item.naturalHeight,
      metTarget: settings.targetBytes === null ? undefined : true,
      keptOriginal: true,
    }
  },
}

export function useImageCompressor() {
  return useImageBatch(COMPRESSOR_CONFIG)
}

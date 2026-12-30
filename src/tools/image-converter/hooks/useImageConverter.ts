import {
  useImageBatch,
  type ImageBatchConfig,
} from '../../image-compressor/hooks/useImageBatch'
import { encodableMime } from '../../image-compressor/image-batch'
import { DEFAULT_CONVERTER_SETTINGS, type ImageConverterSettings } from '../types'

const CONVERTER_CONFIG: ImageBatchConfig<ImageConverterSettings> = {
  zipName: ['foto-konversi', 'converted-photos'],
  // Lossless, so the chosen quality is the only loss
  heicMime: 'image/png',
  defaultSettings: DEFAULT_CONVERTER_SETTINGS,
  resolveOptions: (settings) => ({
    quality: settings.qualityPercent / 100,
    maxDimension: settings.resize === 'original' ? null : Number(settings.resize),
    targetBytes: settings.targetBytes,
    minQuality: settings.minQuality,
  }),
  planItem: (item, settings) => ({ outputMime: encodableMime(settings.outputMime, item) }),
}

export function useImageConverter() {
  return useImageBatch(CONVERTER_CONFIG)
}

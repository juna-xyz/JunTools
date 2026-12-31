import { STRIP_METADATA_ARGS } from '../../core/ffmpeg-engine'

/** `copy` keeps the original track without converting it again. */
export type AudioFormat = 'mp3' | 'm4a' | 'wav' | 'copy'
export type AudioBitrate = 128 | 192 | 320
export type AudioExtension = 'mp3' | 'm4a' | 'wav' | 'ogg'

export const AUDIO_MIME: Record<AudioExtension, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
}

/** Codecs that fit into a common audio file as they are; any other track has to be converted. */
const COPY_EXTENSIONS = new Map<string, AudioExtension>([
  ['aac', 'm4a'],
  ['alac', 'm4a'],
  ['mp3', 'mp3'],
  ['opus', 'ogg'],
  ['vorbis', 'ogg'],
  ['pcm_s16le', 'wav'],
  ['pcm_s24le', 'wav'],
])

export function getCopyExtension(codec: string | null | undefined): AudioExtension | null {
  return (codec && COPY_EXTENSIONS.get(codec)) || null
}

export interface AudioJob {
  format: AudioFormat
  bitrate: AudioBitrate
  /** Seconds to skip at the beginning. */
  start: number
  /** Seconds to keep, or null for everything after `start`. */
  length: number | null
}

export function buildAudioArgs(inputPath: string, outputPath: string, { format, bitrate, start, length }: AudioJob): string[] {
  const codec = {
    mp3: ['-c:a', 'libmp3lame', '-b:a', `${bitrate}k`],
    m4a: ['-c:a', 'aac', '-b:a', `${bitrate}k`],
    wav: ['-c:a', 'pcm_s16le'],
    copy: ['-c:a', 'copy'],
  }[format]
  return [
    // Before -i, so FFmpeg jumps to the part instead of decoding everything in front of it
    ...(start > 0 ? ['-ss', String(start)] : []),
    ...(length !== null ? ['-t', String(length)] : []),
    '-i',
    inputPath,
    '-map',
    '0:a:0',
    ...STRIP_METADATA_ARGS,
    ...codec,
    outputPath,
  ]
}

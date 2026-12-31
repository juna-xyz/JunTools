import type { FFmpeg } from '@ffmpeg/ffmpeg'
import { useCallback, useEffect, useRef, useState } from 'react'
import { parseClockRange } from '../../../core/clock'
import { downloadGenericBlob } from '../../../core/download'
import {
  describeFfmpegLoadError,
  getFfmpegInstance,
  mountInputFile,
  probeAudio,
  terminateFfmpegInstance,
  unmountInputFile,
  type AudioProbe,
} from '../../../core/ffmpeg-engine'
import { validateMediaFile } from '../../../core/file-validator'
import { extractBaseName, sanitizeFilename, withNameSuffix } from '../../../core/filename'
import { formatBytes } from '../../../core/format'
import { isPhoneScreen } from '../../../core/limits'
import { tr } from '../../../core/locale'
import { ObjectUrlRegistry } from '../../../core/memory'
import { useAutoTimestamp, useT } from '../../../core/preferences'
import { useSuggestedName } from '../../../core/useSuggestedName'
import { VIDEO_HARD_MAX_DESKTOP_BYTES, VIDEO_HARD_MAX_MOBILE_BYTES } from '../../video-compressor/types'
import {
  AUDIO_MIME,
  buildAudioArgs,
  getCopyExtension,
  type AudioBitrate,
  type AudioExtension,
  type AudioFormat,
} from '../audio-output'

export interface AudioSource {
  file: File
  kind: 'video' | 'audio'
  formatLabel: string
  extension: string
  previewUrl: string
}

export interface AudioSettings {
  format: AudioFormat
  bitrate: AudioBitrate
  /** As typed: `MM:SS`, `HH:MM:SS` or empty. */
  start: string
  end: string
}

export interface AudioResult {
  blob: Blob
  previewUrl: string
  extension: AudioExtension
  elapsedMs: number
  completedAt: number
  /** The settings this file was made with. */
  settingsKey: string
}

export function useAudioExtractor() {
  const { pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const [source, setSource] = useState<AudioSource | null>(null)
  const [probe, setProbe] = useState<AudioProbe | null>(null)
  const [settings, setSettings] = useState<AudioSettings>({ format: 'mp3', bitrate: 192, start: '', end: '' })
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'converting'>('idle')
  const [progressPercent, setProgressPercent] = useState(0)
  const [result, setResult] = useState<AudioResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [maxInputBytes] = useState(() => (isPhoneScreen() ? VIDEO_HARD_MAX_MOBILE_BYTES : VIDEO_HARD_MAX_DESKTOP_BYTES))

  const urlsRef = useRef(new ObjectUrlRegistry())
  /** Counts jobs: a job whose number is no longer current was cancelled and must not report anything. */
  const jobRef = useRef(0)
  const busyRef = useRef(false)

  const copyExtension = getCopyExtension(probe?.codec)
  const format = settings.format === 'copy' && !copyExtension ? 'mp3' : settings.format
  const extension: AudioExtension = format === 'copy' && copyExtension ? copyExtension : (format as AudioExtension)

  const duration = probe?.duration ?? null
  const range = parseClockRange(settings.start, settings.end)
  const start = range.ok ? range.start : 0
  const end = range.ok && range.end !== null && (duration === null || range.end < duration) ? range.end : null
  const isTrimmed = start > 0 || end !== null
  const rangeError = !range.ok
    ? range.error
    : duration !== null && start >= duration
      ? tr('Waktu awal melewati akhir file.', 'The start is after the end of the file.')
      : null
  const outputSeconds = end !== null ? end - start : duration !== null ? duration - start : null

  // The result and its copy have to fit into memory next to the engine, and WAV is about 10 MB a minute
  const wavBytes = format === 'wav' && probe ? (outputSeconds ?? 0) * probe.sampleRate * probe.channels * 2 : 0
  const isTooLarge = wavBytes > maxInputBytes / 2

  const settingsKey = [format, format === 'mp3' || format === 'm4a' ? settings.bitrate : '', start, end].join('|')
  const isResultCurrent = result?.settingsKey === settingsKey

  const inputName = extractBaseName(source?.file.name ?? '') || 'audio'
  const fallbackBase = isTrimmed ? withNameSuffix(inputName, pick('potong', 'trimmed')) : inputName
  const { name: outputFileName, setName: setOutputFileName, resetName } = useSuggestedName(fallbackBase)

  const stopWork = useCallback(() => {
    jobRef.current += 1
    if (busyRef.current) terminateFfmpegInstance()
    busyRef.current = false
    setPhase('idle')
  }, [])

  useEffect(() => {
    const urls = urlsRef.current
    return () => {
      jobRef.current += 1
      busyRef.current = false
      // Frees the engine's memory (1 GB and its threads) for the next page
      terminateFfmpegInstance()
      urls.revokeAll()
    }
  }, [])

  const clearResult = useCallback((previous: AudioResult | null) => {
    urlsRef.current.revoke(previous?.previewUrl)
    setResult(null)
  }, [])

  /** Loads the engine, hands it the file and cleans up afterwards. `failure` is shown when `work` itself fails. */
  const runJob = useCallback(
    async (
      target: AudioSource,
      nextPhase: 'preparing' | 'converting',
      failure: string,
      work: (ffmpeg: FFmpeg, inputPath: string, isCurrent: () => boolean) => Promise<void>,
    ) => {
      jobRef.current += 1
      const job = jobRef.current
      const isCurrent = () => jobRef.current === job
      busyRef.current = true
      setPhase(nextPhase)
      setProgressPercent(0)
      setError(null)
      let step: 'load' | 'open' | 'work' = 'load'
      try {
        const ffmpeg = await getFfmpegInstance()
        if (!isCurrent()) return
        step = 'open'
        // A fixed name with a checked extension: the user's file name never reaches FFmpeg
        const inputPath = await mountInputFile(ffmpeg, target.file, `input.${target.extension}`)
        step = 'work'
        await work(ffmpeg, inputPath, isCurrent)
        await unmountInputFile(ffmpeg)
      } catch (err) {
        if (!isCurrent()) return
        // A crashed or out-of-memory engine cannot be trusted with the next file
        terminateFfmpegInstance()
        // Moved or deleted since it was picked: FFmpeg only reports that as a failed conversion
        const recheck = await validateMediaFile(target.file)
        if (!isCurrent()) return
        if (step === 'load') setError(describeFfmpegLoadError(err))
        else if (!recheck.valid) setError(recheck.reason)
        else if (step === 'work') setError(failure)
        else setError(tr('Mesin audio gagal membuka file ini. Coba sekali lagi.', 'The audio engine could not open this file. Please try once more.'))
      } finally {
        if (isCurrent()) {
          busyRef.current = false
          setPhase('idle')
        }
      }
    },
    [],
  )

  const prepare = useCallback(
    (target: AudioSource) =>
      runJob(
        target,
        'preparing',
        tr(
          'File ini tidak bisa dibaca. Mungkin rusak atau belum selesai diunduh.',
          'This file cannot be read. It may be damaged or not fully downloaded.',
        ),
        async (ffmpeg, inputPath, isCurrent) => {
          const found = await probeAudio(ffmpeg, inputPath)
          if (isCurrent()) setProbe(found)
        },
      ),
    [runJob],
  )

  const reset = useCallback(() => {
    stopWork()
    urlsRef.current.revokeAll()
    setSource(null)
    setProbe(null)
    setResult(null)
    setError(null)
    setSettings((prev) => ({ ...prev, start: '', end: '' }))
    resetName()
  }, [resetName, stopWork])

  const loadFile = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file) return
      reset()
      const job = jobRef.current
      const validation = await validateMediaFile(file)
      if (jobRef.current !== job) return
      if (!validation.valid) {
        setError(validation.reason)
        return
      }
      if (file.size > maxInputBytes) {
        setError(
          tr(
            `File terlalu besar untuk diproses di browser (${formatBytes(file.size)}, maks. ${formatBytes(maxInputBytes)} di perangkat ini).`,
            `This file is too large to process in the browser (${formatBytes(file.size)}, max ${formatBytes(maxInputBytes)} on this device).`,
          ),
        )
        return
      }
      const { kind, formatLabel, extension: inputExtension } = validation
      const next = { file, kind, formatLabel, extension: inputExtension, previewUrl: urlsRef.current.create(file) }
      setSource(next)
      await prepare(next)
    },
    [maxInputBytes, prepare, reset],
  )

  const updateSettings = useCallback((partial: Partial<AudioSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }))
  }, [])

  const canConvert = Boolean(probe?.codec) && phase === 'idle' && rangeError === null && !isTooLarge

  const convert = async () => {
    if (!source || !canConvert) return
    clearResult(result)
    const startedAt = performance.now()
    const failure = tr(
      'Suara file ini gagal diproses. Codec-nya mungkin tidak didukung atau memori perangkat habis. Coba potong bagian yang lebih pendek.',
      'The sound of this file could not be processed. The codec may be unsupported or the device ran out of memory. Try a shorter part.',
    )
    await runJob(source, 'converting', failure, async (ffmpeg, inputPath, isCurrent) => {
      const outputPath = `output.${extension}`
      const onProgress = ({ time }: { time: number }) => {
        if (!outputSeconds || !isCurrent()) return
        // `time` is in microseconds of finished audio
        setProgressPercent(Math.min(99, Math.max(0, Math.round(time / 10_000 / outputSeconds))))
      }
      ffmpeg.on('progress', onProgress)
      try {
        const job = { format, bitrate: settings.bitrate, start, length: end === null ? null : end - start }
        const exitCode = await ffmpeg.exec(buildAudioArgs(inputPath, outputPath, job))
        if (exitCode !== 0) throw new Error(`ffmpeg: ${exitCode}`)
        const data = (await ffmpeg.readFile(outputPath)) as Uint8Array<ArrayBuffer>
        await ffmpeg.deleteFile(outputPath)
        if (!isCurrent()) return
        const blob = new Blob([data], { type: AUDIO_MIME[extension] })
        setResult({
          blob,
          previewUrl: urlsRef.current.create(blob),
          extension,
          elapsedMs: Math.round(performance.now() - startedAt),
          completedAt: Date.now(),
          settingsKey,
        })
      } finally {
        ffmpeg.off('progress', onProgress)
      }
    })
  }

  const resultFileName = result
    ? sanitizeFilename(outputFileName, result.extension, {
        fallbackBase,
        includeTimestamp: autoTimestamp,
        timestampDate: new Date(result.completedAt),
      })
    : ''

  return {
    source,
    probe,
    settings: { ...settings, format },
    copyExtension,
    extension,
    trim: { start, end, isTrimmed, error: rangeError },
    isTooLarge,
    phase,
    progressPercent,
    result,
    resultFileName,
    isResultCurrent,
    error,
    outputFileName,
    fallbackBase,
    setOutputFileName,
    canConvert,
    loadFile,
    retry: () => (source ? prepare(source) : undefined),
    updateSettings,
    convert,
    cancel: stopWork,
    reset,
    download: () => result && downloadGenericBlob(result.blob, resultFileName),
  }
}

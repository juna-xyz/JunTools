import { fetchFile } from '@ffmpeg/util'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadGenericBlob } from '../../../core/download'
import { formatBytes } from '../../../core/format'
import {
  extractBaseName,
  sanitizeFilename,
  sanitizeFilenameBase,
} from '../../../core/filename'
import { validateVideoFile } from '../../../core/file-validator'
import { isPhoneScreen } from '../../../core/limits'
import { tr } from '../../../core/locale'
import { ObjectUrlRegistry } from '../../../core/memory'
import { useAutoTimestamp } from '../../../core/preferences'
import {
  describeFfmpegLoadError,
  FfmpegLoadCancelledError,
  getFfmpegInstance,
  getFfmpegRuntimeInfo,
  isFfmpegLoaded,
  probeVideo,
  STRIP_METADATA_ARGS,
  terminateFfmpegInstance,
  withThreadBudget,
  type FfmpegRuntimeInfo,
} from '../../../core/ffmpeg-engine'
import {
  DEFAULT_VIDEO_SETTINGS,
  VIDEO_PRESETS,
  VIDEO_HARD_MAX_DESKTOP_BYTES,
  VIDEO_HARD_MAX_MOBILE_BYTES,
  VIDEO_SOFT_WARNING_DESKTOP_BYTES,
  VIDEO_SOFT_WARNING_MOBILE_BYTES,
  buildScaleFilter,
  planTargetBitrate,
  type EngineLoadState,
  type LoadedVideoInfo,
  type VideoCompressionResult,
  type VideoCompressorSettings,
} from '../types'

const ALLOWED_VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm', 'mkv'])

function defaultCompressedBase(fileName: string): string {
  const base = extractBaseName(fileName) || 'video'
  return sanitizeFilenameBase(`${base}-compressed`, { fallbackBase: 'video-compressed' })
}

export function useVideoCompressor() {
  const { autoTimestamp } = useAutoTimestamp()
  const [engineState, setEngineState] = useState<EngineLoadState>(() =>
    isFfmpegLoaded() ? 'ready' : 'loading',
  )
  const [runtimeInfo, setRuntimeInfo] = useState<FfmpegRuntimeInfo>(() => getFfmpegRuntimeInfo())
  const [engineError, setEngineError] = useState<string | null>(null)
  const [video, setVideo] = useState<LoadedVideoInfo | null>(null)
  const [settings, setSettings] = useState<VideoCompressorSettings>(DEFAULT_VIDEO_SETTINGS)
  const [outputFileName, setOutputFileName] = useState('')
  const [isCompressing, setIsCompressing] = useState(false)
  const [progressPercent, setProgressPercent] = useState(0)
  const [statusLabel, setStatusLabel] = useState('')
  const [result, setResult] = useState<VideoCompressionResult | null>(null)
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPhone] = useState(isPhoneScreen)

  const targetPlan = useMemo(
    () =>
      video
        ? planTargetBitrate(
            VIDEO_PRESETS[settings.preset],
            video.duration,
            settings.muteAudio,
            video.size,
          )
        : null,
    [settings.muteAudio, settings.preset, video],
  )

  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const videoPreviewUrlRef = useRef<string | null>(null)
  const resultPreviewUrlRef = useRef<string | null>(null)
  const isCompressingRef = useRef(false)
  const cancelledRef = useRef(false)
  const loadSeqRef = useRef(0)
  const activeRunIdRef = useRef(0)
  const isMountedRef = useRef(true)

  const ensureEngineReady = useCallback(async () => {
    if (isFfmpegLoaded()) {
      setEngineState('ready')
      setRuntimeInfo(getFfmpegRuntimeInfo())
      setEngineError(null)
      return getFfmpegInstance()
    }

    setEngineState('loading')
    setEngineError(null)
    try {
      const instance = await getFfmpegInstance()
      if (isMountedRef.current && !cancelledRef.current) {
        setRuntimeInfo(getFfmpegRuntimeInfo())
        setEngineState('ready')
      }
      return instance
    } catch (err) {
      if (cancelledRef.current || err instanceof FfmpegLoadCancelledError) {
        throw new FfmpegLoadCancelledError()
      }
      const message = describeFfmpegLoadError(err)
      if (isMountedRef.current) {
        setEngineState('error')
        setEngineError(message)
      }
      throw new Error(message)
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true

    // Pre-warm FFmpeg engine (multi-thread with automatic single-thread fallback) on route mount
    if (!isFfmpegLoaded()) {
      getFfmpegInstance()
        .then(() => {
          if (isMountedRef.current) {
            setRuntimeInfo(getFfmpegRuntimeInfo())
            setEngineState('ready')
          }
        })
        .catch((err: unknown) => {
          if (isMountedRef.current && !(err instanceof FfmpegLoadCancelledError)) {
            setEngineState('error')
            setEngineError(describeFfmpegLoadError(err))
          }
        })
    }

    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      loadSeqRef.current += 1
      activeRunIdRef.current += 1
      // Abort active FFmpeg encode on unmount so background CPU/RAM is freed immediately
      if (isCompressingRef.current) {
        cancelledRef.current = true
        isCompressingRef.current = false
        terminateFfmpegInstance()
      }
      videoPreviewUrlRef.current = null
      resultPreviewUrlRef.current = null
      registry.revokeAll()
    }
  }, [])

  const loadFile = useCallback(async (files: File[]) => {
    const file = files[0]
    if (!file) return

    const loadSeq = loadSeqRef.current + 1
    loadSeqRef.current = loadSeq

    setError(null)

    const validation = await validateVideoFile(file)
    if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return
    if (!validation.valid) {
      setError(validation.reason)
      return
    }
    const hardMax = isPhoneScreen()
      ? VIDEO_HARD_MAX_MOBILE_BYTES
      : VIDEO_HARD_MAX_DESKTOP_BYTES
    if (file.size > hardMax) {
      setError(
        tr(
          `Video terlalu besar untuk diproses di browser (${formatBytes(file.size)}, maks. ${formatBytes(hardMax)} di perangkat ini). Potong video menjadi beberapa bagian terlebih dahulu.`,
          `This video is too large to process in the browser (${formatBytes(file.size)}, max ${formatBytes(hardMax)} on this device). Cut it into parts first.`,
        ),
      )
      return
    }

    // Perform ObjectURL create/revoke strictly outside React state updaters (StrictMode-safe)
    if (resultPreviewUrlRef.current) {
      urlRegistryRef.current.revoke(resultPreviewUrlRef.current)
      resultPreviewUrlRef.current = null
    }
    setResult(null)
    setSettingsDirty(false)

    if (videoPreviewUrlRef.current) {
      urlRegistryRef.current.revoke(videoPreviewUrlRef.current)
    }
    const nextPreviewUrl = urlRegistryRef.current.create(file)
    videoPreviewUrlRef.current = nextPreviewUrl

    const loadedName = file.name || `video.${validation.extension}`
    setVideo({
      file,
      name: loadedName,
      size: file.size,
      formatLabel: validation.formatLabel,
      extension: validation.extension,
      previewUrl: nextPreviewUrl,
      duration: null,
      width: null,
      height: null,
    })

    setOutputFileName(defaultCompressedBase(loadedName))
  }, [])

  const updateVideoMetadata = useCallback((duration: number, width: number, height: number) => {
    setVideo((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        duration: Number.isFinite(duration) && duration > 0 ? duration : prev.duration,
        width: width > 0 ? width : prev.width,
        height: height > 0 ? height : prev.height,
      }
    })
  }, [])

  const updateSettings = useCallback(
    (partial: Partial<VideoCompressorSettings>) => {
      if (result) setSettingsDirty(true)
      setSettings((prev) => ({ ...prev, ...partial }))
    },
    [result],
  )

  const cancelCompression = useCallback(() => {
    if (!isCompressingRef.current) return
    activeRunIdRef.current += 1
    cancelledRef.current = true
    isCompressingRef.current = false
    terminateFfmpegInstance()
    setIsCompressing(false)
    setProgressPercent(0)
    setStatusLabel('')
    setEngineState('idle')
  }, [])

  const reset = useCallback(() => {
    loadSeqRef.current += 1
    activeRunIdRef.current += 1
    if (isCompressingRef.current) {
      cancelledRef.current = true
      isCompressingRef.current = false
      terminateFfmpegInstance()
      setEngineState('idle')
    }
    videoPreviewUrlRef.current = null
    resultPreviewUrlRef.current = null
    urlRegistryRef.current.revokeAll()
    setVideo(null)
    setResult(null)
    setSettingsDirty(false)
    setError(null)
    setOutputFileName('')
    setIsCompressing(false)
    setProgressPercent(0)
    setStatusLabel('')
  }, [])

  const compressVideo = useCallback(async () => {
    if (!video || isCompressingRef.current) return

    const runId = activeRunIdRef.current + 1
    activeRunIdRef.current = runId
    cancelledRef.current = false
    isCompressingRef.current = true
    setError(null)
    setSettingsDirty(false)

    if (resultPreviewUrlRef.current) {
      urlRegistryRef.current.revoke(resultPreviewUrlRef.current)
      resultPreviewUrlRef.current = null
    }
    setResult(null)
    setIsCompressing(true)
    setProgressPercent(0)
    setStatusLabel(tr('Menyiapkan FFmpeg WebAssembly…', 'Preparing FFmpeg WebAssembly…'))

    const startTime = performance.now()
    // Fixed, allowlist-validated internal virtual FS paths — user filenames NEVER reach FFmpeg CLI
    const safeExt = ALLOWED_VIDEO_EXTENSIONS.has(video.extension) ? video.extension : 'mp4'
    const inputPath = `input.${safeExt}`
    const outputPath = 'output.mp4'

    let ffmpeg: Awaited<ReturnType<typeof getFfmpegInstance>> | null = null
    const handleProgress = ({ progress }: { progress: number; time: number }) => {
      if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) {
        return
      }
      if (!Number.isFinite(progress)) return
      const pct = Math.min(99, Math.max(1, Math.round(progress * 100)))
      setProgressPercent(pct)
      setStatusLabel(tr(`Mengompresi video (${pct}%)…`, `Compressing video (${pct}%)…`))
    }

    try {
      ffmpeg = await ensureEngineReady()
      if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) {
        return
      }

      setStatusLabel(
        tr('Menyalin video ke memori lokal FFmpeg…', 'Copying the video into local FFmpeg memory…'),
      )
      const inputBytes = await fetchFile(video.file)
      if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) {
        return
      }

      await ffmpeg.writeFile(inputPath, inputBytes)

      const spec = VIDEO_PRESETS[settings.preset]
      let plan = targetPlan
      if (spec.targetBytes && !plan) {
        // The browser could not read the length, and without it a size target means nothing
        const probe = await probeVideo(ffmpeg, inputPath)
        if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) {
          return
        }
        plan = planTargetBitrate(spec, probe.duration, settings.muteAudio, video.size)
        updateVideoMetadata(probe.duration ?? 0, probe.width ?? 0, probe.height ?? 0)
      }
      // Attached late, because the probe reports progress of its own
      ffmpeg.on('progress', handleProgress)

      const args: string[] = [
        '-i',
        inputPath,
        '-vf',
        buildScaleFilter(spec),
        '-c:v',
        'libx264',
        // Size-targeted presets use a duration-derived bitrate cap; everything else (or unknown duration) stays on CRF
        ...(plan
          ? [
              '-b:v',
              `${plan.videoKbps}k`,
              '-maxrate',
              `${plan.videoKbps}k`,
              '-bufsize',
              `${plan.videoKbps * 2}k`,
            ]
          : ['-crf', String(spec.crf)]),
        '-preset',
        spec.ffmpegPreset,
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        ...STRIP_METADATA_ARGS,
      ]

      if (settings.muteAudio) {
        args.push('-an')
      } else {
        args.push('-c:a', 'aac', '-b:a', spec.audioBitrate)
      }

      args.push(outputPath)

      setStatusLabel(tr('Mengompresi video…', 'Compressing video…'))
      const exitCode = await ffmpeg.exec(withThreadBudget(args))

      if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) {
        return
      }

      if (exitCode !== 0) {
        throw new Error(
          tr(
            `FFmpeg berhenti dengan kode ${exitCode}. Codec video mungkin tidak didukung atau memori perangkat habis. Coba aktifkan Hapus Audio atau pakai klip yang lebih pendek.`,
            `FFmpeg stopped with code ${exitCode}. The video codec may be unsupported or the device ran out of memory. Try Remove Audio or a shorter clip.`,
          ),
        )
      }

      setProgressPercent(100)
      setStatusLabel(tr('Menyiapkan file MP4 hasil…', 'Preparing the MP4 file…'))

      const rawOutput = await ffmpeg.readFile(outputPath)
      if (typeof rawOutput === 'string') {
        throw new Error(tr('Hasil FFmpeg tidak valid.', 'FFmpeg returned an invalid result.'))
      }

      if (!isMountedRef.current || cancelledRef.current || activeRunIdRef.current !== runId) {
        return
      }

      const mp4Blob = new Blob([rawOutput as Uint8Array<ArrayBuffer>], { type: 'video/mp4' })
      const nextResultUrl = urlRegistryRef.current.create(mp4Blob)
      resultPreviewUrlRef.current = nextResultUrl

      const fallbackBase = defaultCompressedBase(video.name)
      const completedAt = Date.now()
      const safeName = sanitizeFilename(outputFileName, 'mp4', {
        fallbackBase,
        includeTimestamp: autoTimestamp,
        timestampDate: new Date(completedAt),
      })

      setResult({
        blob: mp4Blob,
        previewUrl: nextResultUrl,
        fileName: safeName,
        inputSize: video.size,
        outputSize: mp4Blob.size,
        elapsedMs: Math.round(performance.now() - startTime),
        completedAt,
        targetBytes: spec.targetBytes,
      })
    } catch (err) {
      if (
        cancelledRef.current ||
        activeRunIdRef.current !== runId ||
        err instanceof FfmpegLoadCancelledError
      ) {
        return
      }
      // A crashed or out-of-memory engine cannot be trusted with the next video
      if (ffmpeg) terminateFfmpegInstance()
      if (isMountedRef.current) {
        if (ffmpeg) setEngineState('idle')
        setError(
          err instanceof Error && err.message
            ? err.message
            : tr('Terjadi kesalahan saat mengompresi video.', 'Something went wrong while compressing the video.'),
        )
      }
    } finally {
      const isCurrentRun = activeRunIdRef.current === runId
      if (isCurrentRun) {
        isCompressingRef.current = false
      }
      if (ffmpeg) {
        ffmpeg.off('progress', handleProgress)
        if (ffmpeg.loaded) {
          // Always purge input & output files from FFmpeg virtual FS to release browser RAM immediately
          await ffmpeg.deleteFile(inputPath).catch(() => {})
          await ffmpeg.deleteFile(outputPath).catch(() => {})
        }
      }
      if (isMountedRef.current && isCurrentRun) {
        setIsCompressing(false)
        setStatusLabel('')
      }
    }
  }, [
    autoTimestamp,
    ensureEngineReady,
    outputFileName,
    settings.muteAudio,
    settings.preset,
    targetPlan,
    updateVideoMetadata,
    video,
  ])

  const downloadResult = useCallback(() => {
    if (!result) return
    const fallbackBase = video
      ? defaultCompressedBase(video.name)
      : extractBaseName(result.fileName, 'mp4') || 'video-compressed'
    const safeName = sanitizeFilename(outputFileName, 'mp4', {
      fallbackBase,
      includeTimestamp: autoTimestamp,
      timestampDate: new Date(result.completedAt),
    })
    downloadGenericBlob(result.blob, safeName)
  }, [autoTimestamp, outputFileName, result, video])

  const softWarningLimit = isPhone
    ? VIDEO_SOFT_WARNING_MOBILE_BYTES
    : VIDEO_SOFT_WARNING_DESKTOP_BYTES
  const showSoftWarning = Boolean(video && video.size > softWarningLimit)

  return {
    engineState,
    runtimeInfo,
    engineError,
    video,
    settings,
    outputFileName,
    setOutputFileName,
    isCompressing,
    progressPercent,
    statusLabel,
    result,
    hasStaleResult: Boolean(result && settingsDirty),
    error,
    isPhone,
    showSoftWarning,
    targetPlan,
    ensureEngineReady,
    loadFile,
    updateVideoMetadata,
    updateSettings,
    compressVideo,
    cancelCompression,
    reset,
    downloadResult,
  }
}

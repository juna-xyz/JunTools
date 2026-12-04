import { fetchFile } from '@ffmpeg/util'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadGenericBlob, sanitizeFileNameWithExt } from '../../../core/download'
import {
  getFfmpegInstance,
  getFfmpegRuntimeInfo,
  isFfmpegLoaded,
  terminateFfmpegInstance,
  type FfmpegRuntimeInfo,
} from '../../../core/ffmpeg-engine'
import { validateVideoFile } from '../../../core/file-validator'
import { formatBytes } from '../../../core/format'
import { ObjectUrlRegistry } from '../../../core/memory'
import type { EngineLoadState } from '../../video-compressor/types'
import {
  buildSrVideoFilterChain,
  computeSafeSrVideoTarget,
  DEFAULT_VIDEO_SR_SETTINGS,
  SR_VIDEO_HARD_MAX_DESKTOP_BYTES,
  SR_VIDEO_HARD_MAX_MOBILE_BYTES,
  SR_VIDEO_SOFT_BYTES_DESKTOP,
  SR_VIDEO_SOFT_BYTES_MOBILE,
  SR_VIDEO_SOFT_DURATION_DESKTOP_SEC,
  SR_VIDEO_SOFT_DURATION_MOBILE_SEC,
  VIDEO_SR_LEVELS,
  type LoadedSrVideoInfo,
  type VideoSrLevelId,
  type VideoSrResult,
  type VideoSrSettings,
} from '../types'

const ALLOWED_VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm', 'mkv'])

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(max-width: 767px)').matches
}

function defaultOutputStem(name: string, level: VideoSrLevelId): string {
  const base = name.replace(/\.[^.]+$/, '').trim() || 'video'
  const tag = level === 'l1-fast' ? 'L1' : level === 'l2-balanced' ? 'L2' : 'L3'
  return `${base}-sr-${tag}`
}

export function useVideoUpscaler() {
  const [engineState, setEngineState] = useState<EngineLoadState>(() =>
    isFfmpegLoaded() ? 'ready' : 'loading',
  )
  const [runtimeInfo, setRuntimeInfo] = useState<FfmpegRuntimeInfo>(() => getFfmpegRuntimeInfo())
  const [engineError, setEngineError] = useState<string | null>(null)
  const [video, setVideo] = useState<LoadedSrVideoInfo | null>(null)
  const [settings, setSettings] = useState<VideoSrSettings>(DEFAULT_VIDEO_SR_SETTINGS)
  const [outputFileName, setOutputFileName] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [progressPercent, setProgressPercent] = useState(0)
  const [statusLabel, setStatusLabel] = useState('')
  const [result, setResult] = useState<VideoSrResult | null>(null)
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(detectMobileViewport)

  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const videoPreviewUrlRef = useRef<string | null>(null)
  const resultPreviewUrlRef = useRef<string | null>(null)
  const isProcessingRef = useRef(false)
  const cancelledRef = useRef(false)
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
      if (isMountedRef.current) {
        setRuntimeInfo(getFfmpegRuntimeInfo())
        setEngineState('ready')
      }
      return instance
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal memuat engine FFmpeg WebAssembly di browser.'
      if (isMountedRef.current) {
        setEngineState('error')
        setEngineError(message)
      }
      throw new Error(message)
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    const mediaQuery = window.matchMedia('(max-width: 767px)')
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setIsMobileViewport(event.matches)
    }
    mediaQuery.addEventListener('change', handleMediaChange)

    if (!isFfmpegLoaded()) {
      getFfmpegInstance()
        .then(() => {
          if (isMountedRef.current) {
            setRuntimeInfo(getFfmpegRuntimeInfo())
            setEngineState('ready')
          }
        })
        .catch((err: unknown) => {
          if (isMountedRef.current) {
            setEngineState('error')
            setEngineError(
              err instanceof Error && err.message
                ? err.message
                : 'Gagal memuat engine FFmpeg WebAssembly di browser.',
            )
          }
        })
    }

    const registry = urlRegistryRef.current
    return () => {
      isMountedRef.current = false
      mediaQuery.removeEventListener('change', handleMediaChange)
      if (isProcessingRef.current) {
        cancelledRef.current = true
        isProcessingRef.current = false
        terminateFfmpegInstance()
      }
      videoPreviewUrlRef.current = null
      resultPreviewUrlRef.current = null
      registry.revokeAll()
    }
  }, [])

  const loadFile = useCallback(
    async (files: File[]) => {
      const file = files[0]
      if (!file) return

      setError(null)

      const validation = await validateVideoFile(file)
      if (!validation.valid) {
        setError(validation.reason)
        return
      }

      const hardCap = isMobileViewport
        ? SR_VIDEO_HARD_MAX_MOBILE_BYTES
        : SR_VIDEO_HARD_MAX_DESKTOP_BYTES
      if (file.size > hardCap) {
        setError(
          `Ukuran video (${formatBytes(file.size)}) melebihi batas aman Super Resolution ${
            isMobileViewport ? '40 MB di mobile' : '120 MB di desktop'
          }. Kompres video terlebih dahulu di Video Compressor agar tab tidak kehabisan RAM.`,
        )
        return
      }

      if (!isMountedRef.current) return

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

      setOutputFileName(sanitizeFileNameWithExt(defaultOutputStem(loadedName, settings.level), 'mp4'))
    },
    [isMobileViewport, settings.level],
  )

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
    (partial: Partial<VideoSrSettings>) => {
      if (result) setSettingsDirty(true)
      setSettings((prev) => {
        const next = { ...prev, ...partial }
        if (video && partial.level !== undefined) {
          setOutputFileName(
            sanitizeFileNameWithExt(defaultOutputStem(video.name, partial.level), 'mp4'),
          )
        }
        return next
      })
    },
    [result, video],
  )

  const targetEstimate = useMemo(
    () =>
      computeSafeSrVideoTarget(
        video?.width ?? null,
        video?.height ?? null,
        settings.level,
        isMobileViewport,
      ),
    [isMobileViewport, settings.level, video?.height, video?.width],
  )

  const cancelProcessing = useCallback(() => {
    if (!isProcessingRef.current) return
    cancelledRef.current = true
    isProcessingRef.current = false
    terminateFfmpegInstance()
    setIsProcessing(false)
    setProgressPercent(0)
    setStatusLabel('')
    setEngineState('idle')
  }, [])

  const reset = useCallback(() => {
    if (isProcessingRef.current) {
      cancelledRef.current = true
      isProcessingRef.current = false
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
    setIsProcessing(false)
    setProgressPercent(0)
    setStatusLabel('')
  }, [])

  const upscaleVideo = useCallback(async () => {
    if (!video || isProcessingRef.current) return

    cancelledRef.current = false
    isProcessingRef.current = true
    setError(null)
    setSettingsDirty(false)

    if (resultPreviewUrlRef.current) {
      urlRegistryRef.current.revoke(resultPreviewUrlRef.current)
      resultPreviewUrlRef.current = null
    }
    setResult(null)
    setIsProcessing(true)
    setProgressPercent(0)
    setStatusLabel('Menyiapkan FFmpeg WebAssembly…')

    const startTime = performance.now()
    const safeExt = ALLOWED_VIDEO_EXTENSIONS.has(video.extension) ? video.extension : 'mp4'
    const inputPath = `sr_input.${safeExt}`
    const outputPath = 'sr_output.mp4'

    let ffmpeg: Awaited<ReturnType<typeof getFfmpegInstance>> | null = null
    const handleProgress = ({ progress }: { progress: number; time: number }) => {
      if (cancelledRef.current || !isMountedRef.current) return
      if (!Number.isFinite(progress)) return
      const pct = Math.min(99, Math.max(1, Math.round(progress * 100)))
      setProgressPercent(pct)
      setStatusLabel(`Memproses Super Resolution (${pct}%)…`)
    }

    try {
      ffmpeg = await ensureEngineReady()
      if (cancelledRef.current || !isMountedRef.current) return

      const currentRuntime = getFfmpegRuntimeInfo()
      setRuntimeInfo(currentRuntime)
      ffmpeg.on('progress', handleProgress)

      setStatusLabel('Menyalin video ke memori virtual FFmpeg…')
      const inputBytes = await fetchFile(video.file)
      if (cancelledRef.current || !isMountedRef.current) return

      await ffmpeg.writeFile(inputPath, inputBytes)

      const spec = VIDEO_SR_LEVELS[settings.level]
      const filterChain = buildSrVideoFilterChain(settings.level, targetEstimate)
      const encodePreset =
        settings.level === 'l3-ultra'
          ? currentRuntime.mode === 'multi-thread'
            ? 'fast'
            : 'veryfast'
          : settings.level === 'l2-balanced'
            ? 'veryfast'
            : 'ultrafast'

      const args: string[] = [
        '-i',
        inputPath,
        '-vf',
        filterChain,
        '-c:v',
        'libx264',
        '-crf',
        String(spec.crf),
        '-preset',
        encodePreset,
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
      ]

      if (settings.muteAudio) {
        args.push('-an')
      } else {
        args.push('-c:a', 'aac', '-b:a', spec.audioBitrate)
      }

      args.push(outputPath)

      setStatusLabel(`Menjalankan ${spec.badge}: ${spec.name}…`)
      const exitCode = await ffmpeg.exec(args)

      if (cancelledRef.current || !isMountedRef.current) return

      if (exitCode !== 0) {
        throw new Error(
          `FFmpeg berhenti dengan kode ${exitCode}. Video mungkin melebihi batas RAM WASM atau codec audio tidak didukung (coba aktifkan Mute Audio atau Level 1).`,
        )
      }

      setProgressPercent(100)
      setStatusLabel('Menyiapkan file MP4 hasil…')

      const rawOutput = await ffmpeg.readFile(outputPath)
      if (typeof rawOutput === 'string') {
        throw new Error('Format output FFmpeg tidak valid.')
      }

      if (!isMountedRef.current || cancelledRef.current) return

      const buffer = rawOutput.buffer.slice(
        rawOutput.byteOffset,
        rawOutput.byteOffset + rawOutput.byteLength,
      ) as ArrayBuffer
      const mp4Blob = new Blob([buffer], { type: 'video/mp4' })
      const nextResultUrl = urlRegistryRef.current.create(mp4Blob)
      resultPreviewUrlRef.current = nextResultUrl

      const safeName = sanitizeFileNameWithExt(
        outputFileName || defaultOutputStem(video.name, settings.level),
        'mp4',
      )

      setResult({
        blob: mp4Blob,
        previewUrl: nextResultUrl,
        fileName: safeName,
        inputSize: video.size,
        outputSize: mp4Blob.size,
        inputWidth: video.width,
        inputHeight: video.height,
        outputWidth: targetEstimate?.targetWidth ?? null,
        outputHeight: targetEstimate?.targetHeight ?? null,
        level: settings.level,
        elapsedMs: Math.round(performance.now() - startTime),
        threadingMode: currentRuntime.mode,
      })
    } catch (err) {
      if (!cancelledRef.current && isMountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Terjadi kesalahan saat memproses Super Resolution video.',
        )
      }
    } finally {
      isProcessingRef.current = false
      if (ffmpeg && !cancelledRef.current) {
        ffmpeg.off('progress', handleProgress)
        await ffmpeg.deleteFile(inputPath).catch(() => {})
        await ffmpeg.deleteFile(outputPath).catch(() => {})
      }
      if (isMountedRef.current) {
        setIsProcessing(false)
        setStatusLabel('')
      }
    }
  }, [ensureEngineReady, outputFileName, settings.level, settings.muteAudio, targetEstimate, video])

  const downloadResult = useCallback(() => {
    if (!result) return
    const safeName = sanitizeFileNameWithExt(outputFileName || result.fileName, 'mp4')
    downloadGenericBlob(result.blob, safeName)
  }, [outputFileName, result])

  const showSoftWarning = Boolean(
    video &&
      (video.size > (isMobileViewport ? SR_VIDEO_SOFT_BYTES_MOBILE : SR_VIDEO_SOFT_BYTES_DESKTOP) ||
        (video.duration !== null &&
          video.duration >
            (isMobileViewport
              ? SR_VIDEO_SOFT_DURATION_MOBILE_SEC
              : SR_VIDEO_SOFT_DURATION_DESKTOP_SEC))),
  )

  return {
    engineState,
    runtimeInfo,
    engineError,
    video,
    settings,
    outputFileName,
    setOutputFileName,
    targetEstimate,
    isProcessing,
    progressPercent,
    statusLabel,
    result,
    hasStaleResult: Boolean(result && settingsDirty),
    error,
    isMobileViewport,
    showSoftWarning,
    ensureEngineReady,
    loadFile,
    updateVideoMetadata,
    updateSettings,
    upscaleVideo,
    cancelProcessing,
    reset,
    downloadResult,
  }
}

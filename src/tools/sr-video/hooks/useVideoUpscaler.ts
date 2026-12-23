import { fetchFile } from '@ffmpeg/util'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadGenericBlob } from '../../../core/download'
import { extractBaseName, sanitizeFilename } from '../../../core/filename'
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
import { validateVideoFile } from '../../../core/file-validator'
import { formatBytes } from '../../../core/format'
import { clampCanvasDimensions, isPhoneScreen } from '../../../core/limits'
import { tr } from '../../../core/locale'
import { ObjectUrlRegistry } from '../../../core/memory'
import { useAutoTimestamp } from '../../../core/preferences'
import {
  AI_SR_MODELS,
  AiSrAbortedError,
  clearAiModelCache,
  getAiModelCacheStatus,
  runAiSrOnRgba,
  type AiExecutionBackend,
  type AiSrModelId,
} from '../../../core/sr/ai-sr-engine'
import type { EngineLoadState } from '../../video-compressor/types'
import {
  buildSrVideoFallbackFilterChain,
  buildSrVideoFilterChain,
  computeAdaptiveVideoEncodingParams,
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

function defaultOutputStem(name: string, level: VideoSrLevelId): string {
  const base = name.replace(/\.[^.]+$/, '').trim() || 'video'
  const tag = level === 'l1-fast' ? 'L1' : level === 'l2-balanced' ? 'L2-AI' : 'L3-AI'
  return `${base}-sr-${tag}`
}

function defaultOutputName(name: string, level: VideoSrLevelId): string {
  return sanitizeFilename(defaultOutputStem(name, level), 'mp4', { fallbackBase: 'video-sr' })
}

function formatAiBackendLabel(backend: AiExecutionBackend): string {
  if (backend === 'webgpu') return 'ONNX AI · WebGPU'
  if (backend === 'wasm-mt') return 'ONNX AI · WASM Multi-Thread'
  return 'ONNX AI · WASM'
}

async function decodePngBytesToRgba(
  pngBytes: Uint8Array,
): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
  const safeBytes = new Uint8Array(pngBytes.byteLength)
  safeBytes.set(pngBytes)
  const blob = new Blob([safeBytes.buffer], { type: 'image/png' })

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob)
    try {
      const width = bitmap.width
      const height = bitmap.height
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      try {
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) throw new Error(tr('Canvas tidak tersedia, mungkin memori browser penuh.', 'Canvas is unavailable, browser memory may be full.'))
        ctx.drawImage(bitmap, 0, 0, width, height)
        const data = ctx.getImageData(0, 0, width, height).data
        return { rgba: data, width, height }
      } finally {
        canvas.width = 0
        canvas.height = 0
      }
    } finally {
      bitmap.close()
    }
  }

  const url = URL.createObjectURL(blob)
  let img: HTMLImageElement | null = null
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error(tr('Frame video gagal dibaca.', 'A video frame could not be read.')))
      el.src = url
    })
    const width = img.naturalWidth
    const height = img.naturalHeight
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error(tr('Canvas tidak tersedia, mungkin memori browser penuh.', 'Canvas is unavailable, browser memory may be full.'))
      ctx.drawImage(img, 0, 0, width, height)
      return { rgba: ctx.getImageData(0, 0, width, height).data, width, height }
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  } finally {
    if (img) {
      img.onload = null
      img.onerror = null
      img.src = ''
    }
    URL.revokeObjectURL(url)
  }
}

async function encodeRgbaToPngBytes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(tr('Canvas tidak tersedia, mungkin memori browser penuh.', 'Canvas is unavailable, browser memory may be full.'))
    const copy = new Uint8ClampedArray(rgba.length)
    copy.set(rgba)
    ctx.putImageData(new ImageData(copy, width, height), 0, 0)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (resultBlob) => {
          if (!resultBlob) {
            reject(new Error(tr('Frame hasil AI gagal disimpan.', 'An AI frame could not be saved.')))
            return
          }
          resolve(resultBlob)
        },
        'image/png',
      )
    })
    const buffer = await blob.arrayBuffer()
    return new Uint8Array(buffer)
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

export function useVideoUpscaler() {
  const { autoTimestamp } = useAutoTimestamp()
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
  const [isPhone] = useState(isPhoneScreen)
  const [aiCacheStatus, setAiCacheStatus] = useState<Record<AiSrModelId, boolean>>({
    'espcn-x3': false,
    'realesr-general-x4v3': false,
  })

  const urlRegistryRef = useRef<ObjectUrlRegistry>(new ObjectUrlRegistry())
  const videoPreviewUrlRef = useRef<string | null>(null)
  const resultPreviewUrlRef = useRef<string | null>(null)
  const isProcessingRef = useRef(false)
  const cancelledRef = useRef(false)
  const aiAbortRef = useRef<AbortController | null>(null)
  const loadSeqRef = useRef(0)
  const activeRunIdRef = useRef(0)
  const isMountedRef = useRef(true)

  const refreshAiCacheStatus = useCallback(async () => {
    const status = await getAiModelCacheStatus()
    if (isMountedRef.current) {
      setAiCacheStatus(status)
    }
  }, [])

  const clearAiCache = useCallback(async () => {
    await clearAiModelCache()
    await refreshAiCacheStatus()
  }, [refreshAiCacheStatus])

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
        throw new AiSrAbortedError()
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
    void refreshAiCacheStatus()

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
      aiAbortRef.current?.abort()
      aiAbortRef.current = null
      if (isProcessingRef.current) {
        cancelledRef.current = true
        isProcessingRef.current = false
        terminateFfmpegInstance()
      }
      videoPreviewUrlRef.current = null
      resultPreviewUrlRef.current = null
      registry.revokeAll()
    }
  }, [refreshAiCacheStatus])

  const loadFile = useCallback(
    async (files: File[]) => {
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

      const hardCap = isPhone
        ? SR_VIDEO_HARD_MAX_MOBILE_BYTES
        : SR_VIDEO_HARD_MAX_DESKTOP_BYTES
      if (file.size > hardCap) {
        setError(
          tr(
            `Ukuran video (${formatBytes(file.size)}) melebihi batas aman Super Resolution di perangkat ini (${formatBytes(hardCap)}). Kompres dulu di Video Compressor agar tab tidak kehabisan RAM.`,
            `The video (${formatBytes(file.size)}) is over the safe Super Resolution limit on this device (${formatBytes(hardCap)}). Compress it in Video Compressor first so the tab does not run out of memory.`,
          ),
        )
        return
      }

      if (!isMountedRef.current || loadSeqRef.current !== loadSeq) return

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

      setOutputFileName(defaultOutputName(loadedName, settings.level))
    },
    [isPhone, settings.level],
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
      setSettings((prev) => ({ ...prev, ...partial }))
      const nextLevel = partial.level
      if (video && nextLevel !== undefined) {
        // The level is part of the suggested name only; a typed name stays
        setOutputFileName((name) =>
          name === defaultOutputName(video.name, settings.level)
            ? defaultOutputName(video.name, nextLevel)
            : name,
        )
      }
    },
    [result, settings.level, video],
  )

  const targetEstimate = useMemo(
    () =>
      computeSafeSrVideoTarget(
        video?.width ?? null,
        video?.height ?? null,
        settings.level,
        isPhone,
      ),
    [isPhone, settings.level, video?.height, video?.width],
  )

  const aiGuardrail = useMemo(() => {
    const spec = VIDEO_SR_LEVELS[settings.level]
    if (!video || spec.engineKind !== 'ai') return null

    const maxBytes =
      (isPhone ? spec.aiMaxBytesMobile : spec.aiMaxBytesDesktop) ?? 50 * 1024 * 1024
    const maxDur =
      (isPhone ? spec.aiMaxDurationMobileSec : spec.aiMaxDurationDesktopSec) ?? 15
    const maxFrames =
      (isPhone ? spec.aiMaxFramesMobile : spec.aiMaxFramesDesktop) ?? 180

    if (video.size > maxBytes) {
      return {
        maxFrames,
        messageId: `Ukuran video (${formatBytes(video.size)}) melebihi batas aman AI ${spec.badge} (${formatBytes(maxBytes)}). Gunakan Level 1 (Fast DSP) atau kompres video terlebih dahulu.`,
        messageEn: `Video size (${formatBytes(video.size)}) exceeds safe AI ${spec.badge} limit (${formatBytes(maxBytes)}). Use Level 1 (Fast DSP) or compress the video first.`,
      }
    }

    if (video.duration !== null && video.duration > maxDur) {
      return {
        maxFrames,
        messageId: `Durasi video (${video.duration.toFixed(1)} dtk) melebihi batas aman AI ${spec.badge} (maks ${maxDur} dtk). Gunakan Level 1 (Fast DSP) atau potong klip lebih singkat.`,
        messageEn: `Video duration (${video.duration.toFixed(1)} s) exceeds safe AI ${spec.badge} limit (max ${maxDur} s). Use Level 1 (Fast DSP) or trim to a shorter clip.`,
      }
    }

    return null
  }, [isPhone, settings.level, video])

  const estimatedAiFrames = useMemo(() => {
    const spec = VIDEO_SR_LEVELS[settings.level]
    if (!video || spec.engineKind !== 'ai' || video.duration === null) return null
    return Math.max(1, Math.round(video.duration * settings.aiFps))
  }, [settings.aiFps, settings.level, video])

  const cancelProcessing = useCallback(() => {
    if (!isProcessingRef.current) return
    activeRunIdRef.current += 1
    cancelledRef.current = true
    isProcessingRef.current = false
    aiAbortRef.current?.abort()
    aiAbortRef.current = null
    terminateFfmpegInstance()
    setIsProcessing(false)
    setProgressPercent(0)
    setStatusLabel('')
    setEngineState('idle')
  }, [])

  const reset = useCallback(() => {
    loadSeqRef.current += 1
    activeRunIdRef.current += 1
    aiAbortRef.current?.abort()
    aiAbortRef.current = null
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

    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en'
    if (aiGuardrail) {
      setError(isEn ? aiGuardrail.messageEn : aiGuardrail.messageId)
      return
    }

    const runId = activeRunIdRef.current + 1
    activeRunIdRef.current = runId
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
    setStatusLabel(
      isEn ? 'Preparing FFmpeg WebAssembly…' : 'Menyiapkan FFmpeg WebAssembly…',
    )

    const startTime = performance.now()
    const safeExt = ALLOWED_VIDEO_EXTENSIONS.has(video.extension) ? video.extension : 'mp4'
    const inputPath = `sr_input.${safeExt}`
    const outputPath = 'sr_output.mp4'
    const spec = VIDEO_SR_LEVELS[settings.level]
    const abortController = new AbortController()
    aiAbortRef.current = abortController

    let ffmpeg: Awaited<ReturnType<typeof getFfmpegInstance>> | null = null
    const handleDspProgress = ({ progress }: { progress: number; time: number }) => {
      if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) return
      if (!Number.isFinite(progress)) return
      const pct = Math.min(99, Math.max(1, Math.round(progress * 100)))
      setProgressPercent(pct)
      setStatusLabel(
        isEn ? `Processing Super Resolution (${pct}%)…` : `Memproses Super Resolution (${pct}%)…`,
      )
    }

    const tempAiFiles = new Set<string>()

    try {
      ffmpeg = await ensureEngineReady()
      if (
        cancelledRef.current ||
        abortController.signal.aborted ||
        !isMountedRef.current ||
        activeRunIdRef.current !== runId
      ) {
        return
      }

      const currentRuntime = getFfmpegRuntimeInfo()
      setRuntimeInfo(currentRuntime)

      setStatusLabel(
        isEn
          ? 'Copying video into FFmpeg virtual memory…'
          : 'Menyalin video ke memori virtual FFmpeg…',
      )
      const inputBytes = await fetchFile(video.file)
      if (
        cancelledRef.current ||
        abortController.signal.aborted ||
        !isMountedRef.current ||
        activeRunIdRef.current !== runId
      ) {
        return
      }

      await ffmpeg.writeFile(inputPath, inputBytes)

      if (spec.engineKind === 'ai' && spec.modelId) {
        const modelId = spec.modelId
        const modelSpec = AI_SR_MODELS[modelId]
        const maxFrames =
          (isPhone ? spec.aiMaxFramesMobile : spec.aiMaxFramesDesktop) ?? 120
        const aiFps = settings.aiFps
        const detailBoost = settings.level === 'l3-ultra' ? 'natural-ultra' : 'balanced'

        setProgressPercent(3)
        setStatusLabel(
          isEn
            ? `Extracting video frames (${aiFps} fps)…`
            : `Mengekstrak frame video (${aiFps} fps)…`,
        )

        const extractExit = await ffmpeg.exec(withThreadBudget([
          '-y',
          '-i',
          inputPath,
          '-vf',
          `fps=${aiFps}`,
          '-frames:v',
          String(maxFrames + 1),
          'ai_in_%04d.png',
        ]))

        if (
          cancelledRef.current ||
          abortController.signal.aborted ||
          !isMountedRef.current ||
          activeRunIdRef.current !== runId
        ) {
          return
        }
        if (extractExit !== 0) {
          throw new Error(
            isEn
              ? `FFmpeg frame extraction exited with code ${extractExit}. Try Level 1 (Fast DSP).`
              : `Ekstraksi frame FFmpeg berhenti dengan kode ${extractExit}. Coba Level 1 (Fast DSP).`,
          )
        }

        const dirEntries = await ffmpeg.listDir('/')
        const frameNames = dirEntries
          .filter((entry) => !entry.isDir && /^ai_in_\d+\.png$/i.test(entry.name))
          .map((entry) => entry.name)
          .sort()

        for (const name of frameNames) {
          tempAiFiles.add(name)
        }

        if (frameNames.length === 0) {
          throw new Error(
            isEn
              ? 'No frames could be extracted from this video.'
              : 'Tidak ada frame video yang berhasil diekstrak.',
          )
        }

        if (frameNames.length > maxFrames) {
          throw new Error(
            isEn
              ? `Clip exceeds AI frame cap (${maxFrames} frames at ${aiFps} fps). Lower AI FPS, use a shorter clip, or choose Level 1.`
              : `Jumlah frame melebihi batas aman AI (${maxFrames} frame pada ${aiFps} fps). Turunkan AI FPS, pakai klip lebih pendek, atau pilih Level 1.`,
          )
        }

        let lastBackend: AiExecutionBackend = 'wasm-mt'
        let firstFromCache: boolean | undefined
        let finalOutWidth: number | null = null
        let finalOutHeight: number | null = null

        for (let idx = 0; idx < frameNames.length; idx += 1) {
          if (
            cancelledRef.current ||
            abortController.signal.aborted ||
            !isMountedRef.current ||
            activeRunIdRef.current !== runId
          ) {
            return
          }

          const inName = frameNames[idx]
          const rawPng = await ffmpeg.readFile(inName)
          await ffmpeg.deleteFile(inName).catch(() => {})
          tempAiFiles.delete(inName)

          if (typeof rawPng === 'string') {
            throw new Error(tr('Frame PNG dari FFmpeg tidak valid.', 'FFmpeg returned an invalid PNG frame.'))
          }

          let decoded: { rgba: Uint8ClampedArray; width: number; height: number } | null =
            await decodePngBytesToRgba(rawPng)
          const safeTarget = computeSafeSrVideoTarget(
            decoded.width,
            decoded.height,
            settings.level,
            isPhone,
          )
          const clamped = clampCanvasDimensions(
            safeTarget?.targetWidth ?? decoded.width * spec.scaleFactor,
            safeTarget?.targetHeight ?? decoded.height * spec.scaleFactor,
            isPhone,
          )
          const dstW = Math.max(2, clamped.width - (clamped.width % 2))
          const dstH = Math.max(2, clamped.height - (clamped.height % 2))
          finalOutWidth = dstW
          finalOutHeight = dstH

          const frameSpanStart = 15 + Math.round((idx / frameNames.length) * 70)
          const frameSpanEnd = 15 + Math.round(((idx + 1) / frameNames.length) * 70)

          let aiResult: Awaited<ReturnType<typeof runAiSrOnRgba>> | null = await runAiSrOnRgba({
            rgba: decoded.rgba,
            srcWidth: decoded.width,
            srcHeight: decoded.height,
            modelId,
            targetWidth: dstW,
            targetHeight: dstH,
            isMobile: isPhone,
            signal: abortController.signal,
            suppressModelProgress: idx > 0,
            detailBoost,
            onProgress:
              idx === 0
                ? (info) => {
                    if (
                      cancelledRef.current ||
                      !isMountedRef.current ||
                      activeRunIdRef.current !== runId
                    ) {
                      return
                    }
                    if (info.phase === 'download') {
                      setProgressPercent(Math.round(5 + info.percent * 0.06))
                      setStatusLabel(
                        info.fromCache
                          ? isEn
                            ? `Loading cached AI (${modelSpec.label})…`
                            : `Memuat cache AI (${modelSpec.label})…`
                          : isEn
                            ? `Downloading AI ${modelSpec.label} (${info.percent}%)…`
                            : `Mengunduh model AI ${modelSpec.label} (${info.percent}%)…`,
                      )
                    } else if (info.phase === 'session') {
                      setProgressPercent(13)
                      setStatusLabel(
                        isEn ? 'Initializing AI session…' : 'Menyiapkan sesi ONNX AI…',
                      )
                    } else if (info.phase === 'inference') {
                      const pct = Math.round(
                        frameSpanStart +
                          (info.percent / 100) * Math.max(1, frameSpanEnd - frameSpanStart),
                      )
                      setProgressPercent(pct)
                      setStatusLabel(
                        `Frame 1/${frameNames.length} · ${formatAiBackendLabel(info.backend ?? 'wasm-mt')}`,
                      )
                    }
                  }
                : undefined,
          })
          decoded = null

          if (idx === 0) {
            void refreshAiCacheStatus()
          }

          if (
            cancelledRef.current ||
            abortController.signal.aborted ||
            !isMountedRef.current ||
            activeRunIdRef.current !== runId
          ) {
            aiResult = null
            return
          }

          const frameBackend = aiResult.backend
          lastBackend = frameBackend
          if (firstFromCache === undefined) {
            firstFromCache = aiResult.fromCache
          }

          const outPngBytes = await encodeRgbaToPngBytes(aiResult.rgba, dstW, dstH)
          aiResult = null
          const outName = `ai_out_${String(idx + 1).padStart(4, '0')}.png`
          await ffmpeg.writeFile(outName, outPngBytes)
          tempAiFiles.add(outName)

          setProgressPercent(frameSpanEnd)
          setStatusLabel(
            `Frame ${idx + 1}/${frameNames.length} · ${formatAiBackendLabel(frameBackend)}`,
          )
        }

        if (
          cancelledRef.current ||
          abortController.signal.aborted ||
          !isMountedRef.current ||
          activeRunIdRef.current !== runId
        ) {
          return
        }

        setProgressPercent(86)
        setStatusLabel(
          isEn ? 'Encoding upscaled MP4 (H.264)…' : 'Menggabungkan MP4 H.264 hasil AI…',
        )

        const aiEnc = computeAdaptiveVideoEncodingParams(
          finalOutWidth,
          finalOutHeight,
          aiFps,
          settings.level,
          currentRuntime.mode,
        )

        const useTemporalSmoothing = settings.level === 'l3-ultra'
        const buildAiMuxArgs = (withTemporalSmoothing: boolean): string[] => {
          const args: string[] = [
            '-y',
            '-framerate',
            String(aiFps),
            '-i',
            'ai_out_%04d.png',
          ]
          if (!settings.muteAudio) {
            args.push('-i', inputPath, '-map', '0:v:0', '-map', '1:a?')
          } else {
            args.push('-map', '0:v:0')
          }
          if (withTemporalSmoothing) {
            args.push('-vf', 'hqdn3d=0.5:0.4:2.0:1.5')
          }
          args.push(
            '-c:v',
            'libx264',
            '-crf',
            String(aiEnc.crf),
            '-maxrate',
            aiEnc.maxrate,
            '-bufsize',
            aiEnc.bufsize,
            '-preset',
            aiEnc.preset,
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
          )
          if (settings.muteAudio) {
            args.push('-an')
          } else {
            args.push('-c:a', 'aac', '-b:a', spec.audioBitrate)
          }
          // The picture decides the length: -shortest would cut it when the audio ends earlier
          args.push(...STRIP_METADATA_ARGS, '-t', String(frameNames.length / aiFps))
          args.push(outputPath)
          return args
        }

        const muxProgress = ({ progress }: { progress: number }) => {
          if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) {
            return
          }
          if (!Number.isFinite(progress)) return
          setProgressPercent(Math.min(99, 86 + Math.round(progress * 13)))
        }
        ffmpeg.on('progress', muxProgress)
        let muxExit = 1
        try {
          muxExit = await ffmpeg.exec(withThreadBudget(buildAiMuxArgs(useTemporalSmoothing)))
          if (
            muxExit !== 0 &&
            useTemporalSmoothing &&
            !cancelledRef.current &&
            !abortController.signal.aborted &&
            isMountedRef.current &&
            activeRunIdRef.current === runId
          ) {
            await ffmpeg.deleteFile(outputPath).catch(() => {})
            setStatusLabel(
              isEn
                ? 'Retrying H.264 encode without temporal smoothing…'
                : 'Mengulang encode MP4 tanpa filter temporal…',
            )
            muxExit = await ffmpeg.exec(withThreadBudget(buildAiMuxArgs(false)))
          }
        } finally {
          ffmpeg.off('progress', muxProgress)
        }

        if (
          cancelledRef.current ||
          abortController.signal.aborted ||
          !isMountedRef.current ||
          activeRunIdRef.current !== runId
        ) {
          return
        }
        if (muxExit !== 0) {
          throw new Error(
            isEn
              ? `FFmpeg mux exited with code ${muxExit}. Try enabling Mute Audio.`
              : `FFmpeg gagal mengemas MP4 (kode ${muxExit}). Coba aktifkan Hapus Audio (Mute).`,
          )
        }

        setProgressPercent(100)
        setStatusLabel(isEn ? 'Preparing output MP4…' : 'Menyiapkan file MP4 hasil…')

        const rawOutput = await ffmpeg.readFile(outputPath)
        if (typeof rawOutput === 'string') {
          throw new Error(tr('Hasil FFmpeg tidak valid.', 'FFmpeg returned an invalid result.'))
        }
        if (
          !isMountedRef.current ||
          cancelledRef.current ||
          abortController.signal.aborted ||
          activeRunIdRef.current !== runId
        ) {
          return
        }

        const mp4Blob = new Blob([rawOutput as Uint8Array<ArrayBuffer>], { type: 'video/mp4' })
        const nextResultUrl = urlRegistryRef.current.create(mp4Blob)
        resultPreviewUrlRef.current = nextResultUrl

        const completedAt = Date.now()
        const safeName = sanitizeFilename(
          outputFileName,
          'mp4',
          {
            fallbackBase: defaultOutputStem(video.name, settings.level),
            includeTimestamp: autoTimestamp,
            timestampDate: new Date(completedAt),
          },
        )

        setResult({
          blob: mp4Blob,
          previewUrl: nextResultUrl,
          fileName: safeName,
          inputSize: video.size,
          outputSize: mp4Blob.size,
          inputWidth: video.width,
          inputHeight: video.height,
          outputWidth: finalOutWidth ?? targetEstimate?.targetWidth ?? null,
          outputHeight: finalOutHeight ?? targetEstimate?.targetHeight ?? null,
          level: settings.level,
          elapsedMs: Math.round(performance.now() - startTime),
          threadingMode: currentRuntime.mode,
          aiBackend: formatAiBackendLabel(lastBackend),
          processedFrames: frameNames.length,
          fromCache: firstFromCache,
          completedAt,
        })
        return
      }

      // Level 1: Fast DSP direct FFmpeg WASM filter chain
      let target = targetEstimate
      let sourceSize = { width: video.width, height: video.height }
      if (!target) {
        // The browser cannot show this codec, so only FFmpeg knows the size
        const probe = await probeVideo(ffmpeg, inputPath)
        if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) return
        sourceSize = probe
        target = computeSafeSrVideoTarget(probe.width, probe.height, settings.level, isPhone)
        updateVideoMetadata(probe.duration ?? 0, probe.width ?? 0, probe.height ?? 0)
      }
      if (!target) {
        throw new Error(
          tr(
            'Gambar di video ini tidak bisa dibaca. File mungkin rusak atau codec-nya tidak didukung.',
            'The picture in this video could not be read. The file may be damaged or its codec unsupported.',
          ),
        )
      }
      ffmpeg.on('progress', handleDspProgress)
      const filterChain = buildSrVideoFilterChain(settings.level, target)
      const encoding = computeAdaptiveVideoEncodingParams(
        target.targetWidth,
        target.targetHeight,
        null,
        settings.level,
        currentRuntime.mode,
      )

      const buildL1Args = (vf: string): string[] => {
        const nextArgs: string[] = [
          '-y',
          '-i',
          inputPath,
          '-vf',
          vf,
          '-c:v',
          'libx264',
          '-crf',
          String(encoding.crf),
          '-maxrate',
          encoding.maxrate,
          '-bufsize',
          encoding.bufsize,
          '-preset',
          encoding.preset,
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          ...STRIP_METADATA_ARGS,
        ]
        if (settings.muteAudio) {
          nextArgs.push('-an')
        } else {
          nextArgs.push('-c:a', 'aac', '-b:a', spec.audioBitrate)
        }
        nextArgs.push(outputPath)
        return nextArgs
      }

      setStatusLabel(
        isEn
          ? `Running ${spec.badge}: ${spec.nameEn}…`
          : `Menjalankan ${spec.badge}: ${spec.name}…`,
      )
      let exitCode = await ffmpeg.exec(withThreadBudget(buildL1Args(filterChain)))

      if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) {
        return
      }

      if (exitCode !== 0) {
        await ffmpeg.deleteFile(outputPath).catch(() => {})
        const fallbackFilterChain = buildSrVideoFallbackFilterChain(settings.level, target)
        setStatusLabel(
          isEn
            ? `Retrying ${spec.badge} with compatibility filter…`
            : `Mengulang ${spec.badge} dengan filter kompatibilitas…`,
        )
        exitCode = await ffmpeg.exec(withThreadBudget(buildL1Args(fallbackFilterChain)))
      }

      if (cancelledRef.current || !isMountedRef.current || activeRunIdRef.current !== runId) {
        return
      }

      if (exitCode !== 0) {
        throw new Error(
          isEn
            ? `FFmpeg exited with code ${exitCode}. The device may be out of memory or the codec unsupported. Try Remove Audio or a shorter clip.`
            : `FFmpeg berhenti dengan kode ${exitCode}. Memori perangkat mungkin habis atau codec tidak didukung. Coba aktifkan Hapus Audio atau pakai klip yang lebih pendek.`,
        )
      }

      setProgressPercent(100)
      setStatusLabel(isEn ? 'Preparing output MP4…' : 'Menyiapkan file MP4 hasil…')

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

      const completedAt = Date.now()
      const safeName = sanitizeFilename(
        outputFileName,
        'mp4',
        {
          fallbackBase: defaultOutputStem(video.name, settings.level),
          includeTimestamp: autoTimestamp,
          timestampDate: new Date(completedAt),
        },
      )

      setResult({
        blob: mp4Blob,
        previewUrl: nextResultUrl,
        fileName: safeName,
        inputSize: video.size,
        outputSize: mp4Blob.size,
        inputWidth: sourceSize.width,
        inputHeight: sourceSize.height,
        outputWidth: target.targetWidth,
        outputHeight: target.targetHeight,
        level: settings.level,
        elapsedMs: Math.round(performance.now() - startTime),
        threadingMode: currentRuntime.mode,
        completedAt,
      })
    } catch (err) {
      if (
        err instanceof AiSrAbortedError ||
        (err instanceof Error && err.name === 'AbortError') ||
        abortController.signal.aborted ||
        cancelledRef.current ||
        activeRunIdRef.current !== runId
      ) {
        return
      }
      // A crashed or out-of-memory engine cannot be trusted with the next video
      if (ffmpeg) terminateFfmpegInstance()
      if (isMountedRef.current) {
        if (ffmpeg) setEngineState('idle')
        setProgressPercent(0)
        setError(
          err instanceof Error && err.message
            ? err.message
            : tr('Terjadi kesalahan saat memproses video.', 'Something went wrong while processing the video.'),
        )
      }
    } finally {
      const isCurrentRun = activeRunIdRef.current === runId
      if (isCurrentRun) {
        if (aiAbortRef.current === abortController) {
          aiAbortRef.current = null
        }
        isProcessingRef.current = false
      }
      if (ffmpeg) {
        ffmpeg.off('progress', handleDspProgress)
      }
      if (ffmpeg?.loaded && !cancelledRef.current && isCurrentRun) {
        await ffmpeg.deleteFile(inputPath).catch(() => {})
        await ffmpeg.deleteFile(outputPath).catch(() => {})
        for (const tempName of tempAiFiles) {
          await ffmpeg.deleteFile(tempName).catch(() => {})
        }
        const remainingEntries = await ffmpeg.listDir('/').catch(() => [])
        for (const entry of remainingEntries) {
          if (!entry.isDir && /^(?:ai_in_|ai_out_)\d+\.png$/i.test(entry.name)) {
            await ffmpeg.deleteFile(entry.name).catch(() => {})
          }
        }
      }
      if (isMountedRef.current && isCurrentRun) {
        setIsProcessing(false)
        setStatusLabel('')
      }
    }
  }, [
    aiGuardrail,
    autoTimestamp,
    ensureEngineReady,
    isPhone,
    outputFileName,
    refreshAiCacheStatus,
    settings.aiFps,
    settings.level,
    settings.muteAudio,
    targetEstimate,
    updateVideoMetadata,
    video,
  ])

  const downloadResult = useCallback(() => {
    if (!result) return
    const fallbackBase = video
      ? defaultOutputStem(video.name, result.level)
      : extractBaseName(result.fileName, 'mp4') || 'video-sr'
    // After a level change the suggested name already describes the next run, not this result
    const isNextRunName = video && outputFileName === defaultOutputName(video.name, settings.level)
    const safeName = sanitizeFilename(
      (isNextRunName ? fallbackBase : outputFileName) || extractBaseName(result.fileName, 'mp4'),
      'mp4',
      {
        fallbackBase,
        includeTimestamp: autoTimestamp,
        timestampDate: new Date(result.completedAt),
      },
    )
    downloadGenericBlob(result.blob, safeName)
  }, [autoTimestamp, outputFileName, result, settings.level, video])

  const showSoftWarning = Boolean(
    video &&
      VIDEO_SR_LEVELS[settings.level].engineKind === 'dsp' &&
      (video.size > (isPhone ? SR_VIDEO_SOFT_BYTES_MOBILE : SR_VIDEO_SOFT_BYTES_DESKTOP) ||
        (video.duration !== null &&
          video.duration >
            (isPhone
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
    isPhone,
    showSoftWarning,
    aiGuardrail,
    estimatedAiFrames,
    aiCacheStatus,
    clearAiCache,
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

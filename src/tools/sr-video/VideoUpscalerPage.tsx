import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { Dropzone } from '../../components/ui/Dropzone'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import {
  extractBaseName,
  sanitizeFilename,
  sanitizeFilenameBase,
} from '../../core/filename'
import { formatBytes } from '../../core/format'
import { useAutoTimestamp, useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import { JunSrSubNav } from '../junsr/JunSrSubNav'
import { useVideoUpscaler } from './hooks/useVideoUpscaler'
import { VIDEO_AI_FPS_OPTIONS, VIDEO_SR_LEVELS, type VideoSrLevelId } from './types'

const LEVEL_ORDER: readonly VideoSrLevelId[] = ['l1-fast', 'l2-balanced', 'l3-ultra']

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—'
  const rounded = Math.round(seconds)
  const mins = Math.floor(rounded / 60)
  const secs = rounded % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export default function VideoUpscalerPage() {
  const { locale, pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const {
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
    hasStaleResult,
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
  } = useVideoUpscaler()

  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)
  const [mobileCompareTab, setMobileCompareTab] = useState<'after' | 'before'>('after')
  const [isSyncedPlaying, setIsSyncedPlaying] = useState(false)
  const [clearingCache, setClearingCache] = useState(false)
  const beforeVideoRef = useRef<HTMLVideoElement>(null)
  const afterVideoRef = useRef<HTMLVideoElement>(null)

  const wakeLockActive = useWakeLock(isProcessing)

  useEffect(() => {
    document.title =
      locale === 'en'
        ? 'Video Upscaler (3-Level AI & FFmpeg) — JunSR | JunTools'
        : 'Video Upscaler (3-Level AI & FFmpeg) — JunSR | JunTools'
  }, [locale])

  const activeLevelSpec = VIDEO_SR_LEVELS[settings.level]
  const levelTag =
    settings.level === 'l1-fast' ? 'L1' : settings.level === 'l2-balanced' ? 'L2-AI' : 'L3-AI'
  const fallbackBase = video
    ? sanitizeFilenameBase(`${extractBaseName(video.name) || 'video'}-sr-${levelTag}`, {
        fallbackBase: 'video-sr',
      })
    : 'video-sr'
  const normalizedOutputBase = outputFileName.replace(/\.mp4$/i, '')
  const liveShareFileName = sanitizeFilename(
    normalizedOutputBase || (result ? extractBaseName(result.fileName, 'mp4') : ''),
    'mp4',
    {
      fallbackBase,
      includeTimestamp: autoTimestamp,
      timestampDate: result ? new Date(result.completedAt) : undefined,
    },
  )
  const isMultiThread = runtimeInfo.mode === 'multi-thread'
  const canDownloadMobile = Boolean(result && !isProcessing && !hasStaleResult)
  const hasAnyCachedModel = Boolean(
    aiCacheStatus['espcn-x3'] || aiCacheStatus['realesr-general-x4v3'],
  )
  const maxAiFrames =
    (isPhone ? activeLevelSpec.aiMaxFramesMobile : activeLevelSpec.aiMaxFramesDesktop) ??
    120

  const handleClearCache = async () => {
    if (clearingCache || isProcessing) return
    setClearingCache(true)
    try {
      await clearAiCache()
    } finally {
      setClearingCache(false)
    }
  }

  const handleStartUpscale = () => {
    setIsSyncedPlaying(false)
    setMobileCompareTab('after')
    void upscaleVideo()
  }

  const toggleSyncPlay = async () => {
    const beforeEl = beforeVideoRef.current
    const afterEl = afterVideoRef.current
    if (!beforeEl || !afterEl) return

    if (isSyncedPlaying) {
      beforeEl.pause()
      afterEl.pause()
      setIsSyncedPlaying(false)
      return
    }

    try {
      const targetTime = afterEl.currentTime || 0
      beforeEl.currentTime = targetTime
      await Promise.all([beforeEl.play(), afterEl.play()])
      setIsSyncedPlaying(true)
    } catch {
      setIsSyncedPlaying(false)
    }
  }

  return (
    <div className={`space-y-6 ${video ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunSR"
        categoryLabel={pick('Super Resolution Video · AI & FFmpeg', 'Video Super Resolution · AI & FFmpeg')}
        title="Video Upscaler"
        description={pick(
          'Perbesar resolusi video MP4, MOV, WebM, & MKV hingga 1440p langsung di browser memakai Fast DSP FFmpeg WASM atau inferensi AI ONNX per-frame.',
          'Upscale MP4, MOV, WebM & MKV clips directly in your browser using Fast DSP FFmpeg WASM or per-frame client-side ONNX AI inference.',
        )}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5">
            <JunSrSubNav />
            <div
              data-testid="sr-ffmpeg-engine-status"
              title={
                runtimeInfo.fallbackReason ??
                pick('SharedArrayBuffer aktif (COOP/COEP)', 'SharedArrayBuffer active (COOP/COEP)')
              }
              className="inline-flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#111216] px-2.5 py-1.5 font-mono text-[11px]"
            >
              {engineState === 'loading' && (
                <>
                  <Loader2
                    className="h-3 w-3 animate-spin text-[#38BDF8]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="text-[#A1A1AA]">
                    {pick('Memuat FFmpeg', 'Loading FFmpeg')}{' '}
                    {isMultiThread ? 'Multi-Thread' : 'WASM'}…
                  </span>
                </>
              )}
              {engineState === 'ready' && (
                <>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isMultiThread ? 'bg-[#38BDF8]' : 'bg-emerald-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-[#A1A1AA]">
                    {isMultiThread
                      ? 'FFmpeg Multi-Thread'
                      : pick('FFmpeg Single-Thread (fallback)', 'FFmpeg Single-Thread (fallback)')}
                  </span>
                </>
              )}
              {engineState === 'idle' && (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" aria-hidden="true" />
                  <span className="text-[#71717A]">
                    {pick('FFmpeg siap dimuat', 'FFmpeg ready to load')}
                  </span>
                </>
              )}
              {engineState === 'error' && (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-red-400" aria-hidden="true" />
                  <span className="text-red-400">
                    {pick('Gagal memuat engine', 'Engine load failed')}
                  </span>
                  <button
                    type="button"
                    onClick={() => void ensureEngineReady()}
                    className="inline-flex min-h-[44px] items-center px-1.5 text-[#F4F4F5] underline hover:text-white sm:min-h-0 sm:px-0"
                  >
                    {pick('Coba lagi', 'Retry')}
                  </button>
                </>
              )}
            </div>
          </div>
        }
      />

      {(error || engineError) && (
        <div
          role="alert"
          data-testid="sr-video-error-banner"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error || engineError}</span>
        </div>
      )}

      {!video ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="sr-video-dropzone"
            multiple={false}
            onFilesSelected={loadFile}
            accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.webm,.mkv"
            title={pick(
              'Tarik 1 file video MP4, MOV, WebM, atau MKV ke sini, atau pilih dari perangkat',
              'Drop 1 MP4, MOV, WebM, or MKV video here, or browse from device',
            )}
            subtitle={pick(
              `Batas aman: maks ${isPhone ? '40 MB (mobile)' : '120 MB (desktop)'} · Output MP4 (H.264)`,
              `Safe limit: max ${isPhone ? '40 MB (mobile)' : '120 MB (desktop)'} · Output MP4 (H.264)`,
            )}
            ariaLabel={pick('Pilih satu file video untuk di-upscale', 'Choose one video file to upscale')}
          />

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {LEVEL_ORDER.map((id) => {
              const spec = VIDEO_SR_LEVELS[id]
              const isCached = spec.modelId ? aiCacheStatus[spec.modelId] : false
              return (
                <div key={id} className="surface-panel rounded-lg p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#38BDF8]">
                      {spec.engineKind === 'ai' && (
                        <Sparkles className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      {spec.badge}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="rounded border border-white/[0.08] bg-[#17191F] px-1.5 py-0.5 font-mono text-[9px] text-[#A1A1AA]">
                        {spec.engineBadge}
                      </span>
                      {isCached && (
                        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] text-emerald-400">
                          {pick('Tersimpan', 'Cached')}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-[#F4F4F5]">
                    {pick(spec.name, spec.nameEn)}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-[#71717A]">{spec.algorithm}</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#A1A1AA]">
                    {pick(spec.description, spec.descriptionEn)}
                  </p>
                </div>
              )
            })}
          </div>

          {hasAnyCachedModel && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#111216] px-3.5 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
                <Database className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {pick(
                    'Model AI tersimpan offline di cache browser',
                    'AI models cached locally for offline reuse',
                  )}
                </span>
              </span>
              <button
                type="button"
                id="sr-video-clear-cache-landing-btn"
                disabled={clearingCache}
                onClick={handleClearCache}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded border border-white/[0.08] bg-[#17191F] px-3 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[30px]"
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                <span>{pick('Hapus Cache AI', 'Clear AI Cache')}</span>
              </button>
            </div>
          )}

          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {aiGuardrail && (
            <div
              role="alert"
              data-testid="sr-video-ai-guardrail"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/35 bg-[#111216] px-3.5 py-3 text-xs"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-medium text-[#F4F4F5]">
                  {pick('Batas Aman Model AI Video', 'AI Video Safety Guardrail')}
                </p>
                <p className="text-[#A1A1AA]">{pick(aiGuardrail.messageId, aiGuardrail.messageEn)}</p>
              </div>
            </div>
          )}

          {showSoftWarning && (
            <div
              role="alert"
              data-testid="sr-video-soft-warning"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-[#111216] px-3.5 py-3 text-xs"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-medium text-[#F4F4F5]">
                  {pick(
                    `Klip berdurasi/ukuran cukup berat (${formatBytes(video.size)}${video.duration !== null ? ` · ${formatDuration(video.duration)}` : ''})`,
                    `Heavy clip size/duration (${formatBytes(video.size)}${video.duration !== null ? ` · ${formatDuration(video.duration)}` : ''})`,
                  )}
                </p>
                <p className="text-[#A1A1AA]">
                  {pick(
                    `Pemrosesan Super Resolution video di browser (${runtimeInfo.mode}) menguras CPU & memori. Disarankan klip singkat agar proses cepat & stabil.`,
                    `In-browser video super resolution (${runtimeInfo.mode}) uses heavy CPU & memory. Short clips keep execution fast and stable.`,
                  )}
                </p>
              </div>
            </div>
          )}

          {targetEstimate?.alreadyAtCap && (
            <div
              role="status"
              data-testid="sr-video-cap-notice"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-[#111216] px-3.5 py-3 text-xs"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <p className="text-[#A1A1AA]">
                {(targetEstimate.targetWidth < (video.width ?? 0) - 1 ||
                  targetEstimate.targetHeight < (video.height ?? 0) - 1) && (
                  <span className="mb-1 block font-medium text-[#F4F4F5]">
                    {pick(
                      `Hasilnya akan lebih kecil dari aslinya: ${targetEstimate.targetWidth}×${targetEstimate.targetHeight}.`,
                      `The result will be smaller than the original: ${targetEstimate.targetWidth}×${targetEstimate.targetHeight}.`,
                    )}
                  </span>
                )}
                {pick('Resolusi sumber ', 'Source resolution ')}({video.width}×{video.height}){' '}
                {pick('sudah menyamai atau melewati batas aman ', 'already meets or exceeds the safe limit of ')}{' '}
                <span className="text-[#F4F4F5]">{activeLevelSpec.badge}</span> ({targetEstimate.capWidth}×
                {targetEstimate.capHeight}).
              </p>
            </div>
          )}

          {isProcessing && (
            <div className="surface-panel rounded-lg p-4">
              <ProgressBar
                current={progressPercent}
                total={100}
                label={statusLabel || pick('Memproses Super Resolution video…', 'Processing video Super Resolution…')}
                sublabel={`${video.name} · ${pick(activeLevelSpec.name, activeLevelSpec.nameEn)}${
                  settings.muteAudio ? pick(' · Tanpa Audio', ' · Muted') : ''
                }`}
                indeterminate={progressPercent === 0}
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px] lg:items-start">
            {/* Left ~70%: Before/After Result or Source Player */}
            <div className="min-w-0 space-y-4">
              {result ? (
                <div className="space-y-4">
                  <div
                    data-testid="sr-video-result-banner"
                    className="surface-panel animate-enter-up rounded-lg border-white/[0.14] p-4"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                            <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          </span>
                          <p className="text-sm font-medium text-[#F4F4F5]">
                            {pick(
                              `Upscale selesai (${(result.elapsedMs / 1000).toFixed(1)} dtk · ${result.threadingMode})`,
                              `Upscale complete (${(result.elapsedMs / 1000).toFixed(1)} s · ${result.threadingMode})`,
                            )}
                          </p>
                          {result.aiBackend && (
                            <span
                              data-testid="sr-video-ai-backend-badge"
                              className="rounded border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#38BDF8]"
                            >
                              {result.aiBackend}
                              {result.processedFrames ? ` · ${result.processedFrames} frames` : ''}
                            </span>
                          )}
                          <CompletedTimestampBadge timestamp={result.completedAt} />
                        </div>
                        <p className="pl-7 font-mono text-xs tabular-nums text-[#A1A1AA]">
                          {result.inputWidth && result.inputHeight
                            ? `${result.inputWidth}×${result.inputHeight}`
                            : pick('Asli', 'Original')}{' '}
                          →{' '}
                          <span className="font-medium text-[#F4F4F5]">
                            {result.outputWidth && result.outputHeight
                              ? `${result.outputWidth}×${result.outputHeight}`
                              : pick(
                                  VIDEO_SR_LEVELS[result.level].name,
                                  VIDEO_SR_LEVELS[result.level].nameEn,
                                )}
                          </span>{' '}
                          · {formatBytes(result.outputSize)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          id="sr-video-download-btn"
                          onClick={downloadResult}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px] sm:flex-none"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>{pick('Unduh MP4', 'Download MP4')}</span>
                        </button>
                        <ShareFileButton
                          id="sr-video-share-btn"
                          blob={result.blob}
                          fileName={liveShareFileName}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Before / After Synchronized Video Comparison */}
                  <div
                    data-testid="sr-video-before-after"
                    className="surface-panel overflow-hidden rounded-lg"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-[#F4F4F5]">
                          {pick('Perbandingan Before / After', 'Before / After Comparison')}
                        </span>
                        <div className="inline-flex items-center rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5 md:hidden">
                          <button
                            type="button"
                            onClick={() => setMobileCompareTab('after')}
                            className={`min-h-[44px] min-w-[44px] rounded px-3 text-xs font-medium ${
                              mobileCompareTab === 'after'
                                ? 'bg-[#17191F] text-[#38BDF8]'
                                : 'text-[#71717A]'
                            }`}
                          >
                            After
                          </button>
                          <button
                            type="button"
                            onClick={() => setMobileCompareTab('before')}
                            className={`min-h-[44px] min-w-[44px] rounded px-3 text-xs font-medium ${
                              mobileCompareTab === 'before'
                                ? 'bg-[#17191F] text-[#F4F4F5]'
                                : 'text-[#71717A]'
                            }`}
                          >
                            Before
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        id="sr-video-sync-play-btn"
                        onClick={() => void toggleSyncPlay()}
                        className="hidden min-h-[32px] items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-[#38BDF8]/50 md:inline-flex"
                      >
                        {isSyncedPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.75} aria-hidden="true" />
                            <span>{pick('Jeda Sinkron', 'Sync Pause')}</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.75} aria-hidden="true" />
                            <span>{pick('Putar Sinkron', 'Sync Play')}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2">
                      <figure
                        className={`space-y-1.5 ${
                          mobileCompareTab === 'before' ? 'block' : 'hidden md:block'
                        }`}
                      >
                        <div
                          data-theme-preserve="dark"
                          className="overflow-hidden rounded-md border border-white/[0.06] bg-black"
                        >
                          <video
                            ref={beforeVideoRef}
                            src={video.previewUrl}
                            controls
                            muted
                            playsInline
                            preload="metadata"
                            className="mx-auto max-h-[300px] w-full object-contain"
                          />
                        </div>
                        <figcaption className="flex items-center justify-between font-mono text-[11px] text-[#A1A1AA]">
                          <span>{pick('Before (Asli)', 'Before (Original)')}</span>
                          <span className="text-[#71717A]">
                            {video.width && video.height ? `${video.width}×${video.height}` : '—'} ·{' '}
                            {formatBytes(video.size)}
                          </span>
                        </figcaption>
                      </figure>

                      <figure
                        className={`space-y-1.5 ${
                          mobileCompareTab === 'after' ? 'block' : 'hidden md:block'
                        }`}
                      >
                        <div
                          data-theme-preserve="dark"
                          className="overflow-hidden rounded-md border border-[#38BDF8]/30 bg-black"
                        >
                          <video
                            ref={afterVideoRef}
                            src={result.previewUrl}
                            controls
                            playsInline
                            preload="metadata"
                            onEnded={() => setIsSyncedPlaying(false)}
                            className="mx-auto max-h-[300px] w-full object-contain"
                          />
                        </div>
                        <figcaption className="flex items-center justify-between font-mono text-[11px] text-[#38BDF8]">
                          <span>After ({VIDEO_SR_LEVELS[result.level].badge})</span>
                          <span>
                            {result.outputWidth && result.outputHeight
                              ? `${result.outputWidth}×${result.outputHeight}`
                              : 'MP4'}{' '}
                            · {formatBytes(result.outputSize)}
                          </span>
                        </figcaption>
                      </figure>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  data-testid="sr-video-source-card"
                  className="surface-panel animate-enter-up overflow-hidden rounded-lg"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F4F4F5]" title={video.name}>
                        {video.name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-xs tabular-nums text-[#A1A1AA]">
                        <span>{video.formatLabel}</span>
                        <span>·</span>
                        <span>{formatBytes(video.size)}</span>
                        {video.width && video.height && (
                          <>
                            <span>·</span>
                            <span>
                              {video.width}×{video.height}
                            </span>
                          </>
                        )}
                        {video.duration !== null && (
                          <>
                            <span>·</span>
                            <span>{formatDuration(video.duration)}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      id="sr-video-change-btn"
                      disabled={isProcessing}
                      onClick={reset}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[34px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>{pick('Ganti Video', 'Change Video')}</span>
                    </button>
                  </div>

                  <div data-theme-preserve="dark" className="bg-[#0A0A0C] p-3">
                    <video
                      src={video.previewUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={(e) => {
                        const el = e.currentTarget
                        updateVideoMetadata(el.duration, el.videoWidth, el.videoHeight)
                      }}
                      className="mx-auto max-h-[360px] w-full rounded bg-black object-contain"
                    />
                  </div>
                </div>
              )}

              {result && (
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#111216] px-4 py-2.5 text-xs text-[#A1A1AA]">
                  <span className="truncate font-mono text-[11px]">
                    {pick('Sumber', 'Source')}: {video.name}
                  </span>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={reset}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 font-medium text-[#F4F4F5] hover:text-[#38BDF8] sm:min-h-[28px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Ganti Video', 'Change Video')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right ~30%: Sticky 3-Level Inspector */}
            <aside
              aria-label={pick('Pengaturan Super Resolution Video', 'Video Super Resolution Settings')}
              className="w-full lg:sticky lg:top-[72px]"
            >
              <div className="surface-panel overflow-hidden rounded-lg">
                <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
                  <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
                    {pick('Pipeline Video SR', 'Video SR Pipeline')}
                  </h2>
                  <span className="font-mono text-[11px] text-[#38BDF8]">
                    {activeLevelSpec.badge}
                  </span>
                </div>

                <button
                  type="button"
                  id="sr-video-mobile-settings-toggle"
                  aria-expanded={mobileSettingsOpen}
                  onClick={() => setMobileSettingsOpen((prev) => !prev)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left lg:hidden"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SlidersHorizontal
                      className="h-4 w-4 shrink-0 text-[#A1A1AA]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F4F4F5]">
                        {pick('Pengaturan Video SR', 'Video SR Settings')}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[#71717A]">
                        {pick(activeLevelSpec.name, activeLevelSpec.nameEn)}
                        {activeLevelSpec.engineKind === 'ai' ? ` · ${settings.aiFps}fps` : ''}
                        {settings.muteAudio ? ' · Mute' : ''}
                      </p>
                    </div>
                  </div>
                  {mobileSettingsOpen ? (
                    <ChevronUp className="h-4 w-4 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </button>

                <div
                  className={`${
                    mobileSettingsOpen ? 'block border-t border-white/[0.08]' : 'hidden'
                  } space-y-4 p-4 lg:block lg:border-t-0`}
                >
                  {targetEstimate && (
                    <div
                      data-testid="sr-video-dimension-estimate"
                      className="rounded-md border border-white/[0.06] bg-[#0A0A0C] p-3 font-mono text-xs"
                    >
                      <div className="flex items-center justify-between text-[10px] text-[#71717A]">
                        <span>{pick('ESTIMASI DIMENSI', 'DIMENSION ESTIMATE')}</span>
                        <span>CRF {activeLevelSpec.crf}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-[#F4F4F5]">
                        {video.width}×{video.height} → {targetEstimate.targetWidth}×
                        {targetEstimate.targetHeight}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#71717A]">
                        {pick('Batas aman', 'Safe ceiling')}: {targetEstimate.capWidth}×
                        {targetEstimate.capHeight} (H.264 yuv420p)
                      </p>
                    </div>
                  )}

                  {/* 3 Level Cards */}
                  <fieldset disabled={isProcessing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">
                      {pick('Level Super Resolution Nyata', 'Real Super Resolution Levels')}
                    </legend>
                    <div className="space-y-2">
                      {LEVEL_ORDER.map((id) => {
                        const spec = VIDEO_SR_LEVELS[id]
                        const active = settings.level === id
                        const isCached = spec.modelId ? aiCacheStatus[spec.modelId] : false
                        return (
                          <button
                            key={id}
                            type="button"
                            id={`sr-video-level-${id}`}
                            data-testid={`sr-video-level-${id}`}
                            aria-pressed={active}
                            onClick={() => updateSettings({ level: id })}
                            className={`flex min-h-[48px] w-full items-start justify-between gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors ${
                              active
                                ? 'border-[#38BDF8]/50 bg-[#17191F]'
                                : 'border-white/[0.06] bg-[#0A0A0C] hover:border-white/[0.14]'
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`font-mono text-[10px] uppercase ${
                                    active ? 'text-[#38BDF8]' : 'text-[#71717A]'
                                  }`}
                                >
                                  {spec.badge}
                                </span>
                                <span
                                  className={`text-xs font-semibold ${
                                    active ? 'text-[#F4F4F5]' : 'text-[#A1A1AA]'
                                  }`}
                                >
                                  {pick(spec.name, spec.nameEn)}
                                </span>
                                <span className="rounded border border-white/[0.08] bg-[#111216] px-1.5 py-0.5 font-mono text-[9px] text-[#A1A1AA]">
                                  {spec.engineBadge}
                                </span>
                                {isCached && (
                                  <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] text-emerald-400">
                                    {pick('Cache', 'Cached')}
                                  </span>
                                )}
                              </div>
                              <p className="font-mono text-[10px] text-[#71717A]">
                                {spec.algorithm}
                              </p>
                              <p className="text-[11px] leading-snug text-[#A1A1AA]">
                                {pick(spec.description, spec.descriptionEn)}
                              </p>
                            </div>
                            <span
                              aria-hidden="true"
                              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                                active ? 'bg-[#38BDF8]' : 'border border-white/[0.16]'
                              }`}
                            />
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>

                  {/* AI Sampling FPS selector when L2/L3 AI active */}
                  {activeLevelSpec.engineKind === 'ai' && (
                    <fieldset disabled={isProcessing} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <legend className="text-[11px] font-medium text-[#A1A1AA]">
                          {pick('Sampling Frame AI (FPS)', 'AI Frame Sampling (FPS)')}
                        </legend>
                        <span className="font-mono text-[10px] text-[#71717A]">
                          {estimatedAiFrames !== null
                            ? `~${estimatedAiFrames}/${maxAiFrames} frames`
                            : `${pick('Maks', 'Max')} ${maxAiFrames} frames`}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                        {VIDEO_AI_FPS_OPTIONS.map((fpsVal) => {
                          const active = settings.aiFps === fpsVal
                          return (
                            <button
                              key={fpsVal}
                              type="button"
                              id={`sr-video-ai-fps-${fpsVal}`}
                              aria-pressed={active}
                              onClick={() => updateSettings({ aiFps: fpsVal })}
                              className={`min-h-[44px] rounded font-mono text-xs font-medium transition-colors sm:min-h-[32px] ${
                                active
                                  ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                                  : 'text-[#71717A] hover:text-[#A1A1AA]'
                              }`}
                            >
                              {fpsVal}
                            </button>
                          )
                        })}
                      </div>
                    </fieldset>
                  )}

                  {hasAnyCachedModel && (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#0A0A0C] px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-[#A1A1AA]">
                        <Database className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.5} aria-hidden="true" />
                        <span>{pick('Model AI di Cache Lokal', 'AI Models Cached')}</span>
                      </span>
                      <button
                        type="button"
                        id="sr-video-clear-cache-btn"
                        disabled={isProcessing || clearingCache}
                        onClick={handleClearCache}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded px-2 text-[11px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[28px]"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                        <span>{pick('Hapus Cache', 'Clear')}</span>
                      </button>
                    </div>
                  )}

                  {/* Mute Audio Toggle */}
                  <button
                    type="button"
                    id="sr-video-mute-toggle"
                    role="switch"
                    aria-checked={settings.muteAudio}
                    disabled={isProcessing}
                    onClick={() => updateSettings({ muteAudio: !settings.muteAudio })}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left transition-colors ${
                      settings.muteAudio
                        ? 'border-white/[0.16] bg-[#17191F]'
                        : 'border-white/[0.06] bg-[#0A0A0C] hover:border-white/[0.12]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {settings.muteAudio ? (
                        <VolumeX className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-4 w-4 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
                      )}
                      <div>
                        <p className="text-xs font-medium text-[#F4F4F5]">
                          {pick('Hapus Audio (Mute)', 'Remove Audio (Mute)')}
                        </p>
                        <p className="font-mono text-[10px] text-[#71717A]">
                          {pick('Lebih cepat & hemat memori', 'Faster & uses less RAM')}
                        </p>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                        settings.muteAudio ? 'bg-[#38BDF8]' : 'bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`h-4 w-4 rounded-full bg-[#0A0A0C] transition-transform ${
                          settings.muteAudio ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>

                  {/* Output Filename */}
                  <FilenameInput
                    id="sr-video-filename-input"
                    testId="sr-video-filename-input"
                    value={normalizedOutputBase}
                    onChange={setOutputFileName}
                    extension="mp4"
                    fallbackBase={fallbackBase}
                    timestampDate={result ? new Date(result.completedAt) : undefined}
                    disabled={isProcessing}
                  />
                </div>

                {/* Desktop CTA */}
                <div className="hidden space-y-2 border-t border-white/[0.08] p-4 md:block">
                  <button
                    type="button"
                    id="sr-video-start-btn"
                    data-testid="sr-video-start-btn"
                    disabled={isProcessing || Boolean(aiGuardrail)}
                    onClick={handleStartUpscale}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A]"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        <span>
                          {pick(
                            `Memproses (${progressPercent}%)…`,
                            `Processing (${progressPercent}%)…`,
                          )}
                        </span>
                      </>
                    ) : (
                      <>
                        <Film className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Upscale Video ({activeLevelSpec.badge})</span>
                      </>
                    )}
                  </button>

                  {isProcessing && (
                    <button
                      type="button"
                      id="sr-video-cancel-btn"
                      onClick={cancelProcessing}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[36px]"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>{pick('Batalkan', 'Cancel')}</span>
                    </button>
                  )}
                </div>
              </div>
            </aside>
          </div>

          <StickyMobileBar
            summary={
              targetEstimate
                ? `${targetEstimate.targetWidth}×${targetEstimate.targetHeight}`
                : formatBytes(video.size)
            }
            subsummary={
              canDownloadMobile && result
                ? `${pick('Selesai', 'Done')} · ${formatBytes(result.outputSize)}`
                : pick(activeLevelSpec.name, activeLevelSpec.nameEn)
            }
            actionLabel={
              canDownloadMobile ? pick('Unduh MP4', 'Download MP4') : `Upscale ${activeLevelSpec.badge}`
            }
            onAction={canDownloadMobile ? downloadResult : handleStartUpscale}
            disabled={Boolean(aiGuardrail) && !canDownloadMobile}
            isLoading={isProcessing}
            loadingLabel={`${progressPercent}%`}
            onCancel={isProcessing ? cancelProcessing : undefined}
          />
        </div>
      )}
    </div>
  )
}

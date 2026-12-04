import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { Dropzone } from '../../components/ui/Dropzone'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { sanitizeFileNameWithExt } from '../../core/download'
import { formatBytes } from '../../core/format'
import { useWakeLock } from '../../core/useWakeLock'
import { JunSrSubNav } from '../junsr/JunSrSubNav'
import { useVideoUpscaler } from './hooks/useVideoUpscaler'
import { VIDEO_SR_LEVELS, type VideoSrLevelId } from './types'

const LEVEL_ORDER: readonly VideoSrLevelId[] = ['l1-fast', 'l2-balanced', 'l3-ultra']

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—'
  const rounded = Math.round(seconds)
  const mins = Math.floor(rounded / 60)
  const secs = rounded % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export default function VideoUpscalerPage() {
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
  } = useVideoUpscaler()

  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)
  const [mobileCompareTab, setMobileCompareTab] = useState<'after' | 'before'>('after')
  const [isSyncedPlaying, setIsSyncedPlaying] = useState(false)
  const beforeVideoRef = useRef<HTMLVideoElement>(null)
  const afterVideoRef = useRef<HTMLVideoElement>(null)

  const wakeLockActive = useWakeLock(isProcessing)

  useEffect(() => {
    document.title = 'Video Upscaler (3-Level FFmpeg WASM) — JunSR | JunTools'
  }, [])

  const activeLevelSpec = VIDEO_SR_LEVELS[settings.level]
  const sanitizedPreview = sanitizeFileNameWithExt(outputFileName || 'video-sr', 'mp4')
  const isMultiThread = runtimeInfo.mode === 'multi-thread'
  const canDownloadMobile = Boolean(result && !isProcessing && !hasStaleResult)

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
        categoryLabel="Super Resolution Video · 3 Level FFmpeg"
        title="Video Upscaler"
        description="Perbesar resolusi video MP4, MOV, WebM, & MKV hingga 4K dengan 3 level filter nyata FFmpeg WebAssembly (hqdn3d, Lanczos, & CAS)."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5">
            <JunSrSubNav />
            <div
              data-testid="sr-ffmpeg-engine-status"
              title={runtimeInfo.fallbackReason ?? 'SharedArrayBuffer aktif (COOP/COEP)'}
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
                    Memuat FFmpeg {isMultiThread ? 'Multi-Thread' : 'WASM'}…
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
                    {isMultiThread ? 'FFmpeg Multi-Thread' : 'FFmpeg Single-Thread (fallback)'}
                  </span>
                </>
              )}
              {engineState === 'idle' && (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" aria-hidden="true" />
                  <span className="text-[#71717A]">FFmpeg siap dimuat</span>
                </>
              )}
              {engineState === 'error' && (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-red-400" aria-hidden="true" />
                  <span className="text-red-400">Gagal memuat engine</span>
                  <button
                    type="button"
                    onClick={() => void ensureEngineReady()}
                    className="inline-flex min-h-[44px] items-center px-1.5 text-[#F4F4F5] underline hover:text-white sm:min-h-0 sm:px-0"
                  >
                    Coba lagi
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
            title="Tarik 1 file video MP4, MOV, WebM, atau MKV ke sini, atau pilih dari perangkat"
            subtitle={`Batas aman: maks ${
              isMobileViewport ? '40 MB (mobile)' : '120 MB (desktop)'
            } · Output MP4 (H.264)`}
            ariaLabel="Pilih satu file video untuk di-upscale"
          />

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {LEVEL_ORDER.map((id) => {
              const spec = VIDEO_SR_LEVELS[id]
              return (
                <div key={id} className="surface-panel rounded-lg p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#38BDF8]">
                      {spec.badge}
                    </span>
                    <span className="font-mono text-[10px] text-[#71717A]">{spec.scaleFactor}×</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#F4F4F5]">{spec.name}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#A1A1AA]">{spec.algorithm}</p>
                </div>
              )
            })}
          </div>

          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="space-y-4">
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
                  Klip berdurasi/ukuran cukup berat ({formatBytes(video.size)}
                  {video.duration !== null ? ` · ${formatDuration(video.duration)}` : ''})
                </p>
                <p className="text-[#A1A1AA]">
                  Pemrosesan Super Resolution video di browser ({runtimeInfo.mode}) menguras CPU &amp;
                  memori. Disarankan memakai{' '}
                  <span className="text-[#F4F4F5]">Level 1 (Fast Crisp)</span> atau klip singkat
                  agar proses tetap cepat dan stabil.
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
                Resolusi sumber ({video.width}×{video.height}) sudah menyamai atau melewati batas
                maksimal aman <span className="text-[#F4F4F5]">{activeLevelSpec.badge}</span> (
                {targetEstimate.capWidth}×{targetEstimate.capHeight}). Filter akan mempertahankan
                resolusi aman sambil menjalankan denoise &amp; penajaman detail nyata.
              </p>
            </div>
          )}

          {isProcessing && (
            <div className="surface-panel rounded-lg p-4">
              <ProgressBar
                current={progressPercent}
                total={100}
                label={statusLabel || 'Memproses Super Resolution video…'}
                sublabel={`${video.name} · ${activeLevelSpec.name}${
                  settings.muteAudio ? ' · Tanpa Audio' : ''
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
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                            <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          </span>
                          <p className="text-sm font-medium text-[#F4F4F5]">
                            Upscale selesai ({(result.elapsedMs / 1000).toFixed(1)} dtk ·{' '}
                            {result.threadingMode})
                          </p>
                        </div>
                        <p className="pl-7 font-mono text-xs tabular-nums text-[#A1A1AA]">
                          {result.inputWidth && result.inputHeight
                            ? `${result.inputWidth}×${result.inputHeight}`
                            : 'Asli'}{' '}
                          →{' '}
                          <span className="font-medium text-[#F4F4F5]">
                            {result.outputWidth && result.outputHeight
                              ? `${result.outputWidth}×${result.outputHeight}`
                              : VIDEO_SR_LEVELS[result.level].name}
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
                          <span>Unduh MP4</span>
                        </button>
                        <ShareFileButton
                          id="sr-video-share-btn"
                          blob={result.blob}
                          fileName={sanitizedPreview}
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
                          Perbandingan Before / After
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
                            <span>Jeda Sinkron</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.75} aria-hidden="true" />
                            <span>Putar Sinkron</span>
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
                        <div className="overflow-hidden rounded-md border border-white/[0.06] bg-black">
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
                          <span>Before (Asli)</span>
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
                        <div className="overflow-hidden rounded-md border border-[#38BDF8]/30 bg-black">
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
                      <span>Ganti Video</span>
                    </button>
                  </div>

                  <div className="bg-[#0A0A0C] p-3">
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
                  <span className="truncate font-mono text-[11px]">Sumber: {video.name}</span>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={reset}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 font-medium text-[#F4F4F5] hover:text-[#38BDF8] sm:min-h-[28px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Ganti Video</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right ~30%: Sticky 3-Level Inspector */}
            <aside aria-label="Pengaturan Super Resolution Video" className="w-full lg:sticky lg:top-[72px]">
              <div className="surface-panel overflow-hidden rounded-lg">
                <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
                  <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
                    Pipeline Video SR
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
                      <p className="text-xs font-semibold text-[#F4F4F5]">Pengaturan Video SR</p>
                      <p className="truncate font-mono text-[11px] text-[#71717A]">
                        {activeLevelSpec.name}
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
                        <span>ESTIMASI DIMENSI</span>
                        <span>CRF {activeLevelSpec.crf}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-[#F4F4F5]">
                        {video.width}×{video.height} → {targetEstimate.targetWidth}×
                        {targetEstimate.targetHeight}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#71717A]">
                        Batas aman: {targetEstimate.capWidth}×{targetEstimate.capHeight} (H.264
                        yuv420p)
                      </p>
                    </div>
                  )}

                  {/* 3 Level Cards */}
                  <fieldset disabled={isProcessing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">
                      Level Super Resolution FFmpeg
                    </legend>
                    <div className="space-y-2">
                      {LEVEL_ORDER.map((id) => {
                        const spec = VIDEO_SR_LEVELS[id]
                        const active = settings.level === id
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
                              <div className="flex items-center gap-2">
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
                                  {spec.name}
                                </span>
                              </div>
                              <p className="font-mono text-[10px] text-[#71717A]">
                                {spec.algorithm}
                              </p>
                              <p className="text-[11px] leading-snug text-[#A1A1AA]">
                                {spec.description}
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
                        <p className="text-xs font-medium text-[#F4F4F5]">Hapus Audio (Mute)</p>
                        <p className="font-mono text-[10px] text-[#71717A]">
                          Lebih cepat &amp; hemat memori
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
                  <div className="space-y-1.5">
                    <label
                      htmlFor="sr-video-filename-input"
                      className="block text-[11px] font-medium text-[#A1A1AA]"
                    >
                      Nama File Output
                    </label>
                    <input
                      id="sr-video-filename-input"
                      type="text"
                      value={outputFileName}
                      disabled={isProcessing}
                      onChange={(e) => setOutputFileName(e.target.value)}
                      className="min-h-[44px] w-full rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none disabled:opacity-50 sm:min-h-[34px]"
                    />
                    <p className="truncate font-mono text-[10px] text-[#71717A]">
                      Output: <span className="text-[#A1A1AA]">{sanitizedPreview}</span>
                    </p>
                  </div>
                </div>

                {/* Desktop CTA */}
                <div className="hidden space-y-2 border-t border-white/[0.08] p-4 md:block">
                  <button
                    type="button"
                    id="sr-video-start-btn"
                    data-testid="sr-video-start-btn"
                    disabled={isProcessing}
                    onClick={handleStartUpscale}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A]"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        <span>Memproses ({progressPercent}%)…</span>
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
                      className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5]"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>Batalkan</span>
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
                ? `Selesai · ${formatBytes(result.outputSize)}`
                : activeLevelSpec.name
            }
            actionLabel={canDownloadMobile ? 'Unduh MP4' : `Upscale ${activeLevelSpec.badge}`}
            onAction={canDownloadMobile ? downloadResult : handleStartUpscale}
            disabled={false}
            isLoading={isProcessing}
            loadingLabel={`${progressPercent}%`}
            onCancel={isProcessing ? cancelProcessing : undefined}
          />
        </div>
      )}
    </div>
  )
}

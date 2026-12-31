import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Download,
  HardDrive,
  Loader2,
  MessageCircle,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { CompletedTimestampBadge } from '../../components/ui/CompletedTimestampBadge'
import { ContinueWith } from '../../components/ui/ContinueWith'
import { Dropzone } from '../../components/ui/Dropzone'
import { FilenameInput } from '../../components/ui/FilenameInput'
import { IncomingFiles } from '../../components/ui/IncomingFiles'
import { PresetChips, type PresetChipOption } from '../../components/ui/PresetChips'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { sanitizeFilename } from '../../core/filename'
import { compareByteSizes, formatBytes } from '../../core/format'
import { toFile } from '../../core/handoff'
import { useAutoTimestamp, useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import { useVideoCompressor } from './hooks/useVideoCompressor'
import { VIDEO_PRESETS, type VideoCompressionPreset } from './types'

const PRESET_ORDER: readonly VideoCompressionPreset[] = ['wa', 'light', 'balanced', 'extra-small']

type QuickPresetId = 'wa' | 'hemat' | 'jernih'

const QUICK_PRESET_TARGETS: Record<QuickPresetId, VideoCompressionPreset> = {
  wa: 'wa',
  hemat: 'light',
  jernih: 'balanced',
}

/** Decimal MB, matching how chat apps quote their upload limit. */
function formatDecimalMb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(bytes >= 10_000_000 ? 0 : 1)} MB`
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—'
  const rounded = Math.round(seconds)
  const mins = Math.floor(rounded / 60)
  const secs = rounded % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export default function VideoCompressorPage() {
  const { locale, pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const {
    engineState,
    runtimeInfo,
    engineError,
    video,
    settings,
    outputFileName,
    fallbackBase,
    setOutputFileName,
    isCompressing,
    progressPercent,
    statusLabel,
    result,
    hasStaleResult,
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
  } = useVideoCompressor()

  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)
  const wakeLockActive = useWakeLock(isCompressing)

  const getPresetText = (key: VideoCompressionPreset) => {
    if (key === 'wa') {
      return {
        label: pick('Status / Chat WA', 'WA Status / Chat'),
        specLabel: pick('Maks 720p · target < 16 MB', 'Max 720p · target < 16 MB'),
      }
    }
    if (key === 'light') {
      return {
        label: pick('Ringan (LMS / Chat)', 'Light (LMS / Chat)'),
        specLabel: pick('Maks 720p · H.264 CRF 28 · cepat', 'Max 720p · H.264 CRF 28 · fast'),
      }
    }
    if (key === 'balanced') {
      return {
        label: pick('Seimbang (HD)', 'Balanced (HD)'),
        specLabel: pick('Maks 1080p · H.264 CRF 24 · tajam', 'Max 1080p · H.264 CRF 24 · crisp'),
      }
    }
    return {
      label: pick('Ekstra Kecil', 'Extra Small'),
      specLabel: pick('Maks 480p · H.264 CRF 32 · hemat kuota', 'Max 480p · H.264 CRF 32 · compact'),
    }
  }

  const activePresetText = getPresetText(settings.preset)
  const quickPresetOptions: readonly PresetChipOption<QuickPresetId>[] = [
    {
      id: 'wa',
      label: pick('Status / Chat WA', 'WA Status / Chat'),
      hint: '< 16 MB · 720p',
      icon: MessageCircle,
    },
    {
      id: 'hemat',
      label: pick('Hemat Memori HP', 'Save phone storage'),
      hint: pick('720p seimbang', '720p balanced'),
      icon: HardDrive,
    },
    {
      id: 'jernih',
      label: pick('Jernih 1080p', 'Crisp 1080p'),
      hint: pick('1080p · tajam', '1080p · crisp'),
      icon: Clapperboard,
    },
  ]
  const activeQuickPreset =
    (Object.keys(QUICK_PRESET_TARGETS) as QuickPresetId[]).find(
      (id) => QUICK_PRESET_TARGETS[id] === settings.preset,
    ) ?? null
  const activeTargetBytes = VIDEO_PRESETS[settings.preset].targetBytes
  const comparison = result
    ? compareByteSizes(result.inputSize, result.outputSize, locale)
    : null
  const sanitizedPreview = sanitizeFilename(outputFileName, 'mp4', {
    fallbackBase,
    includeTimestamp: autoTimestamp,
    timestampDate: result ? new Date(result.completedAt) : undefined,
  })
  const isMultiThread = runtimeInfo.mode === 'multi-thread'
  const canDownloadMobile = Boolean(result && !isCompressing && !hasStaleResult)

  return (
    <div className={`space-y-6 ${video ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunPicts / JunVids"
        categoryLabel="Video · FFmpeg WASM"
        title="Video Compressor"
        description={pick(
          'Kompres video MP4, MOV, WebM, & MKV ke MP4 (H.264) langsung di browser dengan FFmpeg WebAssembly.',
          'Compress MP4, MOV, WebM & MKV videos to MP4 (H.264) inside your browser with FFmpeg WebAssembly.',
        )}
        rightSlot={
          <div
            data-testid="ffmpeg-engine-status"
            title={
              runtimeInfo.fallbackReason ??
              pick('SharedArrayBuffer aktif (COOP/COEP)', 'SharedArrayBuffer active (COOP/COEP)')
            }
            className="inline-flex items-center gap-2 self-start rounded-md border border-white/[0.08] bg-[#111216] px-2.5 py-1.5 font-mono text-[11px] sm:self-auto"
          >
            {engineState === 'loading' && (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-[#38BDF8]" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-zinc-300">
                  {pick(
                    `Memuat FFmpeg ${isMultiThread ? 'Multi-Thread' : 'WASM'} (~32 MB, auto-cache)…`,
                    `Loading FFmpeg ${isMultiThread ? 'Multi-Thread' : 'WASM'} (~32 MB, auto-cached)…`,
                  )}
                </span>
              </>
            )}
            {engineState === 'ready' && (
              <>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isMultiThread ? 'bg-[#38BDF8]' : 'bg-emerald-400'}`}
                  aria-hidden="true"
                />
                <span className="text-zinc-300">
                  {isMultiThread
                    ? pick('FFmpeg Multi-Thread siap', 'FFmpeg Multi-Thread ready')
                    : pick('FFmpeg Single-Thread (fallback)', 'FFmpeg Single-Thread (fallback)')}
                </span>
              </>
            )}
            {engineState === 'idle' && (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" aria-hidden="true" />
                <span className="text-zinc-500">
                  {pick('FFmpeg siap dimuat', 'FFmpeg ready to load')}
                </span>
              </>
            )}
            {engineState === 'error' && (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-red-400" aria-hidden="true" />
                <span className="text-red-400">{pick('Gagal memuat engine', 'Failed to load engine')}</span>
                <button
                  type="button"
                  onClick={() => void ensureEngineReady()}
                  className="inline-flex min-h-[44px] items-center px-1.5 text-zinc-200 underline hover:text-white sm:min-h-0 sm:px-0"
                >
                  {pick('Coba lagi', 'Retry')}
                </button>
              </>
            )}
          </div>
        }
      />

      <IncomingFiles onFiles={loadFile} hasFiles={Boolean(video)} />

      {(error || engineError) && (
        <div
          role="alert"
          data-testid="video-error-banner"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-zinc-100"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error || engineError}</span>
        </div>
      )}

      {!video ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="video-compressor-dropzone"
            multiple={false}
            onFilesSelected={loadFile}
            accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.webm,.mkv"
            title={pick(
              'Tarik 1 file video MP4, MOV, WebM, atau MKV ke sini, atau pilih dari perangkat',
              'Drop 1 MP4, MOV, WebM, or MKV video file here, or select from your device',
            )}
            subtitle={pick(
              'MP4 · MOV · WebM · MKV → MP4 (H.264) · 1 file per sesi untuk stabilitas RAM',
              'MP4 · MOV · WebM · MKV → MP4 (H.264) · 1 file per session for memory stability',
            )}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {showSoftWarning && (
            <div
              role="alert"
              data-testid="video-soft-warning"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-[#111216] px-3.5 py-3 text-xs"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-medium text-zinc-100">
                  {pick(
                    `File video cukup besar (${formatBytes(video.size)} — melebihi batas saran ${isPhone ? '50 MB di mobile' : '100 MB di desktop'})`,
                    `Large video file (${formatBytes(video.size)} — above recommended ${isPhone ? '50 MB mobile' : '100 MB desktop'} limit)`,
                  )}
                </p>
                <p className="text-zinc-400">
                  {pick(
                    `Kompresi tetap bisa dilanjutkan, namun karena berjalan 100% lokal (${isMultiThread ? 'multi-thread' : 'single-thread'} WebAssembly), proses dapat memakan waktu lebih lama dan memakai RAM browser yang tinggi. Disarankan memakai preset `,
                    `Compression can proceed, but since it runs 100% locally (${isMultiThread ? 'multi-thread' : 'single-thread'} WebAssembly), it may take longer and use significant browser RAM. We recommend `,
                  )}
                  <span className="text-zinc-100">{getPresetText('light').label}</span>{' '}
                  {pick('atau', 'or')}{' '}
                  <span className="text-zinc-100">{getPresetText('extra-small').label}</span>.
                </p>
              </div>
            </div>
          )}

          {activeTargetBytes && !isCompressing && (targetPlan === null || targetPlan.lowQuality) && (
            <div
              role="status"
              data-testid={targetPlan === null ? 'video-target-unknown-note' : 'video-target-lowquality-warning'}
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-[#111216] px-3.5 py-3 text-xs"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <p className="text-zinc-300">
                {targetPlan === null
                  ? pick(
                      `Durasi video belum terbaca, jadi ukuran hasil tidak bisa dijamin di bawah ${formatDecimalMb(activeTargetBytes)}.`,
                      `The video length couldn't be read, so the result can't be guaranteed to stay under ${formatDecimalMb(activeTargetBytes)}.`,
                    )
                  : pick(
                      `Video ini cukup panjang, hasilnya mungkin agak buram agar muat ${formatDecimalMb(activeTargetBytes)} — coba potong videonya.`,
                      `This video is fairly long, so the result may look a bit soft to fit ${formatDecimalMb(activeTargetBytes)} — try trimming it first.`,
                    )}
              </p>
            </div>
          )}

          {/* The clean-up goes on for a moment after the result is there */}
          {isCompressing && !result && (
            <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <ProgressBar
                current={progressPercent}
                total={100}
                label={statusLabel || pick('Mengompresi video…', 'Compressing video…')}
                sublabel={`${video.name} · ${activePresetText.label}${settings.muteAudio ? pick(' · Tanpa Audio', ' · Muted') : ''}`}
                indeterminate={progressPercent === 0}
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start">
            {/* Left ~70%: Source Preview + Compressed Output */}
            <div className="min-w-0 space-y-4">
              {/* Source Video Card */}
              <div
                data-testid="video-source-card"
                className="animate-enter-up overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-50" title={video.name}>
                      {video.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs tabular-nums text-zinc-400">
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
                    id="video-change-file-btn"
                    disabled={isCompressing}
                    onClick={reset}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.16] hover:text-zinc-50 disabled:opacity-40 sm:min-h-[34px]"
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

              {/* Compressed Output Card */}
              {result && comparison && (
                <div
                  data-testid="video-result-card"
                  className="animate-enter-up overflow-hidden rounded-lg border border-white/[0.14] bg-[#111216]"
                >
                  <div className="space-y-3 border-b border-white/[0.08] p-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                            <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          </span>
                          <p className="text-sm font-medium text-zinc-50">
                            {pick(
                              `Kompresi selesai (${(result.elapsedMs / 1000).toFixed(1)} dtk)`,
                              `Compression complete (${(result.elapsedMs / 1000).toFixed(1)}s)`,
                            )}
                          </p>
                          <CompletedTimestampBadge timestamp={result.completedAt} />
                        </div>
                        <div
                          data-testid="video-size-comparison"
                          className="flex flex-wrap items-center gap-2 pl-7 font-mono text-xs tabular-nums text-zinc-400"
                        >
                          <span>{formatBytes(result.inputSize)}</span>
                          <span>→</span>
                          <span className="font-medium text-zinc-50">
                            {formatBytes(result.outputSize)}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] ${
                              comparison.direction === 'smaller'
                                ? 'border border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                                : 'border border-white/[0.08] bg-[#17191F] text-zinc-400'
                            }`}
                          >
                            {comparison.summary}
                          </span>
                        </div>
                        {comparison.direction === 'larger' && (
                          <p role="status" data-testid="video-larger-note" className="pl-7 text-xs text-amber-400">
                            {pick(
                              'Video asli sudah lebih kecil daripada hasil preset ini. Pakai file aslinya, atau pilih preset yang lebih kecil.',
                              'The original is already smaller than what this preset produces. Use the original file, or choose a smaller preset.',
                            )}
                          </p>
                        )}
                        {result.targetBytes !== undefined && result.outputSize > result.targetBytes && (
                          <p
                            role="status"
                            data-testid="video-target-over-note"
                            className="flex items-start gap-1.5 pl-7 text-xs text-amber-400"
                          >
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                            <span>
                              {pick(
                                `Masih ${formatDecimalMb(result.outputSize)} — WhatsApp mungkin menolak; coba preset Ekstra Kecil atau potong videonya.`,
                                `Still ${formatDecimalMb(result.outputSize)} — WhatsApp may reject it; try the Extra Small preset or trim the video.`,
                              )}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          id="video-download-btn"
                          onClick={downloadResult}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px] sm:flex-none"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>{pick('Unduh MP4', 'Download MP4')}</span>
                        </button>

                        <ShareFileButton
                          id="video-share-btn"
                          blob={result.blob}
                          fileName={sanitizedPreview}
                        />
                      </div>
                    </div>
                    <ContinueWith kind="video" files={() => [toFile(result.blob, sanitizedPreview)]} />
                  </div>

                  <div data-theme-preserve="dark" className="bg-[#0A0A0C] p-3">
                    <video
                      src={result.previewUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="mx-auto max-h-[320px] w-full rounded bg-black object-contain"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Right ~30%: Sticky Desktop Inspector / Collapsible Mobile Accordion */}
            <aside aria-label={pick('Pengaturan Kompresi Video', 'Video Compression Settings')} className="w-full lg:sticky lg:top-[72px]">
              <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
                <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
                  <h2 className="text-xs font-semibold tracking-wide text-zinc-100 uppercase">
                    {pick('Pengaturan Video', 'Video Settings')}
                  </h2>
                  <span className="font-mono text-[11px] text-zinc-500">MP4 · H.264</span>
                </div>

                <button
                  type="button"
                  id="video-mobile-settings-toggle"
                  aria-expanded={mobileSettingsOpen}
                  onClick={() => setMobileSettingsOpen((prev) => !prev)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left lg:hidden"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SlidersHorizontal
                      className="h-4 w-4 shrink-0 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-100">
                        {pick('Pengaturan Video', 'Video Settings')}
                      </p>
                      <p className="truncate font-mono text-[11px] text-zinc-500">
                        {activePresetText.label}
                        {settings.muteAudio ? ' · Mute' : ''}
                      </p>
                    </div>
                  </div>
                  {mobileSettingsOpen ? (
                    <ChevronUp className="h-4 w-4 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </button>

                {/* Always visible (even while the mobile accordion is closed) — chips only fill in the controls below */}
                <div className="border-t border-white/[0.08] p-4 lg:border-t-0 lg:pb-0">
                  <PresetChips
                    options={quickPresetOptions}
                    activeId={activeQuickPreset}
                    onSelect={(id) => updateSettings({ preset: QUICK_PRESET_TARGETS[id] })}
                    disabled={isCompressing}
                    testId="video-preset-chips"
                  />
                </div>

                <div
                  className={`${mobileSettingsOpen ? 'block border-t border-white/[0.08]' : 'hidden'} space-y-4 p-4 lg:block lg:border-t-0`}
                >
                  {/* Compression Presets */}
                  <fieldset disabled={isCompressing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-zinc-400">
                      {pick('Preset Kompresi', 'Compression Preset')}
                    </legend>
                    <div className="space-y-1.5">
                      {PRESET_ORDER.map((key) => {
                        const presetText = getPresetText(key)
                        const active = settings.preset === key
                        return (
                          <button
                            key={key}
                            type="button"
                            id={`video-preset-${key}`}
                            aria-pressed={active}
                            onClick={() => updateSettings({ preset: key })}
                            className={`flex min-h-[48px] w-full items-start justify-between gap-2 rounded-md border px-3 py-2.5 text-left transition-colors ${
                              active
                                ? 'border-white/[0.16] bg-[#17191F]'
                                : 'border-white/[0.06] bg-[#0A0A0C] hover:border-white/[0.12]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-medium ${
                                  active ? 'text-zinc-50' : 'text-zinc-400'
                                }`}
                              >
                                {presetText.label}
                              </p>
                              <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                                {presetText.specLabel}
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
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      id="video-mute-toggle"
                      role="switch"
                      aria-checked={settings.muteAudio}
                      disabled={isCompressing}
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
                          <Volume2 className="h-4 w-4 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
                        )}
                        <div>
                          <p className="text-xs font-medium text-zinc-100">
                            {pick('Hapus Audio (Mute)', 'Remove Audio (Mute)')}
                          </p>
                          <p className="font-mono text-[10px] text-zinc-500">
                            {pick('Kecilkan ukuran lebih jauh', 'Reduce file size even further')}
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
                  </div>

                  {/* Output Filename */}
                  <FilenameInput
                    id="video-filename-input"
                    testId="video-filename-input"
                    value={outputFileName}
                    onChange={setOutputFileName}
                    extension="mp4"
                    fallbackBase={fallbackBase}
                    timestampDate={result ? new Date(result.completedAt) : undefined}
                    disabled={isCompressing}
                  />
                </div>

                {/* Desktop CTA */}
                <div className="hidden space-y-2 border-t border-white/[0.08] p-4 md:block">
                  <button
                    type="button"
                    id="video-compress-btn"
                    disabled={isCompressing}
                    onClick={compressVideo}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500"
                  >
                    {isCompressing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        <span>
                          {pick(`Mengompresi (${progressPercent}%)…`, `Compressing (${progressPercent}%)…`)}
                        </span>
                      </>
                    ) : (
                      <span>{pick('Kompres Video ke MP4', 'Compress Video to MP4')}</span>
                    )}
                  </button>

                  {isCompressing && (
                    <button
                      type="button"
                      id="video-cancel-btn"
                      onClick={cancelCompression}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-xs font-medium text-zinc-400 hover:text-zinc-100 sm:min-h-[36px]"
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
            summary={canDownloadMobile && result ? formatBytes(result.outputSize) : formatBytes(video.size)}
            subsummary={
              canDownloadMobile && result
                ? `${pick('Hemat', 'Saved')} · ${activePresetText.label}`
                : activePresetText.label
            }
            actionLabel={
              canDownloadMobile
                ? pick('Unduh MP4', 'Download MP4')
                : pick('Kompres Video', 'Compress Video')
            }
            onAction={canDownloadMobile ? downloadResult : compressVideo}
            disabled={false}
            isLoading={isCompressing}
            loadingLabel={`${progressPercent}%`}
            onCancel={isCompressing ? cancelCompression : undefined}
          />
        </div>
      )}
    </div>
  )
}

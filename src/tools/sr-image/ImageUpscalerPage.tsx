import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { Dropzone } from '../../components/ui/Dropzone'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { sanitizeFileNameWithExt } from '../../core/download'
import { formatBytes } from '../../core/format'
import { getPasteShortcutLabel } from '../../core/platform'
import {
  IMAGE_SR_LEVELS,
  type ImageSrLevelId,
  type ImageSrOutputMime,
} from '../../core/sr/image-sr-types'
import { useWakeLock } from '../../core/useWakeLock'
import { useClipboardPaste } from '../jpg-to-pdf/hooks/useClipboardPaste'
import { BeforeAfterSlider } from '../junsr/BeforeAfterSlider'
import { JunSrSubNav } from '../junsr/JunSrSubNav'
import { useImageUpscaler } from './hooks/useImageUpscaler'

const LEVEL_ORDER: readonly ImageSrLevelId[] = ['l1-fast', 'l2-balanced', 'l3-ultra']

const OUTPUT_FORMAT_OPTIONS: ReadonlyArray<{ value: ImageSrOutputMime; label: string }> = [
  { value: 'image/png', label: 'PNG' },
  { value: 'image/webp', label: 'WebP' },
  { value: 'image/jpeg', label: 'JPG' },
]

function mimeExt(mime: ImageSrOutputMime): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

export default function ImageUpscalerPage() {
  const {
    image,
    settings,
    outputFileName,
    setOutputFileName,
    targetEstimate,
    isImporting,
    isProcessing,
    progress,
    result,
    hasStaleResult,
    error,
    isMobileViewport,
    loadFiles,
    selectLevel,
    updateSettings,
    startUpscale,
    cancelUpscale,
    reset,
    downloadResult,
  } = useImageUpscaler()

  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)
  const wakeLockActive = useWakeLock(isProcessing)

  useClipboardPaste(loadFiles, !isProcessing && !isImporting)

  useEffect(() => {
    document.title = 'Image Upscaler (3-Level Super Resolution) — JunSR | JunTools'
  }, [])

  const activeLevelSpec = IMAGE_SR_LEVELS[settings.level]
  const isLosslessPng = settings.outputMime === 'image/png'
  const canDownloadMobile = Boolean(result && !isProcessing && !hasStaleResult)
  const sanitizedPreview = sanitizeFileNameWithExt(
    outputFileName || 'upscaled',
    mimeExt(settings.outputMime),
  )

  return (
    <div className={`space-y-6 ${image ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunSR"
        categoryLabel="Super Resolution · 3 Level Nyata"
        title="Image Upscaler"
        description="Perbesar resolusi foto, ilustrasi, atau tangkapan layar hingga 4× langsung di browser dengan 3 level pemrosesan piksel nyata (Lanczos-3, Anti-Ringing, Bilateral Denoise, & CAS)."
        rightSlot={<JunSrSubNav />}
      />

      {error && (
        <div
          role="alert"
          data-testid="sr-image-error-banner"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!image ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="sr-image-dropzone"
            multiple={false}
            disabled={isImporting}
            onFilesSelected={loadFiles}
            accept="image/*,.heic,.heif"
            title={
              isImporting
                ? 'Membaca dan memvalidasi gambar…'
                : `Tarik 1 gambar ke sini, pilih file, atau tempel dengan ${getPasteShortcutLabel()}`
            }
            subtitle={`JPG · PNG · WebP · HEIC · AVIF · Batas aman ${
              isMobileViewport ? '12 MB / maks 9 MP output' : '25 MB / maks 16 MP output'
            }`}
            ariaLabel="Pilih satu gambar untuk di-upscale"
          />

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {LEVEL_ORDER.map((id) => {
              const spec = IMAGE_SR_LEVELS[id]
              return (
                <div
                  key={id}
                  className="surface-panel rounded-lg p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#38BDF8]">
                      {spec.badge}
                    </span>
                    <span className="font-mono text-[10px] text-[#71717A]">
                      {spec.allowedScales.map((s) => `${s}×`).join(' / ')}
                    </span>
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
          {targetEstimate?.alreadyAtCap && (
            <div
              role="status"
              data-testid="sr-image-cap-notice"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-[#111216] px-3.5 py-3 text-xs"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-medium text-[#F4F4F5]">
                  Gambar sumber sudah menyamai atau melebihi batas aman kanvas perangkat (
                  {targetEstimate.maxEdgeCeiling}px /{' '}
                  {(targetEstimate.maxPixelCeiling / 1_000_000).toFixed(0)} MP).
                </p>
                <p className="text-[#A1A1AA]">
                  Demi menjaga stabilitas RAM tab browser, resolusi tidak dapat diperbesar lebih
                  jauh dari batas perangkat ini; pemrosesan akan berfokus pada penajaman detail
                  piksel (CAS / Lanczos).
                </p>
              </div>
            </div>
          )}

          {targetEstimate && !targetEstimate.alreadyAtCap && targetEstimate.wasClamped && (
            <div
              role="status"
              data-testid="sr-image-clamp-notice"
              className="flex items-start gap-2.5 rounded-lg border border-[#38BDF8]/25 bg-[#111216] px-3.5 py-3 text-xs"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <p className="text-[#A1A1AA]">
                Dimensi target disesuaikan otomatis dari{' '}
                <span className="font-mono text-[#F4F4F5]">
                  {targetEstimate.requestedWidth}×{targetEstimate.requestedHeight}
                </span>{' '}
                menjadi{' '}
                <span className="font-mono text-[#F4F4F5]">
                  {targetEstimate.targetWidth}×{targetEstimate.targetHeight}
                </span>{' '}
                agar tetap aman di memori perangkat ({targetEstimate.estimatedMegapixels} MP · est.{' '}
                ~{targetEstimate.estimatedRamMb} MB RAM).
              </p>
            </div>
          )}

          {isProcessing && progress && (
            <div className="surface-panel rounded-lg p-4">
              <ProgressBar
                current={progress.percent}
                total={100}
                label={progress.stageLabel}
                sublabel={`${image.name} · ${activeLevelSpec.name} (${settings.scale}×)`}
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px] lg:items-start">
            {/* Left ~70%: Result Comparison or Source Preview */}
            <div className="min-w-0 space-y-4">
              {result ? (
                <div className="space-y-4">
                  <div
                    data-testid="sr-image-result-banner"
                    className="surface-panel animate-enter-up rounded-lg border-white/[0.14] p-4"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                            <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          </span>
                          <p className="text-sm font-medium text-[#F4F4F5]">
                            Upscale selesai ({(result.elapsedMs / 1000).toFixed(2)} dtk)
                          </p>
                        </div>
                        <p className="pl-7 font-mono text-xs tabular-nums text-[#A1A1AA]">
                          {result.inputWidth}×{result.inputHeight} →{' '}
                          <span className="font-medium text-[#F4F4F5]">
                            {result.outputWidth}×{result.outputHeight}
                          </span>{' '}
                          · {formatBytes(result.outputSize)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          id="sr-image-download-btn"
                          onClick={downloadResult}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px] sm:flex-none"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Unduh {mimeExt(result.mime).toUpperCase()}</span>
                        </button>
                        <ShareFileButton
                          id="sr-image-share-btn"
                          blob={result.blob}
                          fileName={sanitizedPreview}
                        />
                      </div>
                    </div>
                  </div>

                  <BeforeAfterSlider
                    beforeUrl={image.previewUrl}
                    afterUrl={result.previewUrl}
                    beforeLabel={`${result.inputWidth}×${result.inputHeight}`}
                    afterLabel={`${IMAGE_SR_LEVELS[result.level].badge} · ${result.outputWidth}×${result.outputHeight}`}
                    hasAlpha={image.hasAlpha && result.mime !== 'image/jpeg'}
                  />
                </div>
              ) : (
                <div
                  data-testid="sr-image-source-card"
                  className="surface-panel animate-enter-up overflow-hidden rounded-lg"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F4F4F5]" title={image.name}>
                        {image.name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-xs tabular-nums text-[#A1A1AA]">
                        <span>{image.formatLabel}</span>
                        <span>·</span>
                        <span>
                          {image.naturalWidth}×{image.naturalHeight}
                        </span>
                        <span>·</span>
                        <span>{formatBytes(image.size)}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      id="sr-image-change-btn"
                      disabled={isProcessing}
                      onClick={reset}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[34px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>Ganti Gambar</span>
                    </button>
                  </div>

                  <div
                    className={`flex max-h-[420px] items-center justify-center p-4 ${
                      image.hasAlpha ? 'checker-preview' : 'bg-[#0A0A0C]'
                    }`}
                  >
                    <img
                      src={image.previewUrl}
                      alt={image.name}
                      className="max-h-[380px] max-w-full rounded object-contain"
                    />
                  </div>
                </div>
              )}

              {result && (
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#111216] px-4 py-2.5 text-xs text-[#A1A1AA]">
                  <span className="truncate font-mono text-[11px]">
                    Sumber: {image.name} ({image.naturalWidth}×{image.naturalHeight})
                  </span>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={reset}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 font-medium text-[#F4F4F5] hover:text-[#38BDF8] sm:min-h-[28px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Ganti Gambar</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right ~30%: Sticky 3-Level Inspector */}
            <aside aria-label="Pengaturan Super Resolution Gambar" className="w-full lg:sticky lg:top-[72px]">
              <div className="surface-panel overflow-hidden rounded-lg">
                <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
                  <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
                    Pipeline Super Resolution
                  </h2>
                  <span className="font-mono text-[11px] text-[#38BDF8]">
                    {activeLevelSpec.badge}
                  </span>
                </div>

                <button
                  type="button"
                  id="sr-image-mobile-settings-toggle"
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
                      <p className="text-xs font-semibold text-[#F4F4F5]">Pengaturan Upscale</p>
                      <p className="truncate font-mono text-[11px] text-[#71717A]">
                        {activeLevelSpec.badge} · {settings.scale}× ·{' '}
                        {mimeExt(settings.outputMime).toUpperCase()}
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
                  {/* Output Dimension Estimator */}
                  {targetEstimate && (
                    <div
                      data-testid="sr-image-dimension-estimate"
                      className="rounded-md border border-white/[0.06] bg-[#0A0A0C] p-3 font-mono text-xs"
                    >
                      <div className="flex items-center justify-between text-[10px] text-[#71717A]">
                        <span>ESTIMASI OUTPUT</span>
                        <span>{targetEstimate.estimatedMegapixels} MP</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-[#F4F4F5]">
                        {image.naturalWidth}×{image.naturalHeight} → {targetEstimate.targetWidth}×
                        {targetEstimate.targetHeight}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#71717A]">
                        Skala efektif {targetEstimate.effectiveScaleX.toFixed(2)}× · est. RAM ~
                        {targetEstimate.estimatedRamMb} MB
                      </p>
                    </div>
                  )}

                  {/* 3 Level Cards */}
                  <fieldset disabled={isProcessing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">
                      Level Pemrosesan Nyata
                    </legend>
                    <div className="space-y-2">
                      {LEVEL_ORDER.map((id) => {
                        const spec = IMAGE_SR_LEVELS[id]
                        const active = settings.level === id
                        return (
                          <button
                            key={id}
                            type="button"
                            id={`sr-image-level-${id}`}
                            data-testid={`sr-image-level-${id}`}
                            aria-pressed={active}
                            onClick={() => selectLevel(id)}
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

                  {/* Scale Selector */}
                  <fieldset disabled={isProcessing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">
                      Faktor Skala ({activeLevelSpec.badge})
                    </legend>
                    <div
                      className={`grid gap-1 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5 ${
                        activeLevelSpec.allowedScales.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                      }`}
                    >
                      {activeLevelSpec.allowedScales.map((s) => {
                        const active = settings.scale === s
                        return (
                          <button
                            key={s}
                            type="button"
                            id={`sr-image-scale-${s}x`}
                            aria-pressed={active}
                            onClick={() => updateSettings({ scale: s })}
                            className={`min-h-[44px] rounded font-mono text-xs font-medium transition-colors sm:min-h-[32px] ${
                              active
                                ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                                : 'text-[#71717A] hover:text-[#A1A1AA]'
                            }`}
                          >
                            {s}×
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>

                  {/* Output Format */}
                  <fieldset disabled={isProcessing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">Format Output</legend>
                    <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                      {OUTPUT_FORMAT_OPTIONS.map((opt) => {
                        const active = settings.outputMime === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            id={`sr-image-format-${opt.label.toLowerCase()}`}
                            aria-pressed={active}
                            onClick={() => updateSettings({ outputMime: opt.value })}
                            className={`min-h-[44px] rounded text-xs font-medium transition-colors sm:min-h-[32px] ${
                              active
                                ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                                : 'text-[#71717A] hover:text-[#A1A1AA]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>

                  {!isLosslessPng && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="sr-image-quality-slider"
                          className="text-[11px] font-medium text-[#A1A1AA]"
                        >
                          Kualitas Encode
                        </label>
                        <span className="font-mono text-xs tabular-nums text-[#F4F4F5]">
                          {settings.qualityPercent}%
                        </span>
                      </div>
                      <input
                        id="sr-image-quality-slider"
                        type="range"
                        min={70}
                        max={100}
                        step={1}
                        disabled={isProcessing}
                        value={settings.qualityPercent}
                        onChange={(e) =>
                          updateSettings({ qualityPercent: Number(e.target.value) })
                        }
                        className="jun-slider w-full"
                      />
                    </div>
                  )}

                  {/* Output Filename */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="sr-image-filename-input"
                      className="block text-[11px] font-medium text-[#A1A1AA]"
                    >
                      Nama File Output
                    </label>
                    <input
                      id="sr-image-filename-input"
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
                    id="sr-image-start-btn"
                    data-testid="sr-image-start-btn"
                    disabled={isProcessing || isImporting}
                    onClick={startUpscale}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A]"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        <span>Memproses ({progress?.percent ?? 0}%)…</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Upscale {activeLevelSpec.badge} ({settings.scale}×)</span>
                      </>
                    )}
                  </button>

                  {isProcessing && (
                    <button
                      type="button"
                      id="sr-image-cancel-btn"
                      onClick={cancelUpscale}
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
                : `${image.naturalWidth}×${image.naturalHeight}`
            }
            subsummary={
              canDownloadMobile && result
                ? `Selesai · ${formatBytes(result.outputSize)}`
                : `${activeLevelSpec.badge} · ${settings.scale}×`
            }
            actionLabel={canDownloadMobile ? 'Unduh Hasil' : `Upscale ${settings.scale}×`}
            onAction={canDownloadMobile ? downloadResult : startUpscale}
            disabled={isImporting}
            isLoading={isProcessing}
            loadingLabel={`${progress?.percent ?? 0}%`}
            onCancel={isProcessing ? cancelUpscale : undefined}
          />
        </div>
      )}
    </div>
  )
}

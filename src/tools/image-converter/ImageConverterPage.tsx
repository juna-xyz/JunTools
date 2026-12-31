import {
  AlertCircle,
  Archive,
  ChevronDown,
  ChevronUp,
  Download,
  Landmark,
  Loader2,
  MessageCircle,
  Briefcase,
  SlidersHorizontal,
  Trash2,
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
import { compareByteSizes, formatBytes } from '../../core/format'
import { toFile } from '../../core/handoff'
import { getPasteShortcutLabel } from '../../core/platform'
import { useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import type { OutputImageMime } from '../../workers/image-process.types'
import {
  ImportStatus,
  ItemNotes,
  WebpFallbackNote,
} from '../image-compressor/components/BatchNotes'
import { SizeLimitControl, TargetResultLine } from '../image-compressor/components/SizeLimitControl'
import { formatNames, formatSizeDelta } from '../image-compressor/image-batch'
import { formatSizeLimit } from '../image-compressor/types'
import { useClipboardPaste } from '../jpg-to-pdf/hooks/useClipboardPaste'
import { useImageConverter } from './hooks/useImageConverter'
import {
  CONVERTER_QUICK_PRESETS,
  matchConverterQuickPreset,
  type ConverterQuickPresetId,
  type ResizeOption,
} from './types'

const OUTPUT_FORMAT_OPTIONS: ReadonlyArray<{ value: OutputImageMime; label: string }> = [
  { value: 'image/jpeg', label: 'JPG' },
  { value: 'image/png', label: 'PNG' },
  { value: 'image/webp', label: 'WebP' },
]

const RESIZE_OPTIONS: ReadonlyArray<{ value: ResizeOption; label: string }> = [
  { value: 'original', label: 'Original' },
  { value: '1920', label: '1920px' },
  { value: '1600', label: '1600px' },
  { value: '1280', label: '1280px' },
]

export default function ImageConverterPage() {
  const { locale, pick } = useT()
  const {
    items,
    completedItems,
    targetItems,
    pendingCount,
    completedAt,
    rejectedFiles,
    settings,
    outputBaseName,
    fallbackBase,
    setOutputBaseName,
    totals,
    importProgress,
    isProcessing,
    isZipping,
    progress,
    error,
    addFiles,
    removeItem,
    updateSettings,
    dismissRejected,
    clearRejected,
    clearAll,
    processAll: convertAll,
    cancelProcessing,
    getItemMime,
    getItemExt,
    getOutputFileName,
    downloadSingle,
    downloadResults,
  } = useImageConverter()

  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)
  const isImporting = importProgress !== null
  const wakeLockActive = useWakeLock(isProcessing || isZipping)

  useClipboardPaste(addFiles, !isProcessing)

  const hasItems = items.length > 0
  const isLosslessPng = settings.outputMime === 'image/png'
  const outputExts = [...new Set(items.map(getItemExt))]
  // What the photos really become: Safari cannot write WebP
  const targetLabel = formatNames(items.map(getItemMime))
  const hasOneResult = completedItems.length === 1
  const canDownload = completedItems.length > 0 && pendingCount === 0 && !isProcessing
  const isBatch = items.length > 1
  const singleItem = items.length === 1 ? items[0] : null
  const quickPresetOptions: ReadonlyArray<PresetChipOption<ConverterQuickPresetId>> = [
    {
      id: 'wa',
      label: pick('Kirim WA', 'Send via WhatsApp'),
      hint: pick('JPG · maks 1600px · ringan', 'JPG · max 1600px · light'),
      icon: MessageCircle,
    },
    {
      id: 'hrd',
      label: pick('Email / Portal HRD', 'Job portal / email'),
      hint: pick('JPG · < 500 KB · tajam', 'JPG · < 500 KB · sharp'),
      icon: Briefcase,
    },
    {
      id: 'cpns',
      label: pick('Portal CPNS / Kampus', 'Gov / campus portal'),
      hint: pick('JPG · < 300 KB', 'JPG · < 300 KB'),
      icon: Landmark,
    },
  ]
  const activeQuickPreset = matchConverterQuickPreset(settings)
  const limitLabel = settings.targetBytes !== null ? ` · < ${formatSizeLimit(settings.targetBytes)}` : ''
  const totalComparison =
    completedItems.length > 0
      ? compareByteSizes(totals.completedInputBytes, totals.completedOutputBytes, locale)
      : null

  return (
    <div className={`space-y-6 ${hasItems ? 'pb-24 md:pb-0' : ''}`}>
      {/* Compact Header */}
      <ToolHeader
        suiteName="JunPicts / JunVids"
        categoryLabel={pick('Gambar', 'Images')}
        title="Image Converter"
        description={pick(
          'Konversi HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, & PNG ke JPG, PNG, atau WebP secara lokal.',
          'Convert HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG & PNG to JPG, PNG, or WebP locally.',
        )}
        rightSlot={
          hasItems ? (
            <div className="hidden sm:block">
              <PrivacyBadge variant="compact" />
            </div>
          ) : undefined
        }
      />

      <IncomingFiles onFiles={addFiles} hasFiles={hasItems} />

      {/* Isolated Rejected File Errors */}
      {rejectedFiles.length > 0 && (
        <section
          role="alert"
          data-testid="converter-rejected-panel"
          className="rounded-lg border border-red-500/25 bg-[#111216] p-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
              <span>
                {pick(`${rejectedFiles.length} file dilewati`, `${rejectedFiles.length} file(s) skipped`)}
              </span>
            </div>
            <button
              type="button"
              onClick={clearRejected}
              className="inline-flex min-h-[44px] items-center rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] sm:min-h-[28px] sm:px-2"
            >
              {pick('Tutup Semua', 'Dismiss All')}
            </button>
          </div>
          <ul className="mt-2.5 space-y-1.5">
            {rejectedFiles.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-3 rounded-md border border-white/[0.06] bg-[#0A0A0C] px-2.5 py-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate font-mono text-[#F4F4F5]">{entry.fileName}</p>
                  <p className="text-[11px] text-[#A1A1AA]">{entry.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissRejected(entry.id)}
                  aria-label={pick(
                    `Tutup peringatan untuk ${entry.fileName}`,
                    `Dismiss warning for ${entry.fileName}`,
                  )}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded text-[#71717A] hover:text-[#F4F4F5] sm:min-h-[28px] sm:min-w-[28px]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* EMPTY STATE */}
      {!hasItems ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="converter-dropzone"
            onFilesSelected={addFiles}
            disabled={isProcessing}
            accept="image/*,.heic,.heif"
            title={pick(
              `Tarik gambar HEIC, WebP, AVIF, PNG, atau JPG ke sini, atau tempel dengan ${getPasteShortcutLabel()}`,
              `Drop HEIC, WebP, AVIF, PNG, or JPG images here, or paste with ${getPasteShortcutLabel()}`,
            )}
            subtitle="HEIC · HEIF · WebP · AVIF · BMP · GIF · JPG · PNG"
          />
          <div className="flex justify-center">
            {importProgress ? <ImportStatus progress={importProgress} /> : <PrivacyBadge />}
          </div>
        </section>
      ) : (
        /* ACTIVE WORKSPACE: 2-Column Inspector */
        <div className="space-y-4">
          {isProcessing && progress && (
            <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <ProgressBar
                current={progress.current}
                total={progress.total}
                label={pick(
                  `Mengonversi ${progress.current} dari ${progress.total}...`,
                  `Converting ${progress.current} of ${progress.total}...`,
                )}
                sublabel={progress.fileName || pick('Menyiapkan…', 'Preparing…')}
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          {completedItems.length > 0 && !isProcessing && totalComparison && (
            <div
              data-testid="converter-summary-banner"
              className="space-y-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-[#F4F4F5]">
                      {pick(
                        `${completedItems.length} gambar selesai dikonversi ke ${formatNames(completedItems.map(getItemMime))}`,
                        `${completedItems.length} image(s) converted to ${formatNames(completedItems.map(getItemMime))}`,
                      )}
                    </p>
                    <CompletedTimestampBadge timestamp={completedAt} />
                  </div>
                  <p className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                    {formatBytes(totals.completedInputBytes)} →{' '}
                    <span className="text-[#F4F4F5]">{formatBytes(totals.completedOutputBytes)}</span>{' '}
                    <span className="text-[#71717A]">({totalComparison.summary})</span>
                  </p>
                  {settings.targetBytes !== null && (
                    <TargetResultLine
                      limitBytes={settings.targetBytes}
                      total={completedItems.length}
                      missed={totals.missedTargetCount}
                    />
                  )}
                </div>

                <button
                  type="button"
                  id="converter-download-zip-btn"
                  disabled={isZipping}
                  onClick={downloadResults}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:opacity-50 sm:min-h-[36px]"
                >
                  {isZipping ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : hasOneResult ? (
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {hasOneResult
                      ? pick('Unduh', 'Download')
                      : pick('Unduh Semua (.zip)', 'Download All (.zip)')}
                  </span>
                </button>
              </div>
              <ContinueWith
                kind="image"
                count={completedItems.length}
                files={() => completedItems.flatMap((item) => (item.output ? [toFile(item.output.blob, getOutputFileName(item))] : []))}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start">
            {/* Left ~70%: Toolbar + Append + Conversion Queue */}
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs tabular-nums text-[#F4F4F5]">
                    {items.length} {pick('gambar', 'images')} · {formatBytes(totals.inputBytes)}
                  </span>
                  {importProgress && <ImportStatus progress={importProgress} />}
                </div>

                <button
                  type="button"
                  id="converter-clear-all-btn"
                  disabled={isProcessing}
                  onClick={clearAll}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{pick('Hapus Semua', 'Clear All')}</span>
                </button>
              </div>

              <Dropzone
                id="converter-append-dropzone"
                compact
                onFilesSelected={addFiles}
                disabled={isProcessing}
                accept="image/*,.heic,.heif"
                compactTitle={pick('Tambah gambar', 'Add images')}
                compactHint={pick(
                  `tarik ke sini, pilih file, atau tempel ${getPasteShortcutLabel()}`,
                  `drop here, select files, or paste ${getPasteShortcutLabel()}`,
                )}
              />

              <ul data-testid="converter-item-list" className="space-y-2">
                {items.map((item) => {
                  const delta = item.output ? formatSizeDelta(item.size, item.output.size) : null

                  return (
                    <li
                      key={item.id}
                      data-testid="converter-item-row"
                      className="animate-enter-up flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#111216] p-3 transition-colors hover:border-white/[0.14] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          data-theme-preserve="dark"
                          className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/[0.06] ${
                            item.hasTransparency ? 'checker-preview' : 'bg-[#0A0A0C]'
                          }`}
                        >
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-contain"
                          />
                        </div>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-xs font-medium text-[#F4F4F5]" title={item.name}>
                              {item.name}
                            </p>
                            <span className="shrink-0 rounded border border-white/[0.08] bg-[#17191F] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
                              {item.formatLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-[#71717A]">
                            <span>
                              {item.naturalWidth}×{item.naturalHeight}
                            </span>
                            <span>·</span>
                            <span>{formatBytes(item.size)}</span>

                            {item.output && delta && (
                              <>
                                <span>→</span>
                                <span className="text-[#F4F4F5]">
                                  {formatBytes(item.output.size)}
                                </span>
                                <span
                                  className={
                                    delta.startsWith('-') ? 'text-emerald-400' : 'text-[#A1A1AA]'
                                  }
                                >
                                  ({delta})
                                </span>
                                <span>
                                  {item.output.width}×{item.output.height}
                                </span>
                              </>
                            )}
                          </div>

                          {item.error && <p className="text-[11px] text-red-400">{item.error}</p>}
                          <ItemNotes
                            item={item}
                            mime={getItemMime(item)}
                            targetBytes={settings.targetBytes}
                          />
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {item.output && (
                          <>
                            <button
                              type="button"
                              data-testid="converter-download-single"
                              onClick={() => downloadSingle(item)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] sm:min-h-[32px] sm:px-2.5"
                            >
                              <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                              <span>{pick('Unduh', 'Download')}</span>
                            </button>
                            <ShareFileButton
                              compact
                              blob={item.output.blob}
                              fileName={getOutputFileName(item)}
                              label={pick('Bagikan', 'Share')}
                            />
                          </>
                        )}

                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => removeItem(item.id)}
                          aria-label={pick(`Hapus ${item.name}`, `Remove ${item.name}`)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/[0.08] bg-[#17191F] text-[#71717A] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:opacity-40 sm:h-8 sm:w-8"
                        >
                          <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>

            {/* Right ~30%: Sticky Inspector */}
            <aside aria-label={pick('Pengaturan Konversi', 'Conversion Settings')} className="w-full lg:sticky lg:top-[72px]">
              <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
                <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
                  <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
                    {pick('Pengaturan Output', 'Output Settings')}
                  </h2>
                  <span className="font-mono text-[11px] text-[#71717A]">
                    {targetLabel}
                    {limitLabel}
                  </span>
                </div>

                <div className="border-b border-white/[0.08] p-3.5 lg:p-4">
                  <PresetChips
                    testId="converter-quick-presets"
                    options={quickPresetOptions}
                    activeId={activeQuickPreset}
                    disabled={isProcessing}
                    onSelect={(id) => updateSettings({ ...CONVERTER_QUICK_PRESETS[id] })}
                  />
                </div>

                <button
                  type="button"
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
                        {pick('Pengaturan Output', 'Output Settings')}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[#71717A]">
                        {targetLabel} ·{' '}
                        {isLosslessPng ? 'Lossless' : `${settings.qualityPercent}%`} ·{' '}
                        {settings.resize === 'original' ? 'Original' : `Max ${settings.resize}px`}
                        {limitLabel}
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
                  className={`${mobileSettingsOpen ? 'block border-t border-white/[0.08]' : 'hidden'} space-y-4 p-4 lg:block lg:border-t-0`}
                >
                  {/* Target Format */}
                  <fieldset disabled={isProcessing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">
                      {pick('Format Output', 'Output Format')}
                    </legend>
                    <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                      {OUTPUT_FORMAT_OPTIONS.map((opt) => {
                        const active = settings.outputMime === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            id={`converter-format-${opt.label.toLowerCase()}`}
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
                    {settings.outputMime === 'image/jpeg' && (
                      <p className="font-mono text-[10px] text-[#71717A]">
                        {pick(
                          'Area transparan otomatis diisi latar putih (#FFFFFF).',
                          'Transparent areas are automatically filled with white (#FFFFFF).',
                        )}
                      </p>
                    )}
                    {settings.outputMime === 'image/webp' && <WebpFallbackNote />}
                  </fieldset>

                  {/* Quality Slider (50% - 100%) */}
                  <fieldset disabled={isProcessing || isLosslessPng} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="converter-quality-slider" className="text-[11px] font-medium text-[#A1A1AA]">
                        {pick('Kualitas', 'Quality')}
                      </label>
                      <span className="font-mono text-xs tabular-nums text-[#F4F4F5]">
                        {isLosslessPng ? 'Lossless' : `${settings.qualityPercent}%`}
                      </span>
                    </div>
                    <input
                      id="converter-quality-slider"
                      type="range"
                      min={50}
                      max={100}
                      step={1}
                      value={settings.qualityPercent}
                      onChange={(e) =>
                        updateSettings({ qualityPercent: Number(e.target.value) })
                      }
                      className="jun-slider w-full"
                    />
                    <div className="flex justify-between font-mono text-[10px] text-[#71717A]">
                      <span>50%</span>
                      <span>100%</span>
                    </div>
                  </fieldset>

                  {/* Resize */}
                  <fieldset disabled={isProcessing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">
                      {pick('Resize (Sisi Terpanjang)', 'Resize (Longest Side)')}
                    </legend>
                    <div className="grid grid-cols-4 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                      {RESIZE_OPTIONS.map((opt) => {
                        const active = settings.resize === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            id={`converter-resize-${opt.value}`}
                            aria-pressed={active}
                            onClick={() => updateSettings({ resize: opt.value })}
                            className={`min-h-[44px] rounded font-mono text-[11px] font-medium transition-colors sm:min-h-[32px] ${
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

                  <SizeLimitControl
                    value={settings.targetBytes}
                    disabled={isProcessing}
                    onChange={(targetBytes) => updateSettings({ targetBytes, minQuality: undefined })}
                    hint={
                      isLosslessPng
                        ? pick(
                            'PNG tidak punya kualitas yang bisa diturunkan, jadi hanya dikecilkan lewat ukuran piksel. Untuk batas ketat, pilih JPG.',
                            'PNG has no quality to trade, so it can only shrink by pixel size. Pick JPG for tight limits.',
                          )
                        : pick(
                            'Kualitas turun dulu, baru ukuran piksel, sampai muat di batas.',
                            'Quality drops first, then pixel size, until it fits the limit.',
                          )
                    }
                  />

                  <FilenameInput
                    id="convert-filename-input"
                    testId="convert-filename-input"
                    value={outputBaseName}
                    onChange={setOutputBaseName}
                    extension={singleItem ? getItemExt(singleItem) : 'zip'}
                    fallbackBase={fallbackBase}
                    timestampDate={completedAt ? new Date(completedAt) : undefined}
                    disabled={isProcessing}
                    batchCount={isBatch ? items.length : undefined}
                    batchItemExt={isBatch ? outputExts[0] : undefined}
                    extraHint={
                      isBatch
                        ? pick(
                            'Kosongkan untuk menjaga nama asli tiap file; isi nama baru untuk penomoran otomatis (-01, -02, …).',
                            'Leave blank to keep original filenames; enter a name for automatic numbering (-01, -02, …).',
                          )
                        : undefined
                    }
                  />
                </div>

                {/* Primary CTA */}
                <div className="space-y-2 border-t border-white/[0.08] p-3.5 lg:p-4">
                  <button
                    type="button"
                    id="converter-start-btn"
                    disabled={isProcessing || isImporting || items.length === 0}
                    onClick={convertAll}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A] sm:min-h-[40px]"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        <span>{pick('Mengonversi…', 'Converting…')}</span>
                      </>
                    ) : (
                      <span>
                        {pick(
                          `Konversi ${targetItems.length} Gambar ke ${targetLabel}`,
                          `Convert ${targetItems.length} Image(s) to ${targetLabel}`,
                        )}
                      </span>
                    )}
                  </button>

                  {isProcessing && (
                    <button
                      type="button"
                      onClick={cancelProcessing}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[34px]"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>{pick('Batalkan', 'Cancel')}</span>
                    </button>
                  )}
                  <p className="text-[10px] leading-relaxed text-[#71717A]">
                    {pick(
                      'Info foto (EXIF, lokasi, tanggal) tidak ikut tersimpan di file hasil.',
                      'Photo info (EXIF, location, date) is not saved in the converted file.',
                    )}
                  </p>
                </div>
              </div>
            </aside>
          </div>

          <StickyMobileBar
            summary={`${items.length} ${pick('gambar', 'images')} · ${formatBytes(totals.inputBytes)}`}
            subsummary={
              completedItems.length > 0
                ? pick(
                    `${completedItems.length} siap (${formatBytes(totals.completedOutputBytes)})${
                      totals.missedTargetCount > 0 ? ` · ${totals.missedTargetCount} lewat batas` : ''
                    }`,
                    `${completedItems.length} ready (${formatBytes(totals.completedOutputBytes)})${
                      totals.missedTargetCount > 0 ? ` · ${totals.missedTargetCount} over limit` : ''
                    }`,
                  )
                : `Output ${targetLabel}${limitLabel}`
            }
            actionLabel={
              canDownload
                ? hasOneResult
                  ? pick('Unduh', 'Download')
                  : pick('Unduh ZIP', 'Download ZIP')
                : pick(`Konversi (${targetItems.length})`, `Convert (${targetItems.length})`)
            }
            onAction={canDownload ? downloadResults : convertAll}
            disabled={isImporting || items.length === 0 || isZipping}
            isLoading={isProcessing || isZipping}
            loadingLabel={isZipping ? 'ZIP…' : pick('Proses…', 'Working…')}
            onCancel={isProcessing ? cancelProcessing : undefined}
          />
        </div>
      )}
    </div>
  )
}

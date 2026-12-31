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
import { formatBytes } from '../../core/format'
import { toFile } from '../../core/handoff'
import { getPasteShortcutLabel } from '../../core/platform'
import { useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import { canEncodeWebp } from '../../core/webp-support'
import { useClipboardPaste } from '../jpg-to-pdf/hooks/useClipboardPaste'
import { ImportStatus, ItemNotes, WebpFallbackNote } from './components/BatchNotes'
import { SizeLimitControl, TargetResultLine } from './components/SizeLimitControl'
import { useImageCompressor } from './hooks/useImageCompressor'
import { formatSizeDelta } from './image-batch'
import {
  COMPRESSOR_QUICK_PRESETS,
  formatSizeLimit,
  matchCompressorQuickPreset,
  type CompressorFormatStrategy,
  type CompressorPreset,
  type CompressorQuickPresetId,
} from './types'

const FORMAT_STRATEGY_OPTIONS: ReadonlyArray<{ value: CompressorFormatStrategy; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'image/jpeg', label: 'JPG' },
  { value: 'image/webp', label: 'WebP' },
]

const CUSTOM_WIDTH_PRESETS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: 'Original' },
  { value: 2000, label: '2000px' },
  { value: 1920, label: '1920px' },
  { value: 1600, label: '1600px' },
  { value: 1400, label: '1400px' },
  { value: 1080, label: '1080px' },
]

export default function ImageCompressorPage() {
  const { pick } = useT()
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
    isProcessing: isCompressing,
    isZipping,
    progress,
    error,
    addFiles,
    removeItem,
    updateSettings,
    dismissRejected,
    clearRejected,
    clearAll,
    processAll: compressAll,
    cancelProcessing: cancelCompression,
    getItemMime,
    getItemExt,
    getOutputFileName,
    downloadSingle,
    downloadResults,
  } = useImageCompressor()

  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)
  const isImporting = importProgress !== null
  const wakeLockActive = useWakeLock(isCompressing || isZipping)

  useClipboardPaste(addFiles, !isCompressing)

  const presetOptions: ReadonlyArray<{
    value: CompressorPreset
    label: string
    spec: string
  }> = [
    {
      value: 'balanced',
      label: 'Balanced',
      spec: pick('Kualitas 80% · maks 2000px', '80% quality · max 2000px'),
    },
    {
      value: 'lms-small',
      label: 'LMS-Ready / Small',
      spec: pick('Kualitas 65% · maks 1400px', '65% quality · max 1400px'),
    },
    {
      value: 'custom',
      label: 'Custom',
      spec: pick('Atur kualitas & ukuran maksimal sendiri', 'Set your own quality & max size'),
    },
  ]

  const hasItems = items.length > 0
  const isBatch = items.length > 1
  const singleItem = items.length === 1 ? items[0] : null
  const outputExts = [...new Set(items.map(getItemExt))]
  const totalDelta = formatSizeDelta(totals.completedInputBytes, totals.completedOutputBytes)
  const savedBytes = totals.completedInputBytes - totals.completedOutputBytes
  const hasOneResult = completedItems.length === 1
  const canDownload = completedItems.length > 0 && pendingCount === 0 && !isCompressing
  const quickPresetOptions: ReadonlyArray<PresetChipOption<CompressorQuickPresetId>> = [
    {
      id: 'wa',
      label: pick('Kirim WA', 'Send via WhatsApp'),
      hint: pick('Maks 1600px · ringan', 'Max 1600px · light'),
      icon: MessageCircle,
    },
    {
      id: 'hrd',
      label: pick('Email / Portal HRD', 'Job portal / email'),
      hint: pick('< 500 KB · tajam', '< 500 KB · sharp'),
      icon: Briefcase,
    },
    {
      id: 'cpns',
      label: pick('Portal CPNS / Kampus', 'Gov / campus portal'),
      hint: pick('< 300 KB · JPG', '< 300 KB · JPG'),
      icon: Landmark,
    },
  ]
  const activeQuickPreset = matchCompressorQuickPreset(settings)
  const baseLabel =
    settings.preset === 'balanced'
      ? 'Balanced'
      : settings.preset === 'lms-small'
        ? 'LMS-Ready'
        : `Custom (${settings.customQuality}%)`
  const presetLabel =
    (quickPresetOptions.find((opt) => opt.id === activeQuickPreset)?.label ?? baseLabel) +
    (settings.targetBytes !== null ? ` · < ${formatSizeLimit(settings.targetBytes)}` : '')

  return (
    <div className={`space-y-6 ${hasItems ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunPicts / JunVids"
        categoryLabel={pick('Gambar', 'Images')}
        title="Image Compressor"
        description={pick(
          'Kompresi batch JPG, PNG, WebP, & HEIC langsung di browser, lengkap dengan penghematan per foto.',
          'Batch compress JPG, PNG, WebP & HEIC right in your browser, with the savings shown per photo.',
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

      {rejectedFiles.length > 0 && (
        <section
          role="alert"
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
              className="inline-flex min-h-[44px] items-center rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-[11px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[28px] sm:px-2"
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

      {!hasItems ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="compressor-dropzone"
            onFilesSelected={addFiles}
            disabled={isCompressing}
            accept="image/*,.heic,.heif"
            title={pick(
              `Tarik gambar JPG, PNG, WebP, atau HEIC untuk dikompresi, atau tempel ${getPasteShortcutLabel()}`,
              `Drop JPG, PNG, WebP, or HEIC images to compress, or paste ${getPasteShortcutLabel()}`,
            )}
            subtitle={pick(
              'JPG · PNG · WebP · HEIC · Preset Balanced, LMS-Ready, & Custom',
              'JPG · PNG · WebP · HEIC · Balanced, LMS-Ready & Custom presets',
            )}
          />
          <div className="flex justify-center">
            {importProgress ? <ImportStatus progress={importProgress} /> : <PrivacyBadge />}
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {isCompressing && progress && (
            <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <ProgressBar
                current={progress.current}
                total={progress.total}
                label={pick(
                  `Mengompresi ${progress.current} dari ${progress.total}...`,
                  `Compressing ${progress.current} of ${progress.total}...`,
                )}
                sublabel={progress.fileName || pick('Menyiapkan…', 'Preparing…')}
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          {completedItems.length > 0 && !isCompressing && (
            <div
              data-testid="compressor-summary-banner"
              className="space-y-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-[#F4F4F5]">
                      {pick(
                        `${completedItems.length} gambar selesai dikompresi`,
                        `${completedItems.length} image(s) compressed`,
                      )}
                    </p>
                    {savedBytes > 0 && (
                      <span
                        data-testid="compressor-total-savings"
                        className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-xs font-medium text-emerald-400"
                      >
                        {totalDelta}
                      </span>
                    )}
                    <CompletedTimestampBadge timestamp={completedAt} />
                  </div>
                  <p className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                    {formatBytes(totals.completedInputBytes)} →{' '}
                    <span className="text-[#F4F4F5]">{formatBytes(totals.completedOutputBytes)}</span>
                    {savedBytes !== 0 && (
                      <span className="text-[#71717A]">
                        {' '}
                        (
                        {savedBytes > 0
                          ? `${pick('hemat', 'saved')} ${formatBytes(savedBytes)}`
                          : `+${formatBytes(-savedBytes)}`}
                        )
                      </span>
                    )}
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
                  id="compressor-download-zip-btn"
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
            {/* Left ~70%: Toolbar + Append + Queue */}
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
                  id="compressor-clear-all-btn"
                  disabled={isCompressing}
                  onClick={clearAll}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] hover:border-red-500/30 hover:text-red-400 disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{pick('Hapus Semua', 'Clear All')}</span>
                </button>
              </div>

              <Dropzone
                id="compressor-append-dropzone"
                compact
                onFilesSelected={addFiles}
                disabled={isCompressing}
                accept="image/*,.heic,.heif"
                compactTitle={pick('Tambah gambar', 'Add images')}
                compactHint={pick(
                  `tarik ke sini, pilih file, atau tempel ${getPasteShortcutLabel()}`,
                  `drop here, select files, or paste ${getPasteShortcutLabel()}`,
                )}
              />

              <ul data-testid="compressor-item-list" className="space-y-2">
                {items.map((item) => {
                  const badge = item.output ? formatSizeDelta(item.size, item.output.size) : null

                  return (
                    <li
                      key={item.id}
                      data-testid="compressor-item-row"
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
                            {badge && (
                              <span
                                data-testid="compressor-item-delta"
                                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                                  badge.startsWith('-')
                                    ? 'border border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                                    : 'border border-white/[0.08] bg-[#17191F] text-[#A1A1AA]'
                                }`}
                              >
                                {badge}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-[#71717A]">
                            <span>
                              {item.naturalWidth}×{item.naturalHeight}
                            </span>
                            <span>·</span>
                            <span>{formatBytes(item.size)}</span>
                            {item.output && (
                              <>
                                <span>→</span>
                                <span className="text-[#F4F4F5]">
                                  {formatBytes(item.output.size)}
                                </span>
                                <span>
                                  ({item.output.width}×{item.output.height})
                                </span>
                              </>
                            )}
                          </div>

                          {item.error && <p className="text-[11px] text-red-400">{item.error}</p>}
                          <ItemNotes
                            item={item}
                            mime={getItemMime(item)}
                            targetBytes={settings.targetBytes}
                            explainGrowth
                          />
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {item.output && (
                          <>
                            <button
                              type="button"
                              data-testid="compressor-download-single"
                              onClick={() => downloadSingle(item)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] hover:border-white/[0.24] sm:min-h-[32px] sm:px-2.5"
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
                          disabled={isCompressing}
                          onClick={() => removeItem(item.id)}
                          aria-label={pick(`Hapus ${item.name}`, `Remove ${item.name}`)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/[0.08] bg-[#17191F] text-[#71717A] hover:border-red-500/30 hover:text-red-400 disabled:opacity-40 sm:h-8 sm:w-8"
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
            <aside aria-label={pick('Pengaturan Kompresi', 'Compression Settings')} className="w-full lg:sticky lg:top-[72px]">
              <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
                <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
                  <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
                    {pick('Pengaturan Kompresi', 'Compression Settings')}
                  </h2>
                  <span className="font-mono text-[11px] text-[#71717A]">{presetLabel}</span>
                </div>

                <div className="border-b border-white/[0.08] p-3.5 lg:p-4">
                  <PresetChips
                    testId="compressor-quick-presets"
                    options={quickPresetOptions}
                    activeId={activeQuickPreset}
                    disabled={isCompressing}
                    onSelect={(id) => updateSettings({ ...COMPRESSOR_QUICK_PRESETS[id] })}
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
                        {pick('Pengaturan Kompresi', 'Compression Settings')}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[#71717A]">{presetLabel}</p>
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
                  {/* Presets */}
                  <fieldset disabled={isCompressing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">Preset</legend>
                    <div className="space-y-1.5">
                      {presetOptions.map((opt) => {
                        const active = settings.preset === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            id={`compressor-preset-${opt.value}`}
                            aria-pressed={active}
                            onClick={() => updateSettings({ preset: opt.value })}
                            className={`flex min-h-[44px] w-full items-start justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                              active
                                ? 'border-white/[0.16] bg-[#17191F]'
                                : 'border-white/[0.06] bg-[#0A0A0C] hover:border-white/[0.12]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-medium ${
                                  active ? 'text-[#F4F4F5]' : 'text-[#A1A1AA]'
                                }`}
                              >
                                {opt.label}
                              </p>
                              <p className="mt-0.5 font-mono text-[10px] text-[#71717A]">
                                {opt.spec}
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

                  {/* Custom Controls */}
                  {settings.preset === 'custom' && (
                    <div className="space-y-3 rounded-md border border-white/[0.06] bg-[#0A0A0C] p-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="compressor-custom-quality"
                            className="text-[11px] font-medium text-[#A1A1AA]"
                          >
                            {pick('Kualitas', 'Quality')}
                          </label>
                          <span className="font-mono text-xs tabular-nums text-[#F4F4F5]">
                            {settings.customQuality}%
                          </span>
                        </div>
                        <input
                          id="compressor-custom-quality"
                          type="range"
                          min={30}
                          max={95}
                          step={1}
                          disabled={isCompressing}
                          value={settings.customQuality}
                          onChange={(e) =>
                            updateSettings({ customQuality: Number(e.target.value) })
                          }
                          className="jun-slider w-full"
                        />
                      </div>

                      <fieldset className="space-y-1.5">
                        <legend className="text-[11px] font-medium text-[#A1A1AA]">
                          {pick('Maksimal Sisi Terpanjang', 'Max Longest Side')}
                        </legend>
                        <div className="grid grid-cols-2 gap-1.5">
                          {CUSTOM_WIDTH_PRESETS.map((w) => {
                            const active = settings.customMaxWidth === w.value
                            return (
                              <button
                                key={w.label}
                                type="button"
                                aria-pressed={active}
                                disabled={isCompressing}
                                onClick={() => updateSettings({ customMaxWidth: w.value })}
                                className={`min-h-[44px] rounded border font-mono text-[11px] transition-colors sm:min-h-[30px] ${
                                  active
                                    ? 'border-white/[0.16] bg-[#17191F] text-[#F4F4F5]'
                                    : 'border-white/[0.06] bg-[#111216] text-[#71717A] hover:text-[#A1A1AA]'
                                }`}
                              >
                                {w.label}
                              </button>
                            )
                          })}
                        </div>
                      </fieldset>
                    </div>
                  )}

                  <SizeLimitControl
                    value={settings.targetBytes}
                    disabled={isCompressing}
                    onChange={(targetBytes) => updateSettings({ targetBytes, minQuality: undefined })}
                    hint={pick(
                      'Kualitas turun dulu, baru piksel. Mode Auto simpan ke JPG (latar transparan jadi putih).',
                      'Quality drops first, then pixels. Auto mode saves as JPG (transparency becomes white).',
                    )}
                  />

                  {/* Format Strategy */}
                  <fieldset disabled={isCompressing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">
                      {pick('Format Hasil', 'Output Format')}
                    </legend>
                    <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                      {FORMAT_STRATEGY_OPTIONS.map((opt) => {
                        const active = settings.formatStrategy === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateSettings({ formatStrategy: opt.value })}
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
                    {canEncodeWebp() ? (
                      <p className="font-mono text-[10px] text-[#71717A]">
                        {pick(
                          'Auto: foto JPG, HEIC, dan BMP jadi JPG; PNG, WebP, AVIF, dan GIF jadi WebP supaya transparansinya tetap.',
                          'Auto: JPG, HEIC, and BMP photos become JPG; PNG, WebP, AVIF, and GIF become WebP to keep transparency.',
                        )}
                      </p>
                    ) : (
                      settings.formatStrategy !== 'image/jpeg' && <WebpFallbackNote />
                    )}
                  </fieldset>

                  <FilenameInput
                    id="compress-img-filename-input"
                    testId="compress-img-filename-input"
                    value={outputBaseName}
                    onChange={setOutputBaseName}
                    extension={singleItem ? getItemExt(singleItem) : 'zip'}
                    fallbackBase={fallbackBase}
                    timestampDate={completedAt ? new Date(completedAt) : undefined}
                    disabled={isCompressing}
                    batchCount={isBatch ? items.length : undefined}
                    batchItemExt={isBatch ? outputExts[0] : undefined}
                    extraHint={
                      isBatch
                        ? outputExts.length > 1
                          ? pick(
                              `Kosongkan untuk menjaga nama asli; ekstensi mengikuti format tiap foto (.${outputExts.join(', .')}).`,
                              `Leave blank to keep original names; the extension follows each photo's format (.${outputExts.join(', .')}).`,
                            )
                          : pick(
                              'Kosongkan untuk menjaga nama asli tiap file; isi nama baru untuk penomoran otomatis (-01, -02, …).',
                              'Leave blank to keep original filenames; enter a name for automatic numbering (-01, -02, …).',
                            )
                        : undefined
                    }
                  />
                </div>

                <div className="space-y-2 border-t border-white/[0.08] p-3.5 lg:p-4">
                  <button
                    type="button"
                    id="compressor-start-btn"
                    disabled={isCompressing || isImporting || items.length === 0}
                    onClick={compressAll}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A] sm:min-h-[40px]"
                  >
                    {isCompressing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        <span>{pick('Mengompresi…', 'Compressing…')}</span>
                      </>
                    ) : (
                      <span>
                        {pick(
                          `Kompres ${targetItems.length} Gambar`,
                          `Compress ${targetItems.length} Image(s)`,
                        )}
                      </span>
                    )}
                  </button>

                  {isCompressing && (
                    <button
                      type="button"
                      onClick={cancelCompression}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[34px]"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>{pick('Batalkan', 'Cancel')}</span>
                    </button>
                  )}
                  <p className="text-[10px] leading-relaxed text-[#71717A]">
                    {pick(
                      'Info foto (EXIF, lokasi, tanggal) tidak ikut tersimpan, kecuali pada file yang dipakai apa adanya karena sudah optimal.',
                      'Photo info (EXIF, location, date) is not saved, except in files kept unchanged because they are already optimal.',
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
                ? `${totalDelta} · ${formatBytes(totals.completedOutputBytes)}${
                    totals.missedTargetCount > 0
                      ? pick(` · ${totals.missedTargetCount} lewat batas`, ` · ${totals.missedTargetCount} over limit`)
                      : ''
                  }`
                : presetLabel
            }
            actionLabel={
              canDownload
                ? hasOneResult
                  ? pick('Unduh', 'Download')
                  : pick('Unduh ZIP', 'Download ZIP')
                : pick(`Kompres (${targetItems.length})`, `Compress (${targetItems.length})`)
            }
            onAction={canDownload ? downloadResults : compressAll}
            disabled={isImporting || items.length === 0 || isZipping}
            isLoading={isCompressing || isZipping}
            loadingLabel={isZipping ? 'ZIP…' : pick('Kompres…', 'Compress…')}
            onCancel={isCompressing ? cancelCompression : undefined}
          />
        </div>
      )}
    </div>
  )
}

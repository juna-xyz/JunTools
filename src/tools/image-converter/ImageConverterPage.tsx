import {
  AlertCircle,
  Archive,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { Dropzone } from '../../components/ui/Dropzone'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { compareByteSizes, formatBytes } from '../../core/format'
import { getPasteShortcutLabel } from '../../core/platform'
import { useWakeLock } from '../../core/useWakeLock'
import type { OutputImageMime } from '../../workers/image-process.types'
import { useClipboardPaste } from '../jpg-to-pdf/hooks/useClipboardPaste'
import { useImageConverter } from './hooks/useImageConverter'
import type { ResizeOption } from './types'

const OUTPUT_FORMAT_OPTIONS: ReadonlyArray<{ value: OutputImageMime; label: string }> = [
  { value: 'image/jpeg', label: 'JPG' },
  { value: 'image/png', label: 'PNG' },
  { value: 'image/webp', label: 'WebP' },
]

const RESIZE_OPTIONS: ReadonlyArray<{ value: ResizeOption; label: string }> = [
  { value: 'original', label: 'Original' },
  { value: '1920', label: '1920px' },
  { value: '1280', label: '1280px' },
]

function formatShortTarget(mime: OutputImageMime): string {
  if (mime === 'image/png') return 'PNG'
  if (mime === 'image/webp') return 'WebP'
  return 'JPG'
}

export default function ImageConverterPage() {
  const {
    items,
    completedItems,
    rejectedFiles,
    settings,
    totals,
    isImporting,
    isProcessing,
    isZipping,
    progress,
    workerError,
    addFiles,
    removeItem,
    updateSettings,
    dismissRejected,
    clearRejected,
    clearAll,
    convertAll,
    cancelProcessing,
    downloadSingle,
    downloadAllZip,
  } = useImageConverter()

  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)
  const wakeLockActive = useWakeLock(isProcessing || isZipping)

  useClipboardPaste(addFiles, !isProcessing)

  useEffect(() => {
    document.title = 'Image Converter (HEIC, WebP, PNG, JPG) — JunTools'
  }, [])

  const hasItems = items.length > 0
  const isLosslessPng = settings.outputMime === 'image/png'
  const totalComparison =
    completedItems.length > 0
      ? compareByteSizes(totals.completedInputBytes, totals.completedOutputBytes)
      : null

  return (
    <div className={`space-y-6 ${hasItems ? 'pb-24 md:pb-0' : ''}`}>
      {/* Compact Header */}
      <header className="flex flex-col gap-1 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-baseline sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-[#F4F4F5] sm:text-2xl">
            Image Converter
          </h1>
          <p className="text-xs text-[#A1A1AA] sm:text-sm">
            Konversi HEIC, HEIF, WebP, AVIF, BMP, GIF, JPG, &amp; PNG ke JPG, PNG, atau WebP secara
            lokal.
          </p>
        </div>

        {hasItems && (
          <div className="hidden sm:block">
            <PrivacyBadge variant="compact" />
          </div>
        )}
      </header>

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
              <span>{rejectedFiles.length} file dilewati</span>
            </div>
            <button
              type="button"
              onClick={clearRejected}
              className="inline-flex min-h-[44px] items-center rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] sm:min-h-[28px] sm:px-2"
            >
              Tutup Semua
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
                  aria-label={`Tutup peringatan untuk ${entry.fileName}`}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded text-[#71717A] hover:text-[#F4F4F5] sm:min-h-[28px] sm:min-w-[28px]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {workerError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{workerError}</span>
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
            title={`Tarik gambar HEIC, WebP, AVIF, PNG, atau JPG ke sini, atau tempel dengan ${getPasteShortcutLabel()}`}
            subtitle="HEIC · HEIF · WebP · AVIF · BMP · GIF · JPG · PNG"
            ariaLabel="Pilih atau tarik gambar untuk dikonversi"
          />
          <div className="flex justify-center">
            <PrivacyBadge />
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
                label={`Mengonversi ${progress.current} dari ${progress.total}...`}
                sublabel={progress.fileName || 'Memproses di Web Worker'}
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          {completedItems.length > 0 && !isProcessing && totalComparison && (
            <div
              data-testid="converter-summary-banner"
              className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#F4F4F5]">
                  {completedItems.length} gambar selesai dikonversi ke{' '}
                  {formatShortTarget(settings.outputMime)}
                </p>
                <p className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                  {formatBytes(totals.completedInputBytes)} →{' '}
                  <span className="text-[#F4F4F5]">{formatBytes(totals.completedOutputBytes)}</span>{' '}
                  <span className="text-[#71717A]">({totalComparison.summary})</span>
                </p>
              </div>

              <button
                type="button"
                id="converter-download-zip-btn"
                disabled={isZipping}
                onClick={downloadAllZip}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:opacity-50 sm:min-h-[36px]"
              >
                {isZipping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Archive className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>Download All (.zip)</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start">
            {/* Left ~70%: Toolbar + Append + Conversion Queue */}
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs tabular-nums text-[#F4F4F5]">
                    {items.length} gambar · {formatBytes(totals.inputBytes)}
                  </span>
                  {isImporting && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#A1A1AA]">
                      <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                      <span>memuat…</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  id="converter-clear-all-btn"
                  disabled={isProcessing}
                  onClick={clearAll}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>Hapus Semua</span>
                </button>
              </div>

              <Dropzone
                id="converter-append-dropzone"
                compact
                onFilesSelected={addFiles}
                disabled={isProcessing}
                accept="image/*,.heic,.heif"
                compactTitle="Tambah gambar"
                compactHint={`tarik ke sini, pilih file, atau tempel ${getPasteShortcutLabel()}`}
              />

              <ul data-testid="converter-item-list" className="space-y-2">
                {items.map((item) => {
                  const delta = item.output
                    ? compareByteSizes(item.size, item.output.size)
                    : null

                  return (
                    <li
                      key={item.id}
                      data-testid="converter-item-row"
                      className="animate-enter-up flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#111216] p-3 transition-colors hover:border-white/[0.14] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/[0.06] ${
                            item.sourceMime === 'image/png' || item.sourceMime === 'image/webp'
                              ? 'checker-preview'
                              : 'bg-[#0A0A0C]'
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
                                    delta.direction === 'smaller'
                                      ? 'text-emerald-400'
                                      : 'text-[#A1A1AA]'
                                  }
                                >
                                  ({delta.direction === 'smaller'
                                    ? `-${delta.percentChange}%`
                                    : delta.direction === 'larger'
                                      ? `+${delta.percentChange}%`
                                      : '0%'}
                                  )
                                </span>
                              </>
                            )}
                          </div>

                          {item.error && <p className="text-[11px] text-red-400">{item.error}</p>}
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
                              <span>Unduh</span>
                            </button>
                            <ShareFileButton
                              compact
                              blob={item.output.blob}
                              fileName={item.output.fileName}
                              label="Bagikan"
                            />
                          </>
                        )}

                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => removeItem(item.id)}
                          aria-label={`Hapus ${item.name}`}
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
            <aside aria-label="Pengaturan Konversi" className="w-full lg:sticky lg:top-[72px]">
              <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
                <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
                  <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
                    Pengaturan Output
                  </h2>
                  <span className="font-mono text-[11px] text-[#71717A]">
                    {formatShortTarget(settings.outputMime)}
                  </span>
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
                      <p className="text-xs font-semibold text-[#F4F4F5]">Pengaturan Output</p>
                      <p className="truncate font-mono text-[11px] text-[#71717A]">
                        {formatShortTarget(settings.outputMime)} ·{' '}
                        {isLosslessPng ? 'Lossless' : `${settings.qualityPercent}%`} ·{' '}
                        {settings.resize === 'original' ? 'Original' : `Max ${settings.resize}px`}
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
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">Format Output</legend>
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
                        Area transparan otomatis diisi latar putih (#FFFFFF).
                      </p>
                    )}
                  </fieldset>

                  {/* Quality Slider (50% - 100%) */}
                  <fieldset disabled={isProcessing || isLosslessPng} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="converter-quality-slider" className="text-[11px] font-medium text-[#A1A1AA]">
                        Kualitas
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
                      className="w-full accent-[#38BDF8] disabled:opacity-40"
                    />
                    <div className="flex justify-between font-mono text-[10px] text-[#71717A]">
                      <span>50%</span>
                      <span>100%</span>
                    </div>
                  </fieldset>

                  {/* Resize */}
                  <fieldset disabled={isProcessing} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-[#A1A1AA]">Resize (Sisi Terpanjang)</legend>
                    <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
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
                        <span>Mengonversi…</span>
                      </>
                    ) : (
                      <span>
                        Konversi {items.length} Gambar ke {formatShortTarget(settings.outputMime)}
                      </span>
                    )}
                  </button>

                  {isProcessing && (
                    <button
                      type="button"
                      onClick={cancelProcessing}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5]"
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
            summary={`${items.length} gambar · ${formatBytes(totals.inputBytes)}`}
            subsummary={
              completedItems.length > 0
                ? `${completedItems.length} siap (${formatBytes(totals.completedOutputBytes)})`
                : `Output ${formatShortTarget(settings.outputMime)}`
            }
            actionLabel={
              completedItems.length > 0 && !isProcessing
                ? 'Unduh ZIP'
                : `Konversi ${formatShortTarget(settings.outputMime)}`
            }
            onAction={
              completedItems.length > 0 && !isProcessing ? downloadAllZip : convertAll
            }
            disabled={isImporting || items.length === 0 || isZipping}
            isLoading={isProcessing || isZipping}
            loadingLabel={isZipping ? 'ZIP…' : 'Proses…'}
            onCancel={isProcessing ? cancelProcessing : undefined}
          />
        </div>
      )}
    </div>
  )
}

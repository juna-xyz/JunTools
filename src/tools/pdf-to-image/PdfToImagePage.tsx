import {
  AlertCircle,
  Archive,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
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
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { formatBytes } from '../../core/format'
import { toFile } from '../../core/handoff'
import { useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import { usePdfToImage } from './hooks/usePdfToImage'
import type { PdfImageOutputFormat, PdfRenderScale } from './types'

const FORMAT_OPTIONS: ReadonlyArray<{ value: PdfImageOutputFormat; label: string }> = [
  { value: 'image/jpeg', label: 'JPG' },
  { value: 'image/png', label: 'PNG' },
]

const SCALE_OPTIONS: ReadonlyArray<{
  value: PdfRenderScale
  labelId: string
  labelEn: string
  hint: string
}> = [
  { value: 1, labelId: '1x Cepat', labelEn: '1x Fast', hint: '72 DPI' },
  { value: 2, labelId: '2x Tajam', labelEn: '2x Sharp', hint: '144 DPI' },
  { value: 3, labelId: '3x Tinggi', labelEn: '3x High', hint: '216 DPI' },
]

export default function PdfToImagePage() {
  const { pick } = useT()
  const {
    pdfInfo,
    settings,
    outputBaseName,
    fallbackBase,
    pageLabel,
    setOutputBaseName,
    parsedRange,
    targetPageNumbers,
    renderedPages,
    completedAt,
    hasStaleResult,
    totalRenderedBytes,
    isLoadingPdf,
    isRendering,
    isZipping,
    progress,
    error,
    loadFile,
    updateSettings,
    renderPages,
    cancelRender,
    reset,
    getPageOutputFileName,
    downloadSingle,
    downloadAllZip,
  } = usePdfToImage()

  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)
  const wakeLockActive = useWakeLock(isRendering || isZipping)

  const canRender = Boolean(pdfInfo && !isRendering && targetPageNumbers.length > 0)
  const canDownloadMobile = renderedPages.length > 0 && !isRendering && !hasStaleResult
  const formatLabel = settings.format === 'image/png' ? 'PNG' : 'JPG'
  const ext = settings.format === 'image/png' ? 'png' : 'jpg'
  const mobileSummaryText = `${formatLabel} · ${settings.scale}x · ${
    settings.selectionMode === 'all'
      ? pick('Semua', 'All')
      : settings.rangeExpression || pick('Rentang', 'Range')
  }`

  return (
    <div className={`space-y-6 ${pdfInfo ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel="PDF"
        title="PDF to Image"
        description={pick(
          'Render halaman dokumen PDF menjadi gambar JPG atau PNG resolusi tinggi langsung di browser.',
          'Render PDF document pages into high-resolution JPG or PNG images inside your browser.',
        )}
        rightSlot={
          pdfInfo ? (
            <div className="hidden sm:block">
              <PrivacyBadge variant="compact" />
            </div>
          ) : undefined
        }
      />

      <IncomingFiles onFiles={loadFile} hasFiles={Boolean(pdfInfo)} />

      {error && (
        <div
          role="alert"
          data-testid="pdf2img-error-banner"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-zinc-100"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!pdfInfo ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="pdf2img-dropzone"
            multiple={false}
            disabled={isLoadingPdf}
            onFilesSelected={loadFile}
            accept="application/pdf,.pdf"
            title={
              isLoadingPdf
                ? pick('Membaca halaman PDF…', 'Reading PDF pages…')
                : pick(
                    'Tarik 1 file PDF ke sini atau pilih dokumen dari perangkat',
                    'Drop 1 PDF file here or choose from device',
                  )
            }
            subtitle={pick(
              'PDF → JPG / PNG · Skala 1x, 2x, 3x · Unduh satuan atau ZIP',
              'PDF → JPG / PNG · 1x, 2x, 3x scale · Download individually or ZIP',
            )}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {isRendering && progress && (
            <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <ProgressBar
                current={progress.current}
                total={progress.total}
                label={pick(
                  `Merender halaman ${progress.current} dari ${progress.total}...`,
                  `Rendering page ${progress.current} of ${progress.total}...`,
                )}
                sublabel={pick(
                  `Halaman PDF #${progress.pageNumber} · Skala ${settings.scale}x (${formatLabel})`,
                  `PDF Page #${progress.pageNumber} · ${settings.scale}x scale (${formatLabel})`,
                )}
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          {renderedPages.length > 0 && !isRendering && (
            <div
              data-testid="pdf2img-summary-banner"
              className="space-y-3 rounded-lg border border-white/[0.14] bg-[#111216] p-4"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-zinc-50">
                      {pick(
                        `${renderedPages.length} halaman selesai dirender ke ${renderedPages[0].format === 'image/png' ? 'PNG' : 'JPG'}`,
                        `${renderedPages.length} ${renderedPages.length === 1 ? 'page' : 'pages'} rendered to ${renderedPages[0].format === 'image/png' ? 'PNG' : 'JPG'}`,
                      )}
                    </p>
                    <CompletedTimestampBadge timestamp={completedAt} />
                  </div>
                  <p className="font-mono text-xs tabular-nums text-zinc-400">
                    {pick('Total ukuran gambar:', 'Total image size:')}{' '}
                    <span className="text-zinc-100">{formatBytes(totalRenderedBytes)}</span>
                  </p>
                </div>

                <button
                  type="button"
                  id="pdf2img-download-zip-btn"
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
              <ContinueWith
                kind="image"
                count={renderedPages.length}
                files={() => renderedPages.map((item) => toFile(item.blob, getPageOutputFileName(item)))}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start">
            {/* Left ~70%: Loaded PDF Info + Rendered Thumbnail Grid */}
            <div className="min-w-0 space-y-4">
              <div
                data-testid="pdf2img-loaded-card"
                className="animate-enter-up flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111216] p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="h-5 w-5 shrink-0 text-zinc-100" strokeWidth={1.5} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-50" title={pdfInfo.name}>
                      {pdfInfo.name}
                    </p>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-zinc-400">
                      <span data-testid="pdf2img-total-pages">
                        {pdfInfo.pageCount} {pick('halaman', 'pages')}
                      </span>{' '}
                      · {formatBytes(pdfInfo.size)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  id="pdf2img-change-file-btn"
                  disabled={isRendering}
                  onClick={reset}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white/[0.16] hover:text-zinc-50 disabled:opacity-40 sm:min-h-[34px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{pick('Ganti PDF', 'Change PDF')}</span>
                </button>
              </div>

              {renderedPages.length > 0 ? (
                <div
                  data-testid="pdf2img-output-grid"
                  className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
                >
                  {renderedPages.map((item) => (
                    <article
                      key={item.pageNumber}
                      data-testid="pdf2img-output-card"
                      className="animate-enter-up flex flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216] transition-colors hover:border-white/[0.16]"
                    >
                      <div className="flex items-center justify-between border-b border-white/[0.06] px-2.5 py-1.5 font-mono">
                        <span className="text-xs font-medium text-zinc-100">
                          #{item.pageNumber}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          {item.format === 'image/png' ? 'PNG' : 'JPG'}
                        </span>
                      </div>

                      <div
                        data-theme-preserve="dark"
                        className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-[#0A0A0C] p-2"
                      >
                        <img
                          src={item.thumbnailUrl}
                          alt={pick(`Halaman ${item.pageNumber}`, `Page ${item.pageNumber}`)}
                          loading="lazy"
                          decoding="async"
                          className="max-h-full max-w-full rounded-[2px] object-contain"
                        />
                      </div>

                      <div className="space-y-2 border-t border-white/[0.06] p-2.5">
                        <p className="flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums text-zinc-500">
                          <span>
                            {item.width}×{item.height}
                          </span>
                          <span>{formatBytes(item.size)}</span>
                        </p>

                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            data-testid="pdf2img-download-single"
                            title={pick(
                              `Unduh ${getPageOutputFileName(item)}`,
                              `Download ${getPageOutputFileName(item)}`,
                            )}
                            onClick={() => downloadSingle(item)}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/[0.20] sm:min-h-[32px]"
                          >
                            <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                            <span>{pick('Unduh', 'Download')}</span>
                          </button>
                          <ShareFileButton
                            compact
                            blob={item.blob}
                            fileName={getPageOutputFileName(item)}
                            label={pick('Bagikan', 'Share')}
                          />
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                !isRendering && (
                  <div className="rounded-lg border border-dashed border-white/[0.08] bg-[#111216]/60 px-6 py-10 text-center text-xs text-zinc-400">
                    {pick(
                      'Pilih format & resolusi di panel pengaturan lalu tekan Render Halaman untuk menghasilkan gambar.',
                      'Choose format & scale in the settings panel, then click Render Pages to export images.',
                    )}
                  </div>
                )
              )}
            </div>

            {/* Right ~30%: Sticky Desktop Inspector / Collapsible Mobile Accordion */}
            <aside
              aria-label={pick('Pengaturan PDF to Image', 'PDF to Image Settings')}
              className="w-full lg:sticky lg:top-[72px]"
            >
              <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
                <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
                  <h2 className="text-xs font-semibold tracking-wide text-zinc-100 uppercase">
                    {pick('Pengaturan Render', 'Render Settings')}
                  </h2>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {targetPageNumbers.length} {pick('hal.', 'pgs')}
                  </span>
                </div>

                <button
                  type="button"
                  id="pdf2img-mobile-settings-toggle"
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
                        {pick('Pengaturan Render', 'Render Settings')}
                      </p>
                      <p className="truncate font-mono text-[11px] text-zinc-500">
                        {mobileSummaryText}
                      </p>
                    </div>
                  </div>
                  {mobileSettingsOpen ? (
                    <ChevronUp className="h-4 w-4 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </button>

                <div
                  className={`${mobileSettingsOpen ? 'block border-t border-white/[0.08]' : 'hidden'} space-y-4 p-4 lg:block lg:border-t-0`}
                >
                  {/* Page Selection */}
                  <fieldset disabled={isRendering} className="space-y-2">
                    <legend className="text-[11px] font-medium text-zinc-400">
                      {pick('Halaman', 'Pages')}
                    </legend>
                    <div className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                      <button
                        type="button"
                        id="pdf2img-pages-all"
                        aria-pressed={settings.selectionMode === 'all'}
                        onClick={() => updateSettings({ selectionMode: 'all' })}
                        className={`min-h-[44px] rounded text-xs font-medium transition-colors sm:min-h-[32px] ${
                          settings.selectionMode === 'all'
                            ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]'
                            : 'text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        {pick('Semua', 'All')} ({pdfInfo.pageCount})
                      </button>
                      <button
                        type="button"
                        id="pdf2img-pages-range"
                        aria-pressed={settings.selectionMode === 'range'}
                        onClick={() => updateSettings({ selectionMode: 'range' })}
                        className={`min-h-[44px] rounded text-xs font-medium transition-colors sm:min-h-[32px] ${
                          settings.selectionMode === 'range'
                            ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]'
                            : 'text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        {pick('Rentang', 'Range')}
                      </button>
                    </div>

                    {settings.selectionMode === 'range' && (
                      <div className="space-y-1">
                        <input
                          id="pdf2img-range-input"
                          type="text"
                          value={settings.rangeExpression}
                          disabled={isRendering}
                          onChange={(e) => updateSettings({ rangeExpression: e.target.value })}
                          placeholder={pick('Contoh: 1-3, 5', 'Example: 1-3, 5')}
                          className={`min-h-[44px] w-full rounded-md border bg-[#0A0A0C] px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none sm:min-h-[34px] ${
                            parsedRange && !parsedRange.valid
                              ? 'border-red-500/50'
                              : 'border-white/[0.08] focus:border-[#38BDF8]'
                          }`}
                        />
                        {parsedRange && (
                          <p
                            data-testid="pdf2img-range-status"
                            className={`font-mono text-[11px] ${
                              parsedRange.valid ? 'text-zinc-400' : 'text-red-400'
                            }`}
                          >
                            {parsedRange.valid
                              ? `${parsedRange.pages.length} ${pick('halaman dipilih', 'pages selected')}`
                              : parsedRange.error}
                          </p>
                        )}
                      </div>
                    )}
                  </fieldset>

                  {/* Format */}
                  <fieldset disabled={isRendering} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-zinc-400">
                      {pick('Format Gambar', 'Image Format')}
                    </legend>
                    <div className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                      {FORMAT_OPTIONS.map((opt) => {
                        const active = settings.format === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            id={`pdf2img-format-${opt.label.toLowerCase()}`}
                            aria-pressed={active}
                            onClick={() => updateSettings({ format: opt.value })}
                            className={`min-h-[44px] rounded text-xs font-medium transition-colors sm:min-h-[32px] ${
                              active
                                ? 'bg-[#17191F] text-zinc-50 ring-1 ring-white/[0.12]'
                                : 'text-zinc-500 hover:text-zinc-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>

                  {/* Scale / Resolution */}
                  <fieldset disabled={isRendering} className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-zinc-400">
                      {pick('Resolusi Render', 'Render Resolution')}
                    </legend>
                    <div className="space-y-1.5">
                      {SCALE_OPTIONS.map((opt) => {
                        const active = settings.scale === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            id={`pdf2img-scale-${opt.value}x`}
                            aria-pressed={active}
                            onClick={() => updateSettings({ scale: opt.value })}
                            className={`flex min-h-[44px] w-full items-center justify-between rounded-md border px-3 py-2 text-left transition-colors sm:min-h-[38px] ${
                              active
                                ? 'border-white/[0.16] bg-[#17191F]'
                                : 'border-white/[0.06] bg-[#0A0A0C] hover:border-white/[0.12]'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-xs font-medium ${
                                  active ? 'text-zinc-50' : 'text-zinc-400'
                                }`}
                              >
                                {pick(opt.labelId, opt.labelEn)}
                              </span>
                              <span className="font-mono text-[10px] text-zinc-500">
                                {opt.hint}
                              </span>
                            </div>
                            <span
                              aria-hidden="true"
                              className={`h-2 w-2 rounded-full ${
                                active ? 'bg-[#38BDF8]' : 'border border-white/[0.16]'
                              }`}
                            />
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>

                  {/* Output Filename */}
                  <FilenameInput
                    id="pdf-to-img-filename-input"
                    testId="pdf-to-img-filename-input"
                    value={outputBaseName}
                    onChange={setOutputBaseName}
                    extension={renderedPages.length > 1 ? 'zip' : ext}
                    fallbackBase={fallbackBase}
                    timestampDate={completedAt ? new Date(completedAt) : undefined}
                    label={pick('Nama File Output', 'Output Filename')}
                    disabled={isRendering || isZipping}
                    batchCount={targetPageNumbers.length}
                    batchItemExt={ext}
                    batchPrefixLabel={pageLabel}
                  />
                </div>

                {/* Desktop CTA (hidden on mobile where StickyMobileBar handles primary action) */}
                <div className="hidden space-y-2 border-t border-white/[0.08] p-4 md:block">
                  <button
                    type="button"
                    id="pdf2img-start-btn"
                    disabled={!canRender}
                    onClick={renderPages}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-zinc-500"
                  >
                    {isRendering ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        <span>{pick('Merender…', 'Rendering…')}</span>
                      </>
                    ) : (
                      <span>
                        {pick(
                          `Render ${targetPageNumbers.length} Halaman ke ${formatLabel}`,
                          `Render ${targetPageNumbers.length} ${targetPageNumbers.length === 1 ? 'Page' : 'Pages'} to ${formatLabel}`,
                        )}
                      </span>
                    )}
                  </button>

                  {isRendering && (
                    <button
                      type="button"
                      onClick={cancelRender}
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
            summary={`${targetPageNumbers.length} ${pick('halaman', 'pages')} · ${formatLabel} ${settings.scale}x`}
            subsummary={
              canDownloadMobile
                ? `${pick('Selesai', 'Done')} (${formatBytes(totalRenderedBytes)})`
                : pdfInfo.name
            }
            actionLabel={
              canDownloadMobile ? pick('Unduh ZIP', 'Download ZIP') : `Render ${formatLabel}`
            }
            onAction={canDownloadMobile ? downloadAllZip : renderPages}
            disabled={canDownloadMobile ? isZipping : !canRender}
            isLoading={isRendering || isZipping}
            loadingLabel={isZipping ? 'ZIP…' : 'Render…'}
            onCancel={isRendering ? cancelRender : undefined}
          />
        </div>
      )}
    </div>
  )
}

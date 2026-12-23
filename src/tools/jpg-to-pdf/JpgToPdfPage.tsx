import {
  AlertCircle,
  ArrowDownAZ,
  ArrowUpZA,
  Loader2,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { Dropzone } from '../../components/ui/Dropzone'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { WakeLockNotice } from '../../components/ui/WakeLockNotice'
import { formatBytes } from '../../core/format'
import { getPasteShortcutLabel } from '../../core/platform'
import { useT } from '../../core/preferences'
import { useWakeLock } from '../../core/useWakeLock'
import { ImageGrid } from './components/ImageGrid'
import { PdfResultBanner } from './components/PdfResultBanner'
import { PdfSettingsPanel } from './components/PdfSettingsPanel'
import { SoftWarningBanner } from './components/SoftWarningBanner'
import { useClipboardPaste } from './hooks/useClipboardPaste'
import { useJpgToPdf } from './hooks/useJpgToPdf'

export default function JpgToPdfPage() {
  const { locale, pick } = useT()
  const {
    items,
    rejectedFiles,
    settings,
    outputFileName,
    defaultBaseName,
    safeOutputFileName,
    setOutputFileName,
    isImporting,
    isConverting,
    progress,
    result,
    conversionError,
    totalInputBytes,
    showSoftWarning,
    exceedsSizeThreshold,
    exceedsMobileFileCount,
    addFiles,
    removeItem,
    rotateItem,
    reorderItems,
    sortByName,
    updateSettings,
    dismissRejectedFile,
    clearRejectedFiles,
    clearAll,
    convertToPdf,
    cancelConversion,
    downloadResult,
  } = useJpgToPdf()

  const wakeLockActive = useWakeLock(isConverting)
  useClipboardPaste(addFiles, !isConverting)

  useEffect(() => {
    document.title =
      locale === 'en'
        ? 'Image to PDF (JPG/PNG/WebP/HEIC) — JunFiles | JunTools'
        : 'Image to PDF (JPG/PNG/WebP/HEIC) — JunFiles | JunTools'
  }, [locale])

  const progressLabel = (() => {
    if (!progress) return ''
    if (progress.stage === 'loading-engine') {
      return pick('Menyiapkan mesin PDF lokal…', 'Preparing local PDF engine…')
    }
    if (progress.stage === 'saving-pdf') {
      return pick(
        `Menyusun dokumen PDF (${progress.total} halaman)…`,
        `Building PDF document (${progress.total} pages)…`,
      )
    }
    return pick(
      `Memproses ${progress.current} dari ${progress.total}...`,
      `Processing ${progress.current} of ${progress.total}...`,
    )
  })()

  const hasItems = items.length > 0

  return (
    <div className={`space-y-6 ${hasItems ? 'pb-24 md:pb-0' : ''}`}>
      {/* Compact Tool Header */}
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel="PDF"
        title="Image to PDF"
        description={pick(
          'Gabungkan gambar JPG, PNG, WebP, & HEIC (foto iPhone) menjadi satu dokumen PDF di browser.',
          'Combine JPG, PNG, WebP & HEIC (iPhone) photos into a single PDF document inside your browser.',
        )}
        rightSlot={
          hasItems ? (
            <div className="hidden sm:block">
              <PrivacyBadge variant="compact" />
            </div>
          ) : undefined
        }
      />

      {/* Isolated Per-File Validation / Corrupt File Errors */}
      {rejectedFiles.length > 0 && (
        <section
          role="alert"
          data-testid="rejected-files-panel"
          className="rounded-lg border border-red-500/25 bg-[#111216] p-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F4F4F5]">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-red-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>
                {pick(
                  `${rejectedFiles.length} file dilewati (file valid tetap diproses)`,
                  `${rejectedFiles.length} file(s) skipped (valid files kept)`,
                )}
              </span>
            </div>
            <button
              type="button"
              id="clear-rejected-files-btn"
              onClick={clearRejectedFiles}
              className="inline-flex min-h-[44px] items-center rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] sm:min-h-[28px] sm:px-2"
            >
              {pick('Tutup Semua', 'Dismiss All')}
            </button>
          </div>

          <ul className="mt-2.5 space-y-1.5">
            {rejectedFiles.map((entry) => (
              <li
                key={entry.id}
                data-testid="rejected-file-item"
                className="flex items-start justify-between gap-3 rounded-md border border-white/[0.06] bg-[#0A0A0C] px-2.5 py-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate font-mono text-[#F4F4F5]">
                    {entry.fileName}
                    {entry.size > 0 && (
                      <span className="ml-2 text-[#71717A]">({formatBytes(entry.size)})</span>
                    )}
                  </p>
                  <p className="text-[11px] text-[#A1A1AA]">{entry.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissRejectedFile(entry.id)}
                  aria-label={pick(
                    `Tutup peringatan untuk ${entry.fileName}`,
                    `Dismiss warning for ${entry.fileName}`,
                  )}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded text-[#71717A] transition-colors hover:bg-[#17191F] hover:text-[#F4F4F5] sm:min-h-[28px] sm:min-w-[28px]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Conversion Worker Error */}
      {conversionError && (
        <div
          role="alert"
          data-testid="conversion-error"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{conversionError}</span>
        </div>
      )}

      {/* EMPTY STATE: Centered Dropzone + 1-line muted privacy note, zero clutter */}
      {!hasItems ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="main-image-dropzone"
            onFilesSelected={addFiles}
            disabled={isConverting}
            accept="image/*,.heic,.heif"
            title={isImporting ? pick('Membuka gambar…', 'Opening images…') : pick(
              `Tarik gambar JPG, PNG, WebP, atau HEIC ke sini, pilih file, atau tempel dengan ${getPasteShortcutLabel()}`,
              `Drop JPG, PNG, WebP or HEIC images here, browse files, or paste with ${getPasteShortcutLabel()}`,
            )}
            subtitle={pick(
              'JPG · PNG · WebP · HEIC/HEIF (iPhone) · Tanpa batas jumlah file',
              'JPG · PNG · WebP · HEIC/HEIF (iPhone) · Unlimited images',
            )}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        /* ACTIVE WORKSPACE: Clean 2-Column Inspector Layout (~70% Queue / ~30% Settings) */
        <div className="space-y-4">
          {showSoftWarning && (
            <SoftWarningBanner
              totalBytes={totalInputBytes}
              fileCount={items.length}
              exceedsSizeThreshold={exceedsSizeThreshold}
              exceedsMobileFileCount={exceedsMobileFileCount}
              currentCompression={settings.compression}
              disabled={isConverting}
              onSelectCompression={(compression) => updateSettings({ compression })}
            />
          )}

          {isConverting && progress && (
            <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <ProgressBar
                current={progress.current}
                total={progress.total}
                label={progressLabel}
                sublabel={
                  progress.fileName
                    ? progress.fileName
                    : pick('Memproses secara sekuensial di Web Worker', 'Processing sequentially in Web Worker')
                }
                indeterminate={
                  progress.stage === 'loading-engine' || progress.stage === 'saving-pdf'
                }
              />
              <WakeLockNotice active={wakeLockActive} />
            </div>
          )}

          {result && (
            <PdfResultBanner
              result={result}
              outputFileName={outputFileName}
              defaultBaseName={defaultBaseName}
              onChangeFileName={setOutputFileName}
              onDownload={downloadResult}
              onClearAll={clearAll}
            />
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start">
            {/* Left ~70%: Toolbar + Append Strip + Thumbnail Grid */}
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2">
                <div className="flex items-center gap-2">
                  <span
                    data-testid="queue-summary"
                    className="font-mono text-xs tabular-nums text-[#F4F4F5]"
                  >
                    {items.length} {pick('gambar', 'images')} · {formatBytes(totalInputBytes)}
                  </span>
                  {isImporting && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#A1A1AA]">
                      <Loader2
                        className="h-3 w-3 animate-spin"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>{pick('memvalidasi…', 'validating…')}</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    id="sort-az-btn"
                    disabled={isConverting || items.length < 2}
                    onClick={() => sortByName('asc')}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                  >
                    <ArrowDownAZ className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>A–Z</span>
                  </button>

                  <button
                    type="button"
                    id="sort-za-btn"
                    disabled={isConverting || items.length < 2}
                    onClick={() => sortByName('desc')}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                  >
                    <ArrowUpZA className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Z–A</span>
                  </button>

                  <button
                    type="button"
                    id="toolbar-clear-all-btn"
                    disabled={isConverting}
                    onClick={clearAll}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Hapus Semua', 'Clear All')}</span>
                  </button>
                </div>
              </div>

              <Dropzone
                id="append-image-dropzone"
                compact
                onFilesSelected={addFiles}
                disabled={isConverting}
              />

              <ImageGrid
                items={items}
                disabled={isConverting}
                onReorder={reorderItems}
                onRotate={rotateItem}
                onRemove={removeItem}
              />
            </div>

            {/* Right ~30%: Sticky Inspector Panel (Desktop) / Compact Collapsible Panel (Mobile) */}
            <div className="space-y-3">
              <PdfSettingsPanel
                settings={settings}
                outputFileName={outputFileName}
                defaultBaseName={defaultBaseName}
                fileCount={items.length}
                isConverting={isConverting}
                disabled={isImporting}
                onUpdateSettings={updateSettings}
                onChangeFileName={setOutputFileName}
                onConvert={convertToPdf}
                onCancel={cancelConversion}
              />
              <div className="flex justify-center sm:hidden">
                <PrivacyBadge />
              </div>
            </div>
          </div>

          <StickyMobileBar
            summary={`${items.length} ${pick('gambar', 'images')} · ${formatBytes(totalInputBytes)}`}
            subsummary={
              result
                ? `${safeOutputFileName} (${formatBytes(result.outputSize)})`
                : `${settings.pageSize.toUpperCase()} · ${settings.compression}`
            }
            actionLabel={
              result && !isConverting
                ? pick('Unduh PDF', 'Download PDF')
                : pick('Konversi PDF', 'Convert PDF')
            }
            onAction={result && !isConverting ? downloadResult : convertToPdf}
            disabled={items.length === 0 || isImporting}
            isLoading={isConverting}
            loadingLabel={pick('Membuat…', 'Building…')}
            onCancel={isConverting ? cancelConversion : undefined}
          />
        </div>
      )}
    </div>
  )
}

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
import { Dropzone } from '../../components/ui/Dropzone'
import { GlassCard } from '../../components/ui/GlassCard'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { formatBytes } from '../../core/format'
import { ImageGrid } from './components/ImageGrid'
import { PdfResultBanner } from './components/PdfResultBanner'
import { PdfSettingsPanel } from './components/PdfSettingsPanel'
import { SoftWarningBanner } from './components/SoftWarningBanner'
import { useClipboardPaste } from './hooks/useClipboardPaste'
import { useJpgToPdf } from './hooks/useJpgToPdf'

export default function JpgToPdfPage() {
  const {
    items,
    rejectedFiles,
    settings,
    outputFileName,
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

  useClipboardPaste(addFiles, !isConverting)

  useEffect(() => {
    document.title = 'JPG/PNG to PDF Converter — JunTools'
  }, [])

  const progressLabel = (() => {
    if (!progress) return ''
    if (progress.stage === 'loading-engine') {
      return 'Menyiapkan mesin PDF lokal…'
    }
    if (progress.stage === 'saving-pdf') {
      return `Menyusun dokumen PDF (${progress.total} halaman)…`
    }
    return `Memproses ${progress.current} dari ${progress.total}...`
  })()

  return (
    <div className="space-y-6">
      {/* Tool Page Header */}
      <section className="flex flex-col gap-4 border-b border-slate-800/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-50 sm:text-3xl">
            JPG/PNG to PDF Converter
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-400">
            Gabungkan gambar JPG &amp; PNG menjadi dokumen PDF tanpa batas file. Susun urutan dengan
            drag-and-drop, putar halaman, dan pilih kompresi siap unggah LMS.
          </p>
        </div>

        <PrivacyBadge className="self-start sm:self-auto" />
      </section>

      {/* Isolated Per-File Validation / Corrupt File Errors */}
      {rejectedFiles.length > 0 && (
        <section
          role="alert"
          data-testid="rejected-files-panel"
          className="rounded-2xl border border-rose-500/35 bg-rose-500/[0.08] p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>
                {rejectedFiles.length} file dilewati (file valid lainnya tetap diproses)
              </span>
            </div>
            <button
              type="button"
              id="clear-rejected-files-btn"
              onClick={clearRejectedFiles}
              className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/20"
            >
              Tutup Semua
            </button>
          </div>

          <ul className="mt-3 space-y-2">
            {rejectedFiles.map((entry) => (
              <li
                key={entry.id}
                data-testid="rejected-file-item"
                className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/20 bg-[#0B0F19]/75 px-3 py-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate font-mono font-semibold text-rose-100">
                    {entry.fileName}
                    {entry.size > 0 && (
                      <span className="ml-2 font-normal text-rose-300/75">
                        ({formatBytes(entry.size)})
                      </span>
                    )}
                  </p>
                  <p className="text-rose-200/85">{entry.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissRejectedFile(entry.id)}
                  aria-label={`Tutup peringatan untuk ${entry.fileName}`}
                  className="shrink-0 rounded-md p-1 text-rose-300/80 transition-colors hover:bg-rose-500/20 hover:text-rose-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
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
          className="flex items-center gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{conversionError}</span>
        </div>
      )}

      {/* Non-Blocking Soft Warning (>100MB or >50 mobile files) */}
      {showSoftWarning && (
        <SoftWarningBanner
          totalBytes={totalInputBytes}
          fileCount={items.length}
          exceedsSizeThreshold={exceedsSizeThreshold}
          exceedsMobileFileCount={exceedsMobileFileCount}
          currentCompression={settings.compression}
          onSelectCompression={(compression) => updateSettings({ compression })}
        />
      )}

      {/* Real-Time Worker Progress Bar */}
      {isConverting && progress && (
        <GlassCard variant="glass" className="border-[#38BDF8]/30 p-4 sm:p-5">
          <ProgressBar
            current={progress.current}
            total={progress.total}
            label={progressLabel}
            sublabel={
              progress.fileName
                ? `File aktif: ${progress.fileName}`
                : 'Berjalan di background Web Worker agar antarmuka tetap responsif 60fps'
            }
            indeterminate={progress.stage === 'loading-engine' || progress.stage === 'saving-pdf'}
          />
        </GlassCard>
      )}

      {/* Completed PDF Download & Comparison Banner */}
      {result && (
        <PdfResultBanner
          result={result}
          outputFileName={outputFileName}
          onChangeFileName={setOutputFileName}
          onDownload={downloadResult}
          onClearAll={clearAll}
        />
      )}

      {/* Main Workspace: Queue Left + Settings Right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-4">
          {items.length === 0 ? (
            <Dropzone
              id="main-image-dropzone"
              onFilesSelected={addFiles}
              disabled={isConverting}
            />
          ) : (
            <>
              {/* Queue Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-[#111827]/75 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span
                    data-testid="queue-summary"
                    className="font-mono text-xs font-semibold tabular-nums text-slate-200 sm:text-sm"
                  >
                    {items.length} gambar · {formatBytes(totalInputBytes)}
                  </span>
                  {isImporting && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8]/15 px-2.5 py-0.5 text-xs font-medium text-[#38BDF8]">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      <span>Memvalidasi…</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="sort-az-btn"
                    disabled={isConverting || items.length < 2}
                    onClick={() => sortByName('asc')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#38BDF8]/50 hover:text-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowDownAZ className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sort A–Z</span>
                  </button>

                  <button
                    type="button"
                    id="sort-za-btn"
                    disabled={isConverting || items.length < 2}
                    onClick={() => sortByName('desc')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#38BDF8]/50 hover:text-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowUpZA className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sort Z–A</span>
                  </button>

                  <button
                    type="button"
                    id="toolbar-clear-all-btn"
                    disabled={isConverting}
                    onClick={clearAll}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:border-rose-500/45 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bersihkan Semua</span>
                  </button>
                </div>
              </div>

              {/* Compact Append Dropzone (adds images without resetting queue) */}
              <Dropzone
                id="append-image-dropzone"
                compact
                onFilesSelected={addFiles}
                disabled={isConverting}
              />

              {/* Reorderable Responsive Thumbnail Grid */}
              <ImageGrid
                items={items}
                disabled={isConverting}
                onReorder={reorderItems}
                onRotate={rotateItem}
                onRemove={removeItem}
              />
            </>
          )}
        </div>

        {/* Responsive PDF Configuration Panel */}
        <PdfSettingsPanel
          settings={settings}
          outputFileName={outputFileName}
          fileCount={items.length}
          isConverting={isConverting}
          disabled={isImporting}
          onUpdateSettings={updateSettings}
          onChangeFileName={setOutputFileName}
          onConvert={convertToPdf}
          onCancel={cancelConversion}
        />
      </div>
    </div>
  )
}

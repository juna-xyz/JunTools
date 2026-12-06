import {
  AlertCircle,
  Archive,
  Check,
  Download,
  FileText,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react'
import { useEffect } from 'react'
import { PrivacyBadge } from '../../components/layout/PrivacyBadge'
import { ToolHeader } from '../../components/layout/ToolHeader'
import { Dropzone } from '../../components/ui/Dropzone'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { ShareFileButton } from '../../components/ui/ShareFileButton'
import { StickyMobileBar } from '../../components/ui/StickyMobileBar'
import { sanitizePdfFileName } from '../../core/download'
import { formatBytes } from '../../core/format'
import { useT } from '../../core/preferences'
import { useSplitPdf } from './hooks/useSplitPdf'

export default function SplitPdfPage() {
  const { locale, pick } = useT()
  const {
    pdf,
    mode,
    rangeExpression,
    outputFileName,
    setOutputFileName,
    parsedRange,
    isLoadingFile,
    isProcessing,
    progress,
    result,
    error,
    loadFile,
    changeMode,
    updateRangeExpression,
    executeSplit,
    cancelProcessing,
    reset,
    downloadResult,
  } = useSplitPdf()

  useEffect(() => {
    document.title =
      locale === 'en'
        ? 'Split & Extract PDF — JunFiles | JunTools'
        : 'Split & Extract PDF — JunFiles | JunTools'
  }, [locale])

  const applyOddPages = () => {
    if (!pdf) return
    const odd: number[] = []
    for (let i = 1; i <= pdf.pageCount; i += 2) odd.push(i)
    updateRangeExpression(odd.join(', '))
  }

  const applyEvenPages = () => {
    if (!pdf) return
    const even: number[] = []
    for (let i = 2; i <= pdf.pageCount; i += 2) even.push(i)
    updateRangeExpression(even.length > 0 ? even.join(', ') : '1')
  }

  const canRun = Boolean(
    pdf &&
      !isProcessing &&
      (mode === 'all' || (parsedRange !== null && parsedRange.valid)),
  )

  return (
    <div className={`space-y-6 ${pdf ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel="PDF"
        title="Split & Extract PDF"
        description={pick(
          'Ekstrak rentang halaman tertentu atau pecah seluruh halaman PDF menjadi file terpisah (.zip).',
          'Extract specific page ranges or split every PDF page into separate documents (.zip).',
        )}
        rightSlot={
          pdf ? (
            <div className="hidden sm:block">
              <PrivacyBadge variant="compact" />
            </div>
          ) : undefined
        }
      />

      {error && (
        <div
          role="alert"
          data-testid="split-error-banner"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!pdf ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="split-pdf-dropzone"
            multiple={false}
            disabled={isLoadingFile}
            onFilesSelected={loadFile}
            accept="application/pdf,.pdf"
            title={
              isLoadingFile
                ? pick('Membaca struktur halaman PDF…', 'Reading PDF page structure…')
                : pick(
                    'Tarik 1 file PDF ke sini atau pilih dokumen dari perangkat',
                    'Drop 1 PDF file here or choose from device',
                  )
            }
            subtitle={pick(
              'PDF · Extract rentang (1-3, 5, 8-10) atau Split All Pages ke .zip',
              'PDF · Extract ranges (1-3, 5, 8-10) or Split All Pages into .zip',
            )}
            ariaLabel={pick(
              'Pilih satu file PDF untuk dipisahkan',
              'Choose one PDF file to split',
            )}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="mx-auto max-w-3xl space-y-4">
          {/* Loaded PDF Header Card */}
          <div
            data-testid="split-loaded-pdf"
            className="animate-enter-up flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111216] p-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <FileText
                className="h-5 w-5 shrink-0 text-[#F4F4F5]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#F4F4F5]" title={pdf.name}>
                  {pdf.name}
                </p>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-[#A1A1AA]">
                  <span data-testid="split-total-pages">
                    {pdf.pageCount} {pick('halaman', 'pages')}
                  </span>{' '}
                  · {formatBytes(pdf.size)}
                </p>
              </div>
            </div>

            <button
              type="button"
              id="split-change-file-btn"
              disabled={isProcessing}
              onClick={reset}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[34px]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>{pick('Ganti PDF', 'Change PDF')}</span>
            </button>
          </div>

          {isProcessing && progress && (
            <div className="rounded-lg border border-white/[0.08] bg-[#111216] p-4">
              <ProgressBar
                current={progress.current}
                total={progress.total}
                label={progress.label}
                indeterminate={progress.current === 0}
              />
            </div>
          )}

          {result && (
            <div
              data-testid="split-result-banner"
              className="rounded-lg border border-white/[0.14] bg-[#111216] p-4"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                      <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <p className="text-sm font-medium text-[#F4F4F5]">
                      {result.kind === 'pdf'
                        ? pick(
                            `PDF hasil ekstraksi siap (${result.pageCount} halaman)`,
                            `Extracted PDF ready (${result.pageCount} pages)`,
                          )
                        : pick(
                            `${result.pageCount} halaman dipisahkan ke arsip ZIP`,
                            `${result.pageCount} pages split into ZIP archive`,
                          )}
                    </p>
                  </div>
                  <p className="pl-7 font-mono text-xs text-[#A1A1AA]">
                    {result.kind === 'pdf'
                      ? sanitizePdfFileName(outputFileName || result.fileName)
                      : result.fileName}{' '}
                    · {formatBytes(result.outputSize)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="split-download-btn"
                    onClick={downloadResult}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px] sm:flex-none"
                  >
                    {result.kind === 'zip' ? (
                      <Archive className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>
                      {result.kind === 'zip'
                        ? pick('Unduh ZIP', 'Download ZIP')
                        : pick('Unduh PDF', 'Download PDF')}
                    </span>
                  </button>
                  <ShareFileButton
                    id="split-share-btn"
                    blob={result.blob}
                    fileName={
                      result.kind === 'pdf'
                        ? sanitizePdfFileName(outputFileName || result.fileName)
                        : result.fileName
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {/* Mode & Controls Panel */}
          <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
            <div className="space-y-5 p-4 sm:p-5">
              {/* Mode Switcher */}
              <fieldset disabled={isProcessing} className="space-y-1.5">
                <legend className="text-[11px] font-medium text-[#A1A1AA]">
                  {pick('Mode Pemisahan', 'Split Mode')}
                </legend>
                <div className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
                  <button
                    type="button"
                    id="split-mode-range"
                    aria-pressed={mode === 'range'}
                    onClick={() => changeMode('range')}
                    className={`min-h-[44px] rounded text-xs font-medium transition-colors sm:min-h-[34px] ${
                      mode === 'range'
                        ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                        : 'text-[#71717A] hover:text-[#A1A1AA]'
                    }`}
                  >
                    {pick('Extract Range (1 PDF)', 'Extract Range (1 PDF)')}
                  </button>
                  <button
                    type="button"
                    id="split-mode-all"
                    aria-pressed={mode === 'all'}
                    onClick={() => changeMode('all')}
                    className={`min-h-[44px] rounded text-xs font-medium transition-colors sm:min-h-[34px] ${
                      mode === 'all'
                        ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                        : 'text-[#71717A] hover:text-[#A1A1AA]'
                    }`}
                  >
                    {pick('Split All Pages (.zip)', 'Split All Pages (.zip)')}
                  </button>
                </div>
              </fieldset>

              {mode === 'range' ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="split-range-input"
                        className="text-[11px] font-medium text-[#A1A1AA]"
                      >
                        {pick('Rentang Halaman', 'Page Range')} (1–{pdf.pageCount})
                      </label>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={applyOddPages}
                          className="min-h-[44px] rounded border border-white/[0.08] bg-[#17191F] px-3 font-mono text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[26px] sm:px-2 sm:text-[10px]"
                        >
                          {pick('Ganjil', 'Odd')}
                        </button>
                        {pdf.pageCount >= 2 && (
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={applyEvenPages}
                            className="min-h-[44px] rounded border border-white/[0.08] bg-[#17191F] px-3 font-mono text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[26px] sm:px-2 sm:text-[10px]"
                          >
                            {pick('Genap', 'Even')}
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      id="split-range-input"
                      type="text"
                      value={rangeExpression}
                      disabled={isProcessing}
                      onChange={(e) => updateRangeExpression(e.target.value)}
                      placeholder={pick('Contoh: 1-3, 5, 8-10', 'Example: 1-3, 5, 8-10')}
                      className={`min-h-[44px] w-full rounded-md border bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none sm:min-h-[36px] ${
                        parsedRange && !parsedRange.valid
                          ? 'border-red-500/50 focus:border-red-400'
                          : 'border-white/[0.08] focus:border-[#38BDF8]'
                      }`}
                    />

                    {/* Real-time validation status */}
                    {parsedRange && (
                      <p
                        data-testid="split-range-validation"
                        className={`font-mono text-[11px] ${
                          parsedRange.valid ? 'text-[#A1A1AA]' : 'text-red-400'
                        }`}
                      >
                        {parsedRange.valid
                          ? `${parsedRange.pages.length} ${pick('halaman terpilih', 'pages selected')}: ${parsedRange.pages
                              .slice(0, 14)
                              .join(', ')}${parsedRange.pages.length > 14 ? ', …' : ''}`
                          : parsedRange.error}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="split-filename-input"
                      className="block text-[11px] font-medium text-[#A1A1AA]"
                    >
                      {pick('Nama File Output', 'Output Filename')}
                    </label>
                    <input
                      id="split-filename-input"
                      type="text"
                      value={outputFileName}
                      disabled={isProcessing}
                      onChange={(e) => setOutputFileName(e.target.value)}
                      className="min-h-[44px] w-full rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none sm:min-h-[36px]"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-white/[0.06] bg-[#0A0A0C] p-3.5 text-xs text-[#A1A1AA]">
                  {pick(
                    `Setiap halaman (1 hingga ${pdf.pageCount}) akan disimpan menjadi file PDF individual lalu dikemas otomatis ke dalam satu arsip .zip secara lokal.`,
                    `Every page (1 through ${pdf.pageCount}) will be saved as its own PDF file and bundled automatically into one .zip archive locally.`,
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-white/[0.08] p-4">
              <button
                type="button"
                id="split-start-btn"
                disabled={!canRun}
                onClick={executeSplit}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A] sm:min-h-[40px]"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                    <span>{pick('Memproses…', 'Processing…')}</span>
                  </>
                ) : mode === 'range' ? (
                  <span>
                    {pick(
                      `Ekstrak ${parsedRange?.valid ? `${parsedRange.pages.length} Halaman` : 'Halaman'} ke PDF`,
                      `Extract ${parsedRange?.valid ? `${parsedRange.pages.length} Pages` : 'Pages'} to PDF`,
                    )}
                  </span>
                ) : (
                  <span>
                    {pick(`Pecah ${pdf.pageCount} Halaman ke ZIP`, `Split ${pdf.pageCount} Pages to ZIP`)}
                  </span>
                )}
              </button>

              {isProcessing && (
                <button
                  type="button"
                  onClick={cancelProcessing}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[34px]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{pick('Batalkan', 'Cancel')}</span>
                </button>
              )}
            </div>
          </div>

          <StickyMobileBar
            summary={`${pdf.pageCount} ${pick('halaman', 'pages')} · ${mode === 'range' ? 'Extract' : 'Split All'}`}
            subsummary={result ? `${pick('Siap', 'Ready')} (${formatBytes(result.outputSize)})` : pdf.name}
            actionLabel={
              result && !isProcessing
                ? result.kind === 'zip'
                  ? pick('Unduh ZIP', 'Download ZIP')
                  : pick('Unduh PDF', 'Download PDF')
                : mode === 'range'
                  ? pick('Ekstrak PDF', 'Extract PDF')
                  : pick('Pecah ke ZIP', 'Split to ZIP')
            }
            onAction={result && !isProcessing ? downloadResult : executeSplit}
            disabled={!result && !canRun}
            isLoading={isProcessing}
            loadingLabel={pick('Proses…', 'Working…')}
            onCancel={isProcessing ? cancelProcessing : undefined}
          />
        </div>
      )}
    </div>
  )
}

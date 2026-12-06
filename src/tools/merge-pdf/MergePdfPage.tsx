import { move } from '@dnd-kit/helpers'
import { DragDropProvider } from '@dnd-kit/react'
import {
  AlertCircle,
  ArrowDownAZ,
  ArrowUpZA,
  Check,
  Download,
  Loader2,
  RotateCcw,
  Trash2,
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
import { PdfFileRow } from './components/PdfFileRow'
import { useMergePdf } from './hooks/useMergePdf'

export default function MergePdfPage() {
  const { locale, pick } = useT()
  const {
    items,
    rejectedFiles,
    outputFileName,
    setOutputFileName,
    totals,
    isImporting,
    isMerging,
    progress,
    result,
    mergeError,
    addFiles,
    removeItem,
    reorderItems,
    sortByName,
    dismissRejected,
    clearRejected,
    clearAll,
    mergeAll,
    cancelMerge,
    downloadResult,
  } = useMergePdf()

  useEffect(() => {
    document.title = locale === 'en' ? 'Merge PDF — JunFiles | JunTools' : 'Merge PDF — JunFiles | JunTools'
  }, [locale])

  const hasItems = items.length > 0
  const sanitizedPreview = sanitizePdfFileName(outputFileName)

  return (
    <div className={`space-y-6 ${hasItems ? 'pb-24 md:pb-0' : ''}`}>
      <ToolHeader
        suiteName="JunFiles"
        categoryLabel="PDF"
        title="Merge PDF"
        description={pick(
          'Susun urutan dan gabungkan beberapa dokumen PDF menjadi satu file secara lokal di browser.',
          'Reorder and combine multiple PDF documents into one single file locally in your browser.',
        )}
        rightSlot={
          hasItems ? (
            <div className="hidden sm:block">
              <PrivacyBadge variant="compact" />
            </div>
          ) : undefined
        }
      />

      {rejectedFiles.length > 0 && (
        <section
          role="alert"
          data-testid="merge-rejected-panel"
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

      {mergeError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-red-500/25 bg-[#111216] px-3.5 py-3 text-xs text-[#F4F4F5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.5} aria-hidden="true" />
          <span>{mergeError}</span>
        </div>
      )}

      {!hasItems ? (
        <section className="mx-auto max-w-2xl space-y-4 pt-2 sm:pt-6">
          <Dropzone
            id="merge-pdf-dropzone"
            onFilesSelected={addFiles}
            disabled={isMerging}
            accept="application/pdf,.pdf"
            title={pick(
              'Tarik beberapa file PDF ke sini atau pilih file dari perangkat',
              'Drop multiple PDF files here or browse from device',
            )}
            subtitle={pick(
              'PDF · Validasi signature %PDF- · Tanpa batas jumlah dokumen',
              'PDF · %PDF- signature verification · Unlimited documents',
            )}
            ariaLabel={pick(
              'Pilih atau tarik file PDF untuk digabungkan',
              'Choose or drop PDF files to merge',
            )}
          />
          <div className="flex justify-center">
            <PrivacyBadge />
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {isMerging && progress && (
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
              data-testid="merge-result-banner"
              className="rounded-lg border border-white/[0.14] bg-[#111216] p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                      <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <p className="text-sm font-medium text-[#F4F4F5]">
                      {pick(
                        `${result.fileCount} PDF berhasil digabungkan (${result.pageCount} halaman)`,
                        `${result.fileCount} PDFs merged cleanly (${result.pageCount} pages)`,
                      )}
                    </p>
                  </div>
                  <p className="pl-7 font-mono text-xs tabular-nums text-[#A1A1AA]">
                    {pick('Total input', 'Total input')} {formatBytes(result.inputSize)} →{' '}
                    {pick('Hasil', 'Output')}{' '}
                    <span className="text-[#F4F4F5]">{formatBytes(result.outputSize)}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="merge-download-btn"
                    onClick={downloadResult}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[36px] sm:flex-none"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{pick('Unduh PDF', 'Download PDF')}</span>
                  </button>
                  <ShareFileButton
                    id="merge-share-btn"
                    blob={result.blob}
                    fileName={sanitizedPreview}
                  />
                  <button
                    type="button"
                    onClick={clearAll}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[36px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Bersihkan', 'Clear')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_316px] lg:items-start">
            {/* Left ~70%: Toolbar + Append + Sortable PDF List */}
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs tabular-nums text-[#F4F4F5]">
                    {items.length} file · {totals.pages} {pick('halaman', 'pages')} ·{' '}
                    {formatBytes(totals.bytes)}
                  </span>
                  {isImporting && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#A1A1AA]">
                      <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                      <span>{pick('membaca…', 'reading…')}</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    id="merge-sort-az-btn"
                    disabled={isMerging || items.length < 2}
                    onClick={() => sortByName('asc')}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                  >
                    <ArrowDownAZ className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>A–Z</span>
                  </button>
                  <button
                    type="button"
                    id="merge-sort-za-btn"
                    disabled={isMerging || items.length < 2}
                    onClick={() => sortByName('desc')}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                  >
                    <ArrowUpZA className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Z–A</span>
                  </button>
                  <button
                    type="button"
                    disabled={isMerging}
                    onClick={clearAll}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-2.5 text-xs font-medium text-[#A1A1AA] hover:border-red-500/30 hover:text-red-400 disabled:opacity-40 sm:min-h-[30px] sm:px-2"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>{pick('Hapus Semua', 'Clear All')}</span>
                  </button>
                </div>
              </div>

              <Dropzone
                id="merge-append-dropzone"
                compact
                onFilesSelected={addFiles}
                disabled={isMerging}
                accept="application/pdf,.pdf"
                compactTitle={pick('Tambah PDF', 'Add PDFs')}
                compactHint={pick('tarik dokumen PDF tambahan ke sini', 'drop additional PDF files here')}
              />

              <DragDropProvider
                onDragEnd={(event) => {
                  if (event.canceled) return
                  const reordered = move(items, event)
                  if (reordered !== items) {
                    reorderItems(reordered)
                  }
                }}
              >
                <ul data-testid="merge-pdf-list" className="space-y-2">
                  {items.map((item, idx) => (
                    <PdfFileRow
                      key={item.id}
                      item={item}
                      index={idx}
                      disabled={isMerging}
                      onRemove={removeItem}
                    />
                  ))}
                </ul>
              </DragDropProvider>
            </div>

            {/* Right ~30%: Sticky Inspector */}
            <aside
              aria-label={pick('Pengaturan Gabung PDF', 'Merge PDF Settings')}
              className="w-full lg:sticky lg:top-[72px]"
            >
              <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
                <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                  <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
                    {pick('Ringkasan Gabung', 'Merge Summary')}
                  </h2>
                  <span className="font-mono text-[11px] text-[#71717A]">
                    {totals.pages} {pick('hal.', 'pgs')}
                  </span>
                </div>

                <div className="space-y-4 p-4">
                  <dl className="grid grid-cols-2 gap-2 rounded-md border border-white/[0.06] bg-[#0A0A0C] p-3 font-mono text-xs">
                    <div>
                      <dt className="text-[10px] text-[#71717A]">
                        {pick('Dokumen', 'Documents')}
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#F4F4F5]">{items.length} PDF</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-[#71717A]">
                        {pick('Total Halaman', 'Total Pages')}
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#F4F4F5]">{totals.pages}</dd>
                    </div>
                  </dl>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="merge-filename-input"
                      className="block text-[11px] font-medium text-[#A1A1AA]"
                    >
                      {pick('Nama File Output', 'Output Filename')}
                    </label>
                    <input
                      id="merge-filename-input"
                      type="text"
                      value={outputFileName}
                      disabled={isMerging}
                      onChange={(e) => setOutputFileName(e.target.value)}
                      className="min-h-[44px] w-full rounded-md border border-white/[0.08] bg-[#0A0A0C] px-2.5 font-mono text-xs text-[#F4F4F5] focus:border-[#38BDF8] focus:outline-none disabled:opacity-50 sm:min-h-[34px]"
                    />
                    <p className="truncate font-mono text-[10px] text-[#71717A]">
                      Output: <span className="text-[#A1A1AA]">{sanitizedPreview}</span>
                    </p>
                  </div>

                  {items.length < 2 && (
                    <p className="text-[11px] text-[#71717A]">
                      {pick(
                        'Tambahkan minimal 1 file PDF lagi untuk mulai menggabungkan.',
                        'Add at least 1 more PDF file to start merging.',
                      )}
                    </p>
                  )}
                </div>

                <div className="space-y-2 border-t border-white/[0.08] p-3.5 lg:p-4">
                  <button
                    type="button"
                    id="merge-start-btn"
                    disabled={items.length < 2 || isMerging || isImporting}
                    onClick={mergeAll}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A] sm:min-h-[40px]"
                  >
                    {isMerging ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                        <span>{pick('Menggabungkan…', 'Merging…')}</span>
                      </>
                    ) : (
                      <span>{pick(`Gabungkan ${items.length} PDF`, `Merge ${items.length} PDFs`)}</span>
                    )}
                  </button>

                  {isMerging && (
                    <button
                      type="button"
                      onClick={cancelMerge}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] sm:min-h-[34px]"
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
            summary={`${items.length} PDF · ${totals.pages} ${pick('halaman', 'pages')}`}
            subsummary={
              result
                ? `${pick('Siap', 'Ready')} (${formatBytes(result.outputSize)})`
                : formatBytes(totals.bytes)
            }
            actionLabel={
              result && !isMerging
                ? pick('Unduh PDF', 'Download PDF')
                : pick(`Gabungkan ${items.length} PDF`, `Merge ${items.length} PDFs`)
            }
            onAction={result && !isMerging ? downloadResult : mergeAll}
            disabled={(!result && items.length < 2) || isImporting}
            isLoading={isMerging}
            loadingLabel={pick('Gabung…', 'Merging…')}
            onCancel={isMerging ? cancelMerge : undefined}
          />
        </div>
      )}
    </div>
  )
}

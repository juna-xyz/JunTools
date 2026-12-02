import { CheckCircle2, Download, RotateCcw } from 'lucide-react'
import { GlassCard } from '../../../components/ui/GlassCard'
import { sanitizePdfFileName } from '../../../core/download'
import { compareByteSizes, formatBytes } from '../../../core/format'
import type { PdfOutputResult } from '../types'

interface PdfResultBannerProps {
  result: PdfOutputResult
  outputFileName: string
  onChangeFileName: (name: string) => void
  onDownload: () => void
  onClearAll: () => void
}

export function PdfResultBanner({
  result,
  outputFileName,
  onChangeFileName,
  onDownload,
  onClearAll,
}: PdfResultBannerProps) {
  const comparison = compareByteSizes(result.inputSize, result.outputSize)
  const safeFileName = sanitizePdfFileName(outputFileName)

  return (
    <GlassCard
      variant="glass"
      data-testid="pdf-result-banner"
      className="border-emerald-500/35 bg-emerald-500/[0.06] p-4 sm:p-5"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-emerald-100">
                PDF Siap Diunduh ({result.pageCount} halaman)
              </h2>
              <p className="mt-0.5 text-xs text-emerald-200/80">
                Seluruh gambar berhasil digabungkan secara lokal di browser.
                {result.skippedCount > 0 && ` (${result.skippedCount} file korup dilewati)`}
              </p>
            </div>
          </div>

          {/* Input vs Output Size Comparison */}
          <div
            data-testid="size-comparison"
            className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/90 bg-[#0B0F19]/80 px-3 py-2 font-mono text-xs tabular-nums"
          >
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Input:</span>
              <span className="font-semibold text-slate-200">{formatBytes(result.inputSize)}</span>
            </div>
            <span className="text-slate-600" aria-hidden="true">
              →
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">PDF:</span>
              <span className="font-semibold text-emerald-300">{formatBytes(result.outputSize)}</span>
            </div>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                comparison.direction === 'smaller'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {comparison.summary}
            </span>
          </div>
        </div>

        {/* Editable filename + Download & Clear buttons */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <label
              htmlFor="result-filename-input"
              className="block text-[11px] font-semibold tracking-wide text-slate-300 uppercase"
            >
              Edit Nama File Sebelum Unduh
            </label>
            <input
              id="result-filename-input"
              type="text"
              value={outputFileName}
              onChange={(event) => onChangeFileName(event.target.value)}
              className="w-full rounded-xl border border-slate-700/90 bg-[#0B0F19]/90 px-3 py-2.5 font-mono text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="download-pdf-btn"
              onClick={onDownload}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-300 sm:flex-none"
              title={`Unduh ${safeFileName}`}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Unduh PDF</span>
            </button>

            <button
              type="button"
              id="result-clear-all-btn"
              onClick={onClearAll}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bersihkan Semua</span>
            </button>
          </div>
        </div>
      </div>
    </GlassCard>
  )
}

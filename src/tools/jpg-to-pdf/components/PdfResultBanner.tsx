import { Check, Download, RotateCcw } from 'lucide-react'
import { CompletedTimestampBadge } from '../../../components/ui/CompletedTimestampBadge'
import { ContinueWith } from '../../../components/ui/ContinueWith'
import { FilenameInput } from '../../../components/ui/FilenameInput'
import { ShareFileButton } from '../../../components/ui/ShareFileButton'
import { sanitizeFilename } from '../../../core/filename'
import { compareByteSizes, formatBytes } from '../../../core/format'
import { toFile } from '../../../core/handoff'
import { useAutoTimestamp, useT } from '../../../core/preferences'
import type { PdfOutputResult } from '../types'

interface PdfResultBannerProps {
  result: PdfOutputResult
  outputFileName: string
  defaultBaseName: string
  onChangeFileName: (name: string) => void
  onDownload: () => void
  onClearAll: () => void
}

export function PdfResultBanner({
  result,
  outputFileName,
  defaultBaseName,
  onChangeFileName,
  onDownload,
  onClearAll,
}: PdfResultBannerProps) {
  const { locale, pick } = useT()
  const { autoTimestamp } = useAutoTimestamp()
  const completionDate = new Date(result.generatedAt)
  const comparison = compareByteSizes(result.inputSize, result.outputSize, locale)
  const safeFileName = sanitizeFilename(outputFileName, 'pdf', {
    fallbackBase: defaultBaseName,
    includeTimestamp: autoTimestamp,
    timestampDate: completionDate,
  })

  return (
    <div
      data-testid="pdf-result-banner"
      className="rounded-lg border border-white/[0.14] bg-[#111216] p-4"
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
              <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-[#F4F4F5]">
              {pick('PDF siap diunduh', 'PDF ready to download')}{' '}
              <span className="font-mono text-xs text-[#A1A1AA]">
                ({result.pageCount} {pick('halaman', result.pageCount === 1 ? 'page' : 'pages')})
              </span>
            </p>
            <CompletedTimestampBadge timestamp={result.generatedAt} />
          </div>

          <div
            data-testid="size-comparison"
            className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[#A1A1AA]"
          >
            <span>{formatBytes(result.inputSize)}</span>
            <span className="text-[#71717A]" aria-hidden="true">
              →
            </span>
            <span className="font-medium text-[#F4F4F5]">{formatBytes(result.outputSize)}</span>
            <span className="rounded border border-white/[0.08] bg-[#17191F] px-1.5 py-0.5 text-[11px] text-[#A1A1AA]">
              {comparison.summary}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <FilenameInput
              id="result-filename-input"
              testId="result-filename-input"
              value={outputFileName}
              onChange={onChangeFileName}
              extension="pdf"
              fallbackBase={defaultBaseName}
              timestampDate={completionDate}
              label=""
              compact
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="download-pdf-btn"
              onClick={onDownload}
              title={pick(`Unduh ${safeFileName}`, `Download ${safeFileName}`)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[34px] sm:flex-none"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{pick('Unduh PDF', 'Download PDF')}</span>
            </button>

            <ShareFileButton id="share-pdf-btn" blob={result.blob} fileName={safeFileName} />

            <button
              type="button"
              id="result-clear-all-btn"
              onClick={onClearAll}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] sm:min-h-[34px]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>{pick('Bersihkan', 'Clear')}</span>
            </button>
          </div>
        </div>

        <ContinueWith kind="pdf" files={() => [toFile(result.blob, safeFileName)]} />
      </div>
    </div>
  )
}

import { AlertTriangle } from 'lucide-react'
import { formatBytes } from '../../../core/format'
import { useT } from '../../../core/preferences'
import type { CompressionPreset } from '../../../workers/image-pdf.types'

interface SoftWarningBannerProps {
  totalBytes: number
  fileCount: number
  exceedsSizeThreshold: boolean
  exceedsMobileFileCount: boolean
  currentCompression: CompressionPreset
  disabled: boolean
  onSelectCompression: (preset: CompressionPreset) => void
}

export function SoftWarningBanner({
  totalBytes,
  fileCount,
  exceedsSizeThreshold,
  exceedsMobileFileCount,
  currentCompression,
  disabled,
  onSelectCompression,
}: SoftWarningBannerProps) {
  const { pick } = useT()

  const reasons: string[] = []
  if (exceedsSizeThreshold) {
    reasons.push(`total ${formatBytes(totalBytes)} (> 100 MB)`)
  }
  if (exceedsMobileFileCount) {
    reasons.push(
      pick(`${fileCount} file di mobile (> 50)`, `${fileCount} files on mobile (> 50)`),
    )
  }

  return (
    <div
      role="alert"
      data-testid="soft-warning-banner"
      className="flex flex-col gap-3 rounded-lg border border-amber-500/25 bg-[#111216] px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <div className="space-y-0.5">
          <p className="font-medium text-[#F4F4F5]">
            {pick('Antrean besar', 'Large queue')} ({reasons.join(' · ')})
          </p>
          <p className="text-[#A1A1AA]">
            {pick(
              'Proses tetap berjalan tanpa batas. Disarankan memakai preset ',
              'Processing continues with no hard limit. Consider using ',
            )}
            <span className="text-[#F4F4F5]">{pick('Seimbang', 'Balanced')}</span>
            {pick(' atau ', ' or ')}
            <span className="text-[#F4F4F5]">{pick('Kecil / LMS', 'Small / LMS')}</span>
            {pick(' agar memori lebih ringan.', ' for lighter memory usage.')}
          </p>
        </div>
      </div>

      {currentCompression === 'original' && (
        <div className="flex shrink-0 items-center gap-2 pl-6 sm:pl-0">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectCompression('balanced')}
            className="inline-flex min-h-[44px] items-center rounded-md border border-white/[0.12] bg-[#17191F] px-3 py-1 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[30px] sm:px-2.5"
          >
            {pick('Seimbang', 'Balanced')}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectCompression('small')}
            className="inline-flex min-h-[44px] items-center rounded-md bg-[#F4F4F5] px-3 py-1 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[30px] sm:px-2.5"
          >
            {pick('Kecil / LMS', 'Small / LMS')}
          </button>
        </div>
      )}
    </div>
  )
}

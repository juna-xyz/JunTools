import { AlertTriangle } from 'lucide-react'
import { formatBytes } from '../../../core/format'
import type { CompressionPreset } from '../../../workers/image-pdf.types'

interface SoftWarningBannerProps {
  totalBytes: number
  fileCount: number
  exceedsSizeThreshold: boolean
  exceedsMobileFileCount: boolean
  currentCompression: CompressionPreset
  onSelectCompression: (preset: CompressionPreset) => void
}

export function SoftWarningBanner({
  totalBytes,
  fileCount,
  exceedsSizeThreshold,
  exceedsMobileFileCount,
  currentCompression,
  onSelectCompression,
}: SoftWarningBannerProps) {
  const reasons: string[] = []
  if (exceedsSizeThreshold) {
    reasons.push(`total input ${formatBytes(totalBytes)} melebihi 100 MB`)
  }
  if (exceedsMobileFileCount) {
    reasons.push(`${fileCount} file terdeteksi di perangkat mobile (> 50 file)`)
  }

  return (
    <div
      role="alert"
      data-testid="soft-warning-banner"
      className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3.5 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold text-amber-200">
            Antrean cukup besar ({reasons.join(' & ')})
          </p>
          <p className="text-xs leading-relaxed text-amber-100/80">
            Proses tetap bisa dilanjutkan tanpa batas. Untuk penggunaan RAM yang lebih lega dan hasil PDF lebih cepat,
            disarankan memakai preset <strong className="text-amber-100">Seimbang</strong> atau{' '}
            <strong className="text-amber-100">Kecil / LMS-Ready</strong>.
          </p>
        </div>
      </div>

      {currentCompression === 'original' && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 pl-8 sm:pl-0">
          <button
            type="button"
            onClick={() => onSelectCompression('balanced')}
            className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-400/25"
          >
            Pakai Seimbang
          </button>
          <button
            type="button"
            onClick={() => onSelectCompression('small')}
            className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-300"
          >
            Pakai Kecil (LMS)
          </button>
        </div>
      )}
    </div>
  )
}

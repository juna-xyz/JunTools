import { Clock } from 'lucide-react'
import { useEffect } from 'react'
import { announce } from '../../core/announce'
import { formatCompletedTimestamp } from '../../core/format'
import { useLocale } from '../../core/preferences'

export interface CompletedTimestampBadgeProps {
  timestamp: number | Date | null | undefined
  className?: string
  testId?: string
}

/**
 * Compact timestamp badge shown on tool result views so users can trace when
 * client-side processing completed in their local 24-hour time.
 */
export function CompletedTimestampBadge({
  timestamp,
  className = '',
  testId = 'completed-timestamp-badge',
}: CompletedTimestampBadgeProps) {
  const { locale } = useLocale()

  const time = timestamp instanceof Date ? timestamp.getTime() : timestamp

  useEffect(() => {
    if (time) announce(locale === 'en' ? 'Done. The result is ready.' : 'Selesai. Hasilnya sudah siap.')
    // Only a new result is worth announcing, not a language change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [time])

  if (timestamp === null || timestamp === undefined) {
    return null
  }

  const resolvedDate = timestamp instanceof Date ? timestamp : new Date(timestamp)
  if (Number.isNaN(resolvedDate.getTime())) {
    return null
  }

  const formatted = formatCompletedTimestamp(resolvedDate, locale)
  const prefix = locale === 'en' ? 'Completed' : 'Selesai'

  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-2 py-0.5 font-mono text-[11px] font-medium text-[#A1A1AA] ${className}`.trim()}
    >
      <Clock className="h-3 w-3 shrink-0 text-[#38BDF8]" strokeWidth={1.75} aria-hidden="true" />
      <span>
        {prefix} · {formatted}
      </span>
    </span>
  )
}

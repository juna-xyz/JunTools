import { Loader2, X } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../../core/preferences'

interface StickyMobileBarProps {
  summary: string
  subsummary?: string
  actionLabel: string
  onAction: () => void
  disabled?: boolean
  isLoading?: boolean
  loadingLabel?: string
  onCancel?: () => void
  testId?: string
}

/**
 * Thumb-friendly sticky bottom action bar rendered strictly on mobile viewports (`< md`)
 * once files enter a tool workspace, respecting iOS/Android safe-area insets.
 */
export function StickyMobileBar({
  summary,
  subsummary,
  actionLabel,
  onAction,
  disabled = false,
  isLoading = false,
  loadingLabel,
  onCancel,
  testId = 'sticky-mobile-bar',
}: StickyMobileBarProps) {
  const { pick } = useT()
  const resolvedLoadingLabel = loadingLabel ?? pick('Memproses…', 'Processing…')

  useEffect(() => {
    document.body.classList.add('has-sticky-mobile-bar')
    return () => document.body.classList.remove('has-sticky-mobile-bar')
  }, [])

  // Portal to <body>: inside <main> (its own z-10 stacking context) the later footer painted over the bar
  return createPortal(
    <div
      data-testid={testId}
      className="sticky-mobile-bar fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.12] bg-[#0A0A0C]/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-12px_32px_rgba(0,0,0,0.65)] backdrop-blur-sm md:hidden"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs font-medium tabular-nums text-[#F4F4F5]">
            {summary}
          </p>
          {subsummary && (
            <p className="truncate font-mono text-[11px] text-[#71717A]">{subsummary}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isLoading && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label={pick('Batalkan proses', 'Cancel processing')}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-white/[0.12] bg-[#17191F] text-[#A1A1AA] transition-colors hover:text-[#F4F4F5]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            disabled={disabled || isLoading}
            onClick={onAction}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A]"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                <span>{resolvedLoadingLabel}</span>
              </>
            ) : (
              <span>{actionLabel}</span>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

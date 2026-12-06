import { ExternalLink, X } from 'lucide-react'
import { useState } from 'react'
import { detectInAppBrowser } from '../../core/in-app-browser'
import { useT } from '../../core/preferences'

const DISMISS_STORAGE_KEY = 'juntools:inapp-banner-dismissed'

function wasDismissedThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Slim, dismissible Simplicity-styled warning banner rendered only when JunTools
 * is opened inside social/chat in-app WebViews (WhatsApp, Instagram, Facebook, LINE, TikTok)
 * where native `blob:` downloads may be restricted.
 */
export function InAppBrowserBanner() {
  const { pick } = useT()
  const [browserInfo] = useState(() => detectInAppBrowser())
  const [dismissed, setDismissed] = useState<boolean>(() => wasDismissedThisSession())

  if (!browserInfo || dismissed) {
    return null
  }

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, '1')
    } catch {
      // Ignore strict private-mode storage restrictions
    }
  }

  return (
    <div
      role="status"
      data-testid="in-app-browser-banner"
      data-in-app={browserInfo.appName}
      className="relative z-30 border-b border-white/[0.08] bg-[#111216]"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-xs text-[#A1A1AA]">
          <ExternalLink
            className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="leading-snug">
            <span className="font-medium text-[#F4F4F5]">({browserInfo.appName})</span>{' '}
            {pick(
              'Kamu membuka dari browser aplikasi. Jika unduhan tidak berjalan, buka di Safari atau Chrome.',
              'You are using an in-app browser. If downloads are blocked, open in Safari or Chrome.',
            )}
          </p>
        </div>

        <button
          type="button"
          id="dismiss-in-app-banner-btn"
          onClick={handleDismiss}
          aria-label={pick('Tutup peringatan browser aplikasi', 'Dismiss in-app browser warning')}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#17191F] hover:text-[#F4F4F5] sm:h-7 sm:w-7"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

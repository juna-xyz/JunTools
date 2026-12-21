import { Share, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { detectInAppBrowser } from '../../core/in-app-browser'
import { readRecentTools, useT } from '../../core/preferences'

const DISMISS_STORAGE_KEY = 'juntools.pwaInstallDismissed'
const IOS_TIP_DELAY_MS = 2500

/** Chromium-only event, not part of lib.dom. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function persistDismissed(): void {
  try {
    window.localStorage.setItem(DISMISS_STORAGE_KEY, '1')
  } catch {
    // Ignore storage failures in restricted browsing modes
  }
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** Real Safari on iPhone/iPad (incl. iPadOS posing as a Mac); other iOS browsers have a different share UI. */
function isIosSafari(): boolean {
  const ua = navigator.userAgent
  const isIos =
    /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return isIos && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
}

function isBlockedUpFront(): boolean {
  return wasDismissed() || isStandalone() || detectInAppBrowser() !== null
}

/**
 * Slim "install JunTools" card, shown only on the landing route so it never covers a tool's fixed
 * mobile action bar. Chromium offers the native prompt; iOS Safari gets a how-to tip instead.
 */
export function InstallPwaBanner() {
  const { pick } = useT()
  const { pathname } = useLocation()
  const [blocked, setBlocked] = useState(isBlockedUpFront)
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [showIosTip, setShowIosTip] = useState(false)

  useEffect(() => {
    if (blocked) return

    const handlePrompt = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => {
      persistDismissed()
      setInstallEvent(null)
      setBlocked(true)
    }
    window.addEventListener('beforeinstallprompt', handlePrompt)
    window.addEventListener('appinstalled', handleInstalled)

    const tipTimer = isIosSafari()
      ? window.setTimeout(() => setShowIosTip(true), IOS_TIP_DELAY_MS)
      : undefined

    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt)
      window.removeEventListener('appinstalled', handleInstalled)
      if (tipTimer !== undefined) window.clearTimeout(tipTimer)
    }
  }, [blocked])

  const install = async () => {
    if (!installEvent) return
    // A captured event can be prompted only once
    setInstallEvent(null)
    try {
      await installEvent.prompt()
      await installEvent.userChoice
    } catch {
      // Prompt refused or already used — nothing to recover
    }
  }

  const dismiss = () => {
    persistDismissed()
    setInstallEvent(null)
    setShowIosTip(false)
    setBlocked(true)
  }

  // Only offer installing to people who already used a tool once — never on the very first visit
  if (blocked || pathname !== '/' || (!installEvent && !showIosTip) || readRecentTools().length === 0) return null

  return (
    <div
      role="region"
      aria-label={pick('Pasang JunTools', 'Install JunTools')}
      data-testid="install-pwa-banner"
      className="animate-enter-up surface-elevated fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex items-start gap-2 rounded-lg py-2.5 pr-1.5 pl-3.5 sm:right-6 sm:left-auto sm:max-w-sm"
    >
      <div className="min-w-0 flex-1 space-y-2 py-1">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-[#F4F4F5]">
            {pick('Pasang JunTools di HP-mu', 'Install JunTools on your phone')}
          </p>
          {installEvent ? (
            <p className="text-xs text-[#A1A1AA]">
              {pick(
                'Buka lebih cepat & tetap jalan offline untuk tool tanpa AI.',
                'Opens faster and keeps working offline for the tools that need no AI.',
              )}
            </p>
          ) : (
            <p data-testid="install-pwa-ios-tip" className="text-xs text-[#A1A1AA]">
              {pick('Tambahkan ke Layar Utama: ketuk ikon Bagikan ', 'Add to Home Screen: tap the Share icon ')}
              <Share className="mx-0.5 inline h-3.5 w-3.5 align-text-bottom text-[#38BDF8]" strokeWidth={1.75} aria-hidden="true" />
              {pick(", lalu pilih 'Tambah ke Layar Utama'.", ", then choose 'Add to Home Screen'.")}
            </p>
          )}
        </div>
        {installEvent && (
          <button
            type="button"
            data-testid="install-pwa-button"
            onClick={() => void install()}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[36px]"
          >
            {pick('Pasang', 'Install')}
          </button>
        )}
      </div>
      <button
        type="button"
        data-testid="install-pwa-dismiss"
        aria-label={pick('Tutup dan jangan tampilkan lagi', 'Close and do not show again')}
        onClick={dismiss}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:h-8 sm:w-8"
      >
        <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  )
}

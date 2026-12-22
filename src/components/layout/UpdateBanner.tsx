import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { applyUpdate, useUpdateReady } from '../../core/app-update'
import { useT } from '../../core/preferences'

/** Slim bar shown once a new release has been downloaded. Reloading is always the user's choice. */
export function UpdateBanner() {
  const { pick } = useT()
  const updateReady = useUpdateReady()
  const [postponed, setPostponed] = useState(false)

  if (!updateReady || postponed) return null

  const buttonBase =
    'inline-flex min-h-[44px] items-center justify-center rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[32px]'

  return (
    <div
      role="status"
      data-testid="update-banner"
      className="relative z-30 border-b border-white/[0.08] bg-[#111216]"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 sm:px-6">
        <p className="flex min-w-0 flex-1 basis-56 items-center gap-2 text-xs leading-snug text-[#A1A1AA]">
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
          <span>
            {pick(
              'Versi baru JunTools sudah siap. Simpan dulu hasil yang belum diunduh.',
              'A new version of JunTools is ready. Save any results you have not downloaded first.',
            )}
          </span>
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-testid="update-later"
            onClick={() => setPostponed(true)}
            className={`${buttonBase} text-[#A1A1AA] hover:text-[#F4F4F5]`}
          >
            {pick('Nanti', 'Later')}
          </button>
          <button
            type="button"
            data-testid="update-reload"
            onClick={applyUpdate}
            className={`${buttonBase} bg-[#F4F4F5] text-[#0A0A0C] hover:bg-white`}
          >
            {pick('Muat ulang', 'Reload')}
          </button>
        </div>
      </div>
    </div>
  )
}

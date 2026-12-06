import { Monitor } from 'lucide-react'
import { useT } from '../../core/preferences'

interface WakeLockNoticeProps {
  active: boolean
}

/**
 * Minimal subtle status indicator shown inside active processing cards while
 * Screen Wake Lock is actively keeping the mobile/desktop screen awake.
 */
export function WakeLockNotice({ active }: WakeLockNoticeProps) {
  const { pick } = useT()
  if (!active) return null

  return (
    <p
      data-testid="wake-lock-status"
      className="mt-2.5 inline-flex items-center gap-1.5 font-mono text-[11px] text-[#71717A]"
    >
      <Monitor className="h-3 w-3 shrink-0 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
      <span>{pick('Menjaga layar tetap menyala...', 'Keeping screen awake...')}</span>
    </p>
  )
}

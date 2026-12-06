import { Lock } from 'lucide-react'
import { useT } from '../../core/preferences'

interface PrivacyBadgeProps {
  variant?: 'default' | 'compact'
  className?: string
}

export function PrivacyBadge({ variant = 'default', className = '' }: PrivacyBadgeProps) {
  const { pick } = useT()

  if (variant === 'compact') {
    return (
      <span
        role="status"
        data-testid="privacy-badge"
        className={`inline-flex items-center gap-1.5 font-mono text-xs text-[#71717A] ${className}`}
      >
        <span
          aria-hidden="true"
          className="status-dot-live h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
        />
        <span>{pick('100% lokal di browser', '100% client-side')}</span>
      </span>
    )
  }

  return (
    <p
      role="status"
      data-testid="privacy-badge"
      className={`inline-flex items-center gap-1.5 text-xs text-[#71717A] ${className}`}
    >
      <span
        aria-hidden="true"
        className="status-dot-live h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
      />
      <Lock className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
      <span>
        {pick(
          '100% Lokal di Browser — File tidak pernah diunggah',
          '100% Local in Browser — Files are never uploaded',
        )}
      </span>
    </p>
  )
}

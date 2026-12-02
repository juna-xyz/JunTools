import { Lock } from 'lucide-react'

interface PrivacyBadgeProps {
  variant?: 'default' | 'compact'
  className?: string
}

export function PrivacyBadge({ variant = 'default', className = '' }: PrivacyBadgeProps) {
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
        <span>100% client-side</span>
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
      <span>100% Lokal di Browser — File tidak pernah diunggah</span>
    </p>
  )
}

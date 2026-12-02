import { ShieldCheck } from 'lucide-react'

interface PrivacyBadgeProps {
  variant?: 'default' | 'compact'
  className?: string
}

export function PrivacyBadge({ variant = 'default', className = '' }: PrivacyBadgeProps) {
  if (variant === 'compact') {
    return (
      <div
        role="status"
        className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 ${className}`}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
        <span>100% Lokal di Browser</span>
      </div>
    )
  }

  return (
    <div
      role="status"
      data-testid="privacy-badge"
      className={`inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3.5 py-2 text-xs font-medium text-emerald-200 sm:text-sm ${className}`}
    >
      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
      <span>100% Lokal di Browser — File tidak pernah diunggah</span>
    </div>
  )
}

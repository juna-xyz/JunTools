import type { HTMLAttributes, ReactNode } from 'react'

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  /**
   * `glass` / `panel`: primary flat `#111216` surface with 1px neutral border.
   * `slate` / `elevated`: secondary flat `#17191F` surface with 1px neutral border.
   */
  variant?: 'glass' | 'slate'
}

export function GlassCard({
  children,
  variant = 'glass',
  className = '',
  ...props
}: GlassCardProps) {
  const surfaceClass = variant === 'glass' ? 'surface-panel' : 'surface-elevated'

  return (
    <div className={`${surfaceClass} rounded-lg ${className}`} {...props}>
      {children}
    </div>
  )
}

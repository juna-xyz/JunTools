import type { HTMLAttributes, ReactNode } from 'react'

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  /**
   * `glass`: frosted glassmorphism with `backdrop-blur` (use on primary panels/sidebars).
   * `slate`: crisp lightweight Obsidian Slate surface without `backdrop-blur` (use on repeating grid cards for 60fps mobile scroll).
   */
  variant?: 'glass' | 'slate'
}

export function GlassCard({
  children,
  variant = 'glass',
  className = '',
  ...props
}: GlassCardProps) {
  const surfaceClass = variant === 'glass' ? 'glass-panel' : 'slate-card'

  return (
    <div className={`${surfaceClass} rounded-2xl ${className}`} {...props}>
      {children}
    </div>
  )
}

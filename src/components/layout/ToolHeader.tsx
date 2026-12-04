import type { ReactNode } from 'react'

interface ToolHeaderProps {
  suiteName: string
  categoryLabel: string
  title: string
  description: string
  rightSlot?: ReactNode
}

export function ToolHeader({
  suiteName,
  categoryLabel,
  title,
  description,
  rightSlot,
}: ToolHeaderProps) {
  return (
    <header className="animate-enter-up flex flex-col justify-between gap-3 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-end">
      <div className="min-w-0 space-y-1.5">
        <div className="inline-flex items-center gap-2 font-mono text-[11px] tracking-wide">
          <span className="text-[#38BDF8]">{suiteName}</span>
          <span className="text-[#71717A]" aria-hidden="true">
            /
          </span>
          <span className="text-[#A1A1AA]">{categoryLabel}</span>
        </div>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#F4F4F5] sm:text-2xl">
          {title}
        </h1>
        <p className="max-w-2xl text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
          {description}
        </p>
      </div>

      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </header>
  )
}

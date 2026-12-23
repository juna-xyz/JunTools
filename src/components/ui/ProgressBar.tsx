interface ProgressBarProps {
  current: number
  total: number
  label: string
  sublabel?: string
  indeterminate?: boolean
}

export function ProgressBar({
  current,
  total,
  label,
  sublabel,
  indeterminate = false,
}: ProgressBarProps) {
  const safeTotal = Math.max(1, total)
  const clamped = Math.min(safeTotal, Math.max(0, current))
  const percent = indeterminate ? 100 : Math.round((clamped / safeTotal) * 100)

  return (
    <div className="w-full space-y-2" data-testid="conversion-progress">
      <div className="flex items-baseline justify-between gap-3">
        <p className="truncate text-xs font-medium text-[#F4F4F5]">{label}</p>
        <span className="shrink-0 font-mono text-xs tabular-nums text-[#A1A1AA]">
          {indeterminate ? '…' : `${percent}%`}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeTotal}
        aria-valuenow={indeterminate ? undefined : clamped}
        className="h-2 w-full overflow-hidden rounded-full border border-white/[0.06] bg-[#0A0A0C] p-px"
      >
        <div
          className="progress-shimmer relative h-full overflow-hidden rounded-full bg-[#38BDF8] transition-all duration-200 ease-out"
          style={{ width: `${Math.max(percent, 6)}%` }}
        />
      </div>

      {sublabel && <p className="truncate font-mono text-[11px] text-[#71717A]">{sublabel}</p>}
    </div>
  )
}

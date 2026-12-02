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
        <p className="truncate text-sm font-semibold text-slate-100">{label}</p>
        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#38BDF8]">
          {indeterminate ? 'Menyusun…' : `${percent}%`}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeTotal}
        aria-valuenow={clamped}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90"
      >
        <div
          className={`h-full rounded-full bg-[#38BDF8] transition-all duration-200 ease-out ${
            indeterminate ? 'animate-pulse opacity-85' : ''
          }`}
          style={{ width: `${Math.max(percent, 4)}%` }}
        />
      </div>

      {sublabel && <p className="truncate font-mono text-[11px] text-slate-400">{sublabel}</p>}
    </div>
  )
}

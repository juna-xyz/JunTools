import type { ReactNode } from 'react'
import { useT } from '../../core/preferences'

interface ClockRangeFieldsProps {
  id: string
  legend: string
  start: string
  end: string
  onChange: (range: { start?: string; end?: string }) => void
  startPlaceholder?: string
  endPlaceholder: string
  error: string | null
  hint: string
  disabled?: boolean
  children?: ReactNode
}

/** Start and end of a part as `MM:SS` or `HH:MM:SS`. The text is checked by `parseClockRange`. */
export function ClockRangeFields({
  id,
  legend,
  start,
  end,
  onChange,
  startPlaceholder = '0:00',
  endPlaceholder,
  error,
  hint,
  disabled = false,
  children,
}: ClockRangeFieldsProps) {
  const { pick } = useT()
  const field = (key: 'start' | 'end', label: string, value: string, placeholder: string) => (
    <label className="block space-y-1">
      <span className="text-[11px] text-zinc-400">{label}</span>
      <input
        id={`${id}-${key}`}
        type="text"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={error !== null}
        aria-describedby={`${id}-note`}
        onChange={(event) => onChange({ [key]: event.target.value })}
        className="min-h-[44px] w-full rounded-md border border-white/[0.10] bg-[#0A0A0C] px-3 font-mono text-xs text-[#F4F4F5] placeholder:text-[#8A8A94] focus:border-[#38BDF8] focus:outline-none sm:min-h-[38px]"
      />
    </label>
  )
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="text-xs font-medium text-zinc-100">{legend}</legend>
      <div className="grid grid-cols-2 gap-2.5">
        {field('start', pick('Mulai', 'Start'), start, startPlaceholder)}
        {field('end', pick('Sampai', 'End'), end, endPlaceholder)}
      </div>
      {children}
      <p id={`${id}-note`} role={error ? 'alert' : undefined} className={`text-[11px] leading-relaxed ${error ? 'text-red-400' : 'text-zinc-400'}`}>
        {error ?? hint}
      </p>
    </fieldset>
  )
}

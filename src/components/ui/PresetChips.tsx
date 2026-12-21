import type { LucideIcon } from 'lucide-react'
import { useT } from '../../core/preferences'

export interface PresetChipOption<T extends string = string> {
  id: T
  label: string
  /** Short plain-language spec under the label, e.g. `< 500 KB · JPG`. */
  hint?: string
  icon?: LucideIcon
}

interface PresetChipsProps<T extends string> {
  options: readonly PresetChipOption<T>[]
  /** Derive this from current settings (`null` when the user tweaked controls manually). */
  activeId: T | null
  onSelect: (id: T) => void
  label?: string
  disabled?: boolean
  testId?: string
  className?: string
}

/**
 * One-tap plain-language presets ("Kirim WA", "HRD < 500 KB") that only *fill in* the manual
 * controls below them — never hide or replace them.
 */
export function PresetChips<T extends string>({
  options,
  activeId,
  onSelect,
  label,
  disabled = false,
  testId = 'preset-chips',
  className = '',
}: PresetChipsProps<T>) {
  const { pick } = useT()
  const resolvedLabel = label ?? pick('Preset sekali klik', 'One-tap presets')

  return (
    <div role="group" aria-label={resolvedLabel} data-testid={testId} className={`space-y-1.5 ${className}`.trim()}>
      <p className="text-[11px] font-medium text-[#A1A1AA]">{resolvedLabel}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const active = option.id === activeId
          const Icon = option.icon
          return (
            <button
              key={option.id}
              type="button"
              data-testid={`${testId}-${option.id}`}
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onSelect(option.id)}
              className={`inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-md border px-3 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[36px] ${
                active
                  ? 'border-[#38BDF8] bg-[#38BDF8]/10 text-[#38BDF8]'
                  : 'border-white/[0.10] bg-[#0A0A0C] text-[#F4F4F5] hover:border-white/[0.22]'
              }`}
            >
              {Icon && <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} aria-hidden="true" />}
              <span className="min-w-0">
                <span className="block text-xs leading-tight font-medium">{option.label}</span>
                {option.hint && (
                  <span
                    className={`mt-0.5 block font-mono text-[10px] leading-tight ${
                      active ? 'text-[#38BDF8]' : 'text-[#71717A]'
                    }`}
                  >
                    {option.hint}
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

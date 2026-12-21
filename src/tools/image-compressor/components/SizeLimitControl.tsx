import { useT } from '../../../core/preferences'
import { kbToBytes } from '../../../core/target-size'
import { formatSizeLimit } from '../types'

const LIMIT_OPTIONS: ReadonlyArray<number | null> = [
  null,
  kbToBytes(1000),
  kbToBytes(500),
  kbToBytes(300),
  kbToBytes(200),
]

interface SizeLimitControlProps {
  value: number | null
  onChange: (next: number | null) => void
  disabled?: boolean
  /** One-line explanation of how the limit interacts with the output format. */
  hint: string
}

/** Manual "max size per photo" chips shared by Image Compressor and Image Converter. */
export function SizeLimitControl({ value, onChange, disabled = false, hint }: SizeLimitControlProps) {
  const { pick } = useT()
  return (
    <fieldset disabled={disabled} data-testid="size-limit-control" className="space-y-1.5">
      <legend className="text-[11px] font-medium text-[#A1A1AA]">
        {pick('Batas ukuran per foto', 'Max size per photo')}
      </legend>
      <div className="grid grid-cols-3 gap-1.5">
        {LIMIT_OPTIONS.map((limit) => {
          const active = value === limit
          return (
            <button
              key={limit ?? 'none'}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(limit)}
              className={`min-h-[44px] rounded border font-mono text-[11px] transition-colors sm:min-h-[30px] ${
                active
                  ? 'border-white/[0.16] bg-[#17191F] text-[#F4F4F5]'
                  : 'border-white/[0.06] bg-[#0A0A0C] text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              {limit === null ? pick('Tanpa batas', 'No limit') : `< ${formatSizeLimit(limit)}`}
            </button>
          )
        })}
      </div>
      <p className="font-mono text-[10px] text-[#71717A]">{hint}</p>
    </fieldset>
  )
}

/** Honest per-photo note when even the smallest attempt stayed above the limit. */
export function TargetMissNote({ limitBytes }: { limitBytes: number }) {
  const { pick } = useT()
  const label = formatSizeLimit(limitBytes)
  return (
    <p data-testid="size-limit-miss" className="text-[11px] text-amber-300">
      {pick(
        `Belum di bawah ${label} — ini hasil terkecil yang masih layak.`,
        `Still above ${label} — this is the smallest result that stays usable.`,
      )}
    </p>
  )
}

/** Batch summary: how many photos made it under the limit. */
export function TargetResultLine({
  limitBytes,
  total,
  missed,
}: {
  limitBytes: number
  total: number
  missed: number
}) {
  const { pick } = useT()
  const label = formatSizeLimit(limitBytes)
  const met = total - missed
  return (
    <p
      data-testid="size-limit-summary"
      className={`text-xs ${missed > 0 ? 'text-amber-300' : 'text-[#A1A1AA]'}`}
    >
      {missed === 0
        ? pick(`Semua ${total} foto di bawah ${label}.`, `All ${total} photo(s) under ${label}.`)
        : pick(
            `${met} dari ${total} foto di bawah ${label}; sisanya sudah hasil terkecil.`,
            `${met} of ${total} photo(s) under ${label}; the rest are at their smallest.`,
          )}
    </p>
  )
}

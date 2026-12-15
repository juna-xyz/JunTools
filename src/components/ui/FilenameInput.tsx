import { Lock } from 'lucide-react'
import {
  formatBatchFilename,
  normalizeFilenameExtension,
  sanitizeFilename,
  sanitizeFilenameBase,
} from '../../core/filename'
import { useT } from '../../core/preferences'

export interface FilenameInputProps {
  id: string
  value: string
  onChange: (value: string) => void
  extension: string
  label?: string
  fallbackBase?: string
  placeholder?: string
  disabled?: boolean
  cliSafe?: boolean
  batchCount?: number
  batchItemExt?: string
  batchPrefixLabel?: string
  extraHint?: string
  testId?: string
  compact?: boolean
}

/**
 * Basename-only filename input seamlessly joined with a locked extension badge
 * and a live sanitized output preview underneath.
 */
export function FilenameInput({
  id,
  value,
  onChange,
  extension,
  label,
  fallbackBase = 'juntools-file',
  placeholder,
  disabled = false,
  cliSafe = false,
  batchCount,
  batchItemExt,
  batchPrefixLabel,
  extraHint,
  testId,
  compact = false,
}: FilenameInputProps) {
  const { pick } = useT()
  const cleanExt = normalizeFilenameExtension(extension)
  const sanitizedFallback = sanitizeFilenameBase(fallbackBase, {
    fallbackBase: 'juntools-file',
    cliSafe,
  })
  const resolvedPlaceholder = placeholder ?? sanitizedFallback
  const resolvedLabel =
    label === undefined ? pick('Nama File Output', 'Output Filename') : label
  const previewId = `${id}-preview`

  const sanitizedOutput = sanitizeFilename(value, cleanExt, {
    fallbackBase,
    cliSafe,
  })

  const hasBatchPreview = Boolean(batchCount && batchCount > 1 && batchItemExt)
  const cleanBatchExt = batchItemExt ? normalizeFilenameExtension(batchItemExt) : ''
  const firstBatchItem =
    hasBatchPreview && batchCount && cleanBatchExt
      ? formatBatchFilename(value, 1, batchCount, cleanBatchExt, {
          fallbackBase,
          suffixLabel: batchPrefixLabel,
          cliSafe,
        })
      : ''

  const lockTooltip = pick(
    `Ekstensi .${cleanExt} dikunci otomatis`,
    `Extension .${cleanExt} is locked automatically`,
  )

  const previewAriaLabel = firstBatchItem
    ? pick(
        `Pratinjau output: ${sanitizedOutput}, file batch pertama ${firstBatchItem} (${batchCount} item)`,
        `Output preview: ${sanitizedOutput}, first batch file ${firstBatchItem} (${batchCount} items)`,
      )
    : pick(`Pratinjau output: ${sanitizedOutput}`, `Output preview: ${sanitizedOutput}`)

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      {(resolvedLabel !== '' || cliSafe) && (
        <div className="flex items-center justify-between gap-2">
          {resolvedLabel !== '' ? (
            <label htmlFor={id} className="block text-[11px] font-medium text-[#A1A1AA]">
              {resolvedLabel}
            </label>
          ) : (
            <span />
          )}
          {cliSafe && (
            <span className="font-mono text-[10px] text-[#71717A]">
              {pick('Aman CLI', 'CLI-safe')}
            </span>
          )}
        </div>
      )}

      <div
        data-testid={testId ? `${testId}-group` : undefined}
        data-disabled={disabled ? 'true' : undefined}
        className="filename-input-group flex w-full items-stretch overflow-hidden rounded-md"
      >
        <input
          id={id}
          data-testid={testId}
          type="text"
          value={value}
          disabled={disabled}
          placeholder={resolvedPlaceholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-describedby={previewId}
          aria-label={
            resolvedLabel === ''
              ? pick('Nama File Output', 'Output Filename')
              : undefined
          }
          onChange={(event) => onChange(event.target.value)}
          className={`min-w-0 flex-1 bg-transparent font-mono text-base text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none disabled:cursor-not-allowed sm:text-xs ${
            compact
              ? 'min-h-[44px] px-2.5 sm:min-h-[32px]'
              : 'min-h-[44px] px-3 sm:min-h-[36px]'
          }`}
        />

        <span
          data-testid={testId ? `${testId}-ext` : undefined}
          title={lockTooltip}
          aria-label={lockTooltip}
          className={`filename-ext-badge inline-flex shrink-0 select-none items-center gap-1 font-mono text-xs font-medium ${
            compact ? 'px-2' : 'px-2.5'
          }`}
        >
          <Lock className="h-3 w-3 shrink-0 opacity-70" strokeWidth={1.6} aria-hidden="true" />
          <span>.{cleanExt}</span>
        </span>
      </div>

      <p
        id={previewId}
        data-testid={testId ? `${testId}-preview` : undefined}
        aria-label={previewAriaLabel}
        title={firstBatchItem ? `${sanitizedOutput} · ${firstBatchItem} …` : sanitizedOutput}
        className="truncate font-mono text-[10px] text-[#71717A]"
      >
        <span>Output: </span>
        <span className="text-[#A1A1AA]">{sanitizedOutput}</span>
        {firstBatchItem && (
          <>
            <span> · </span>
            <span className="text-[#A1A1AA]">{firstBatchItem}</span>
            <span> …</span>
          </>
        )}
      </p>

      {extraHint && (
        <p className="text-[10px] leading-relaxed text-[#71717A]">{extraHint}</p>
      )}
    </div>
  )
}

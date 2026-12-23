import { File as FileIcon, Folder, X } from 'lucide-react'
import { memo, useRef, useState } from 'react'
import { formatBytes } from '../../../core/format'
import { useT } from '../../../core/preferences'
import type { ZipQueueItem } from '../types'

interface ZipQueueListProps {
  items: readonly ZipQueueItem[]
  disabled: boolean
  onRemove: (id: string) => void
}

/** A dropped project can hold thousands of files, and that many rows would freeze the page. */
const ROWS_PER_STEP = 200

function extractShortExt(path: string): string {
  const base = path.split('/').pop() ?? ''
  const dotIdx = base.lastIndexOf('.')
  if (dotIdx <= 0 || dotIdx === base.length - 1) return 'FILE'
  return base.slice(dotIdx + 1, dotIdx + 7).toUpperCase()
}

/** Memoized so typing a file name or a progress update does not redraw every row. */
export const ZipQueueList = memo(function ZipQueueList({
  items,
  disabled,
  onRemove,
}: ZipQueueListProps) {
  const { pick } = useT()
  const listRef = useRef<HTMLUListElement>(null)
  const [visibleCount, setVisibleCount] = useState(ROWS_PER_STEP)
  const hiddenCount = items.length - visibleCount

  const removeRow = (id: string, index: number) => {
    // Hand the focus to a neighbour, or keyboard users start over at the top of the page
    const buttons = listRef.current?.querySelectorAll('button')
    ;(buttons?.[index + 1] ?? buttons?.[index - 1])?.focus()
    onRemove(id)
  }

  return (
    <>
      <ul ref={listRef} data-testid="zip-item-list" className="space-y-1.5">
        {items.slice(0, visibleCount).map((item, index) => {
          const isEmptyFolder = item.file === null

          return (
            <li
              key={item.id}
              data-testid="zip-item-row"
              className="animate-enter-up flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111216] px-3 py-2.5 transition-colors hover:border-white/[0.14]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-[#17191F] text-[#A1A1AA]">
                  {isEmptyFolder || item.displayPath.includes('/') ? (
                    <Folder className="h-4 w-4 text-[#38BDF8]" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <FileIcon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </span>

                <div className="min-w-0">
                  <p
                    title={item.displayPath}
                    className="truncate text-xs font-medium text-[#F4F4F5] sm:text-sm"
                  >
                    {item.displayPath}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                    <span className="rounded border border-white/[0.06] bg-[#17191F] px-1.5 py-px text-[10px] text-[#A1A1AA]">
                      {isEmptyFolder ? 'FOLDER' : extractShortExt(item.displayPath)}
                    </span>
                    {!isEmptyFolder && <span>{formatBytes(item.size)}</span>}
                    {item.size === 0 && <span>· {pick('kosong', 'empty')}</span>}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={disabled}
                onClick={() => removeRow(item.id, index)}
                aria-label={pick(
                  `Hapus ${item.displayPath} dari antrean`,
                  `Remove ${item.displayPath} from queue`,
                )}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md border border-white/[0.06] bg-[#17191F] text-[#71717A] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px] sm:min-w-[30px]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>

      {hiddenCount > 0 && (
        <button
          type="button"
          data-testid="zip-show-more-btn"
          onClick={() => setVisibleCount((count) => count + ROWS_PER_STEP)}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] sm:min-h-[36px]"
        >
          {pick(
            `Tampilkan ${Math.min(ROWS_PER_STEP, hiddenCount)} lagi (${hiddenCount} belum ditampilkan)`,
            `Show ${Math.min(ROWS_PER_STEP, hiddenCount)} more (${hiddenCount} not shown)`,
          )}
        </button>
      )}
    </>
  )
})

import { useSortable } from '@dnd-kit/react/sortable'
import { ArrowLeft, ArrowRight, GripVertical, RotateCw, Trash2, type LucideIcon } from 'lucide-react'
import { memo } from 'react'
import type { ArrangedPage } from '../../../core/page-arrangement'
import type { PdfJsDocument } from '../../../core/pdf-render'
import { useT } from '../../../core/preferences'
import { PageThumbnail } from './PageThumbnail'

export type PageAction = 'back' | 'forward' | 'turn' | 'remove'

interface PageCardProps {
  doc: PdfJsDocument
  page: ArrangedPage
  index: number
  isLast: boolean
  disabled: boolean
  onAction: (action: PageAction, id: number, index: number) => void
}

export const PageCard = memo(function PageCard({ doc, page, index, isLast, disabled, onAction }: PageCardProps) {
  const { pick } = useT()
  const { ref, handleRef, isDragging, isDragSource } = useSortable({ id: page.id, index, disabled })
  const place = index + 1
  const isOnly = index === 0 && isLast

  const actions: readonly { action: PageAction; icon: LucideIcon; label: string; off?: boolean }[] = [
    { action: 'back', icon: ArrowLeft, label: pick(`Pindahkan halaman ${place} ke depan`, `Move page ${place} earlier`), off: index === 0 },
    { action: 'forward', icon: ArrowRight, label: pick(`Pindahkan halaman ${place} ke belakang`, `Move page ${place} later`), off: isLast },
    { action: 'turn', icon: RotateCw, label: pick(`Putar halaman ${place}`, `Rotate page ${place}`) },
    { action: 'remove', icon: Trash2, label: pick(`Hapus halaman ${place}`, `Delete page ${place}`), off: isOnly },
  ]

  return (
    <li
      ref={ref}
      data-testid={`page-card-${place}`}
      data-page={page.id}
      data-turn={page.turn}
      className={`flex flex-col overflow-hidden rounded-lg border bg-[#111216] transition-colors ${
        isDragging || isDragSource ? 'z-20 border-[#38BDF8] ring-1 ring-[#38BDF8]' : 'border-white/[0.08] hover:border-white/[0.16]'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 border-b border-white/[0.06] py-1 pl-2.5 pr-1 font-mono text-[11px] tabular-nums">
        <p className="min-w-0 truncate text-zinc-400">
          <span className="text-xs font-medium text-zinc-50">{place}</span>
          {page.id !== place && <span> · {pick(`asal ${page.id}`, `was ${page.id}`)}</span>}
        </p>
        <button
          ref={handleRef}
          type="button"
          disabled={disabled}
          data-testid={`page-drag-${place}`}
          aria-label={pick(`Geser urutan halaman ${place}`, `Reorder page ${place}`)}
          title={pick('Tahan & geser untuk mengubah urutan', 'Hold & drag to reorder')}
          className="inline-flex h-11 w-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-[#17191F] hover:text-zinc-50 focus-visible:outline-2 focus-visible:outline-[#38BDF8] active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40 sm:h-7 sm:w-7"
        >
          <GripVertical className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>

      <PageThumbnail doc={doc} pageNumber={page.id} turn={page.turn} label={pick(`Pratinjau halaman ${place}`, `Preview of page ${place}`)} />

      <div className="grid grid-cols-2 gap-1.5 border-t border-white/[0.06] p-2 sm:grid-cols-4">
        {actions.map(({ action, icon: Icon, label, off }) => (
          <button
            key={action}
            type="button"
            data-action={action}
            // Still focusable at the ends of the list, so the keyboard does not lose its place there
            aria-disabled={off || disabled}
            aria-label={label}
            title={label}
            onClick={() => {
              if (!off && !disabled) onAction(action, page.id, index)
            }}
            className={`inline-flex min-h-[44px] items-center justify-center rounded-md border border-white/[0.08] bg-[#17191F] text-zinc-400 transition-colors focus-visible:outline-2 focus-visible:outline-[#38BDF8] aria-disabled:cursor-not-allowed aria-disabled:opacity-40 sm:min-h-[32px] ${
              action === 'remove' ? 'hover:border-red-500/30 hover:text-red-400' : 'hover:border-white/[0.16] hover:text-zinc-50'
            }`}
          >
            <Icon className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        ))}
      </div>
    </li>
  )
})

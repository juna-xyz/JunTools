import { useSortable } from '@dnd-kit/react/sortable'
import { FileText, GripVertical, Trash2 } from 'lucide-react'
import { formatBytes } from '../../../core/format'
import type { MergePdfQueueItem } from '../types'

interface PdfFileRowProps {
  item: MergePdfQueueItem
  index: number
  disabled?: boolean
  onRemove: (id: string) => void
}

export function PdfFileRow({ item, index, disabled = false, onRemove }: PdfFileRowProps) {
  const { ref, handleRef, isDragging, isDragSource } = useSortable({
    id: item.id,
    index,
    disabled,
  })

  const position = index + 1

  return (
    <li
      ref={ref}
      data-testid={`merge-pdf-row-${position}`}
      data-item-name={item.name}
      className={`animate-enter-up flex items-center justify-between gap-3 rounded-lg border bg-[#111216] px-3 py-2.5 transition-colors ${
        isDragging || isDragSource
          ? 'z-20 border-[#38BDF8] ring-1 ring-[#38BDF8]'
          : 'border-white/[0.08] hover:border-white/[0.16]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <button
          ref={handleRef}
          type="button"
          disabled={disabled}
          data-testid={`merge-drag-handle-${position}`}
          aria-label={`Geser urutan PDF #${position}: ${item.name}`}
          title="Tahan & geser untuk mengubah urutan"
          className="inline-flex h-11 w-11 shrink-0 touch-none items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#17191F] hover:text-[#F4F4F5] focus-visible:outline-2 focus-visible:outline-[#38BDF8] disabled:opacity-40 cursor-grab active:cursor-grabbing sm:h-8 sm:w-8"
        >
          <GripVertical className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </button>

        <span className="w-6 shrink-0 font-mono text-xs tabular-nums text-[#71717A]">
          #{position}
        </span>

        <FileText
          className="h-4 w-4 shrink-0 text-[#A1A1AA]"
          strokeWidth={1.5}
          aria-hidden="true"
        />

        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[#F4F4F5]" title={item.name}>
            {item.name}
          </p>
          <p className="mt-0.5 flex items-center gap-2 font-mono text-[11px] tabular-nums text-[#71717A]">
            <span>{item.pageCount} halaman</span>
            <span>·</span>
            <span>{formatBytes(item.size)}</span>
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onRemove(item.id)}
        aria-label={`Hapus ${item.name}`}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-[#17191F] text-[#71717A] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:opacity-40 sm:h-8 sm:w-8"
      >
        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} aria-hidden="true" />
      </button>
    </li>
  )
}

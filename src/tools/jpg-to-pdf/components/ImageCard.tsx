import { useSortable } from '@dnd-kit/react/sortable'
import { GripVertical, RotateCw, Trash2 } from 'lucide-react'
import { formatBytes } from '../../../core/format'
import type { ImageQueueItem } from '../types'

interface ImageCardProps {
  item: ImageQueueItem
  index: number
  disabled?: boolean
  onRotate: (id: string) => void
  onRemove: (id: string) => void
}

export function ImageCard({
  item,
  index,
  disabled = false,
  onRotate,
  onRemove,
}: ImageCardProps) {
  const { ref, handleRef, isDragging, isDragSource } = useSortable({
    id: item.id,
    index,
    disabled,
  })

  const pageNumber = index + 1
  const swapsAxes = item.rotation === 90 || item.rotation === 270
  const displayWidth = swapsAxes ? item.naturalHeight : item.naturalWidth
  const displayHeight = swapsAxes ? item.naturalWidth : item.naturalHeight

  return (
    <article
      ref={ref}
      data-testid={`image-card-${pageNumber}`}
      data-item-id={item.id}
      data-item-name={item.name}
      data-rotation={item.rotation}
      className={`slate-card group relative flex flex-col overflow-hidden rounded-xl transition-shadow ${
        isDragging || isDragSource
          ? 'z-20 ring-2 ring-[#38BDF8] shadow-2xl shadow-sky-950/60'
          : 'hover:border-slate-700'
      }`}
    >
      {/* Top control bar: page number + explicit mobile-friendly drag handle */}
      <div className="flex items-center justify-between gap-1.5 border-b border-slate-800/80 px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <span
            data-testid="page-number-badge"
            className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#38BDF8]/15 px-1.5 font-mono text-xs font-semibold tabular-nums text-[#38BDF8]"
          >
            #{pageNumber}
          </span>
          <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-300">
            {item.formatLabel}
          </span>
          {item.rotation !== 0 && (
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
              {item.rotation}°
            </span>
          )}
        </div>

        <button
          ref={handleRef}
          type="button"
          disabled={disabled}
          data-testid={`drag-handle-${pageNumber}`}
          aria-label={`Geser urutan halaman ${pageNumber}: ${item.name}`}
          title="Tahan & geser untuk mengubah urutan"
          className="inline-flex h-8 w-8 touch-none items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40 cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Square preview container ensures rotated images never clip */}
      <div
        className={`relative flex aspect-square w-full items-center justify-center overflow-hidden p-2.5 ${
          item.mimeType === 'image/png' ? 'checker-preview' : 'bg-[#090D16]'
        }`}
      >
        <img
          src={item.thumbnailUrl}
          alt={`Pratinjau halaman ${pageNumber}: ${item.name}`}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="max-h-full max-w-full rounded-sm object-contain select-none transition-transform duration-200"
          style={{ transform: `rotate(${item.rotation}deg)` }}
        />
      </div>

      {/* Metadata & quick actions */}
      <div className="flex flex-col gap-2 border-t border-slate-800/80 p-2.5">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-slate-100" title={item.name}>
            {item.name}
          </p>
          <p className="mt-0.5 flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-slate-400">
            <span>
              {displayWidth}×{displayHeight}
            </span>
            <span>{formatBytes(item.size)}</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={disabled}
            data-testid={`rotate-btn-${pageNumber}`}
            onClick={() => onRotate(item.id)}
            aria-label={`Putar 90 derajat ${item.name}`}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#38BDF8]/50 hover:text-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Putar</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            data-testid={`remove-btn-${pageNumber}`}
            onClick={() => onRemove(item.id)}
            aria-label={`Hapus ${item.name}`}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/45 hover:bg-rose-500/10 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Hapus</span>
          </button>
        </div>
      </div>
    </article>
  )
}

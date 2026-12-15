import { useSortable } from '@dnd-kit/react/sortable'
import { GripVertical, RotateCw, Trash2 } from 'lucide-react'
import { formatBytes } from '../../../core/format'
import { useT } from '../../../core/preferences'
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
  const { pick } = useT()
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
      className={`animate-enter-up group relative flex flex-col overflow-hidden rounded-lg border bg-[#111216] transition-colors ${
        isDragging || isDragSource
          ? 'z-20 border-[#38BDF8] ring-1 ring-[#38BDF8]'
          : 'border-white/[0.08] hover:border-white/[0.16]'
      }`}
    >
      {/* Compact top metadata + explicit mobile drag handle */}
      <div className="flex items-center justify-between gap-1.5 border-b border-white/[0.06] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 font-mono">
          <span
            data-testid="page-number-badge"
            className="text-xs font-medium tabular-nums text-[#F4F4F5]"
          >
            #{pageNumber}
          </span>
          <span className="text-[10px] text-[#71717A]">{item.formatLabel}</span>
          {item.rotation !== 0 && (
            <span className="text-[10px] font-medium text-[#38BDF8]">{item.rotation}°</span>
          )}
        </div>

        <button
          ref={handleRef}
          type="button"
          disabled={disabled}
          data-testid={`drag-handle-${pageNumber}`}
          aria-label={pick(
            `Geser urutan halaman ${pageNumber}: ${item.name}`,
            `Reorder page ${pageNumber}: ${item.name}`,
          )}
          title={pick('Tahan & geser untuk mengubah urutan', 'Hold & drag to reorder')}
          className="inline-flex h-11 w-11 touch-none items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#17191F] hover:text-[#F4F4F5] focus-visible:outline-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40 cursor-grab active:cursor-grabbing sm:h-7 sm:w-7"
        >
          <GripVertical className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>

      {/* Square preview box ensures 90°/270° rotated images never clip */}
      <div
        className={`relative flex aspect-square w-full items-center justify-center overflow-hidden p-2.5 ${
          item.mimeType === 'image/png' || item.mimeType === 'image/webp'
            ? 'checker-preview'
            : 'bg-[#0A0A0C]'
        }`}
      >
        <img
          src={item.thumbnailUrl}
          alt={pick(
            `Pratinjau halaman ${pageNumber}: ${item.name}`,
            `Preview page ${pageNumber}: ${item.name}`,
          )}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="max-h-full max-w-full rounded-[2px] object-contain select-none transition-transform duration-150"
          style={{ transform: `rotate(${item.rotation}deg)` }}
        />
      </div>

      {/* Technical metadata & crisp monochrome actions */}
      <div className="flex flex-col gap-2 border-t border-white/[0.06] p-2.5">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[#F4F4F5]" title={item.name}>
            {item.name}
          </p>
          <p className="mt-0.5 flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-[#71717A]">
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
            aria-label={pick(
              `Putar 90 derajat ${item.name}`,
              `Rotate ${item.name} 90 degrees`,
            )}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-1.5 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px]"
          >
            <RotateCw className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" strokeWidth={1.5} aria-hidden="true" />
            <span className="truncate">{pick('Putar', 'Rotate')}</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            data-testid={`remove-btn-${pageNumber}`}
            onClick={() => onRemove(item.id)}
            aria-label={pick(`Hapus ${item.name}`, `Remove ${item.name}`)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-[#17191F] px-1.5 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-red-500/30 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px]"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" strokeWidth={1.5} aria-hidden="true" />
            <span className="truncate">{pick('Hapus', 'Remove')}</span>
          </button>
        </div>
      </div>
    </article>
  )
}

import { move } from '@dnd-kit/helpers'
import { DragDropProvider } from '@dnd-kit/react'
import type { ImageQueueItem } from '../types'
import { ImageCard } from './ImageCard'

interface ImageGridProps {
  items: ImageQueueItem[]
  disabled?: boolean
  onReorder: (nextOrder: ImageQueueItem[]) => void
  onRotate: (id: string) => void
  onRemove: (id: string) => void
}

export function ImageGrid({
  items,
  disabled = false,
  onReorder,
  onRotate,
  onRemove,
}: ImageGridProps) {
  return (
    <DragDropProvider
      onDragEnd={(event) => {
        if (event.canceled) return
        const reordered = move(items, event)
        if (reordered !== items) {
          onReorder(reordered)
        }
      }}
    >
      <div
        data-testid="image-grid"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 2xl:grid-cols-5 sm:gap-4"
      >
        {items.map((item, index) => (
          <ImageCard
            key={item.id}
            item={item}
            index={index}
            disabled={disabled}
            onRotate={onRotate}
            onRemove={onRemove}
          />
        ))}
      </div>
    </DragDropProvider>
  )
}

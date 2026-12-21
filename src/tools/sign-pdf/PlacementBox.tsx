import { X } from 'lucide-react'
import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import type { NormalizedRect } from '../../core/pdf-stamp'
import { clamp, fitRect, MIN_STAMP_WIDTH } from './placement'

interface PlacementBoxProps {
  rect: NormalizedRect
  imageUrl: string
  /** Stamp image width / height (px). */
  imageAspect: number
  /** Displayed page width / height. */
  pageAspect: number
  label: string
  removeLabel: string
  onChange: (rect: NormalizedRect) => void
  onRemove: () => void
}

/** Draggable + corner-resizable signature on top of a `PdfPageCanvas` (percent positioned). */
export function PlacementBox({
  rect,
  imageUrl,
  imageAspect,
  pageAspect,
  label,
  removeLabel,
  onChange,
  onRemove,
}: PlacementBoxProps) {
  const boxRef = useRef<HTMLDivElement | null>(null)
  const gestureRef = useRef<{
    kind: 'move' | 'resize'
    startX: number
    startY: number
    start: NormalizedRect
    pageW: number
    pageH: number
  } | null>(null)

  const begin = (kind: 'move' | 'resize', event: PointerEvent<HTMLElement>) => {
    const page = boxRef.current?.parentElement?.getBoundingClientRect()
    if (!page) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    gestureRef.current = {
      kind,
      startX: event.clientX,
      startY: event.clientY,
      start: rect,
      pageW: page.width,
      pageH: page.height,
    }
  }

  const move = (event: PointerEvent<HTMLElement>) => {
    const g = gestureRef.current
    if (!g) return
    const dx = (event.clientX - g.startX) / g.pageW
    const dy = (event.clientY - g.startY) / g.pageH
    if (g.kind === 'move') {
      onChange(fitRect({ ...g.start, x: g.start.x + dx, y: g.start.y + dy }, pageAspect, imageAspect))
    } else {
      const maxWidth = Math.min(1 - g.start.x, ((1 - g.start.y) * imageAspect) / pageAspect)
      const width = clamp(g.start.width + dx, MIN_STAMP_WIDTH, maxWidth)
      onChange(fitRect({ ...g.start, width }, pageAspect, imageAspect))
    }
  }

  const end = () => {
    gestureRef.current = null
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.05 : 0.01
    const next = { ...rect }
    if (event.key === 'ArrowLeft') next.x -= step
    else if (event.key === 'ArrowRight') next.x += step
    else if (event.key === 'ArrowUp') next.y -= step
    else if (event.key === 'ArrowDown') next.y += step
    else if (event.key === '+' || event.key === '=') next.width += 0.02
    else if (event.key === '-' || event.key === '_') next.width -= 0.02
    else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onRemove()
      return
    } else return
    event.preventDefault()
    onChange(fitRect(next, pageAspect, imageAspect))
  }

  // Corner controls normally straddle the corner; flush against a page edge they tuck inside so they stay tappable
  const nearRight = rect.x + rect.width > 0.96
  const nearTop = rect.y < 0.04
  const nearBottom = rect.y + rect.height > 0.96
  const outset = (inside: boolean) => (inside ? 0 : -22)

  return (
    <div
      ref={boxRef}
      role="group"
      tabIndex={0}
      aria-label={label}
      data-testid="signature-placement"
      onPointerDown={(e) => begin('move', e)}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={handleKeyDown}
      className="absolute cursor-move touch-none rounded-[2px] outline outline-1 outline-dashed outline-[#0284C7] focus-visible:outline-2 focus-visible:outline-solid"
      style={{
        left: `${rect.x * 100}%`,
        top: `${rect.y * 100}%`,
        width: `${rect.width * 100}%`,
        height: `${rect.height * 100}%`,
      }}
    >
      <img src={imageUrl} alt="" draggable={false} className="pointer-events-none h-full w-full select-none object-contain" />
      <button
        type="button"
        aria-label={removeLabel}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onRemove}
        style={{ top: outset(nearTop), right: outset(nearRight) }}
        className="absolute inline-flex h-11 w-11 items-center justify-center"
      >
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0284C7] text-white shadow">
          <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        </span>
      </button>
      <span
        role="presentation"
        data-testid="signature-resize-handle"
        onPointerDown={(e) => begin('resize', e)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        style={{ right: outset(nearRight), bottom: outset(nearBottom) }}
        className="absolute inline-flex h-11 w-11 cursor-nwse-resize touch-none items-center justify-center"
      >
        <span className="h-4 w-4 rounded-[3px] border-2 border-white bg-[#0284C7] shadow" />
      </span>
    </div>
  )
}

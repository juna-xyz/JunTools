import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { clampCrop, cropRect, MAX_ZOOM, type CropState } from './crop'

interface CropFrameProps {
  /** Preview-resolution source (≤ ~1400 px); the same crop state applies to the full image. */
  image: HTMLCanvasElement
  aspect: number
  value: CropState
  onChange: (next: CropState) => void
  label: string
  guide?: 'face' | 'card'
}

/** Fixed-aspect crop window: drag to pan, pinch / wheel / keyboard to zoom. */
export function CropFrame({ image, aspect, value, onChange, label, guide }: CropFrameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef<{ distance: number } | null>(null)
  const valueRef = useRef(value)
  const [cssWidth, setCssWidth] = useState(0)

  useEffect(() => {
    valueRef.current = value
  }, [value])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver((entries) => setCssWidth(Math.round(entries[0]?.contentRect.width ?? 0)))
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || cssWidth <= 0) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(cssWidth * dpr)
    canvas.height = Math.round((cssWidth / aspect) * dpr)
    const r = cropRect(image.width, image.height, aspect, value)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height)
  }, [aspect, cssWidth, image, value])

  const update = (next: CropState) => onChange(clampCrop(image.width, image.height, aspect, next))

  // Native non-passive listener: React's onWheel is passive, so the page would scroll while zooming
  const updateRef = useRef(update)
  useEffect(() => {
    updateRef.current = update
  })
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault()
      const current = valueRef.current
      updateRef.current({ ...current, zoom: Math.min(MAX_ZOOM, Math.max(1, current.zoom * Math.exp(-event.deltaY * 0.0015))) })
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  /** Screen px → image fractions at the current zoom (dragging right moves the view left). */
  const panBy = (dxCss: number, dyCss: number, base: CropState) => {
    const canvas = canvasRef.current
    if (!canvas) return base
    const r = cropRect(image.width, image.height, aspect, base)
    const scale = r.sw / canvas.clientWidth
    return { ...base, cx: base.cx - (dxCss * scale) / image.width, cy: base.cy - (dyCss * scale) / image.height }
  }

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()]
      pinchRef.current = { distance: Math.hypot(a.x - b.x, a.y - b.y) }
    }
  }

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const pointers = pointersRef.current
    const previous = pointers.get(event.pointerId)
    if (!previous) return
    const current = valueRef.current
    if (pointers.size >= 2 && pinchRef.current) {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const [a, b] = [...pointers.values()]
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      const zoom = Math.min(MAX_ZOOM, Math.max(1, current.zoom * (distance / Math.max(1, pinchRef.current.distance))))
      pinchRef.current = { distance }
      update({ ...current, zoom })
      return
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    update(panBy(event.clientX - previous.x, event.clientY - previous.y, current))
  }

  const handlePointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(event.pointerId)
    if (pointersRef.current.size < 2) pinchRef.current = null
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const step = event.shiftKey ? 40 : 10
    const current = valueRef.current
    if (event.key === 'ArrowLeft') update(panBy(step, 0, current))
    else if (event.key === 'ArrowRight') update(panBy(-step, 0, current))
    else if (event.key === 'ArrowUp') update(panBy(0, step, current))
    else if (event.key === 'ArrowDown') update(panBy(0, -step, current))
    else if (event.key === '+' || event.key === '=') update({ ...current, zoom: current.zoom * 1.1 })
    else if (event.key === '-' || event.key === '_') update({ ...current, zoom: current.zoom / 1.1 })
    else return
    event.preventDefault()
  }

  return (
    <div data-theme-preserve="dark" className="relative overflow-hidden rounded-md border border-white/[0.10] bg-[#0A0A0C]">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label={label}
        data-testid="crop-frame"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="block w-full cursor-grab touch-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#38BDF8] active:cursor-grabbing"
        style={{ aspectRatio: String(aspect) }}
      />
      {guide === 'face' && (
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          <ellipse cx="50" cy="42" rx="24" ry="27" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="0.6" strokeDasharray="2 1.6" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1="80" x2="100" y2="80" stroke="rgba(255,255,255,0.35)" strokeWidth="0.5" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {guide === 'card' && (
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          <rect x="1.5" y="2.4" width="97" height="95.2" rx="3.7" ry="5.9" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="0.6" strokeDasharray="2 1.6" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </div>
  )
}

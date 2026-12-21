import { useCallback, useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from 'react'
import { trimTransparent } from '../../core/pdf-stamp'

export interface SignaturePadHandle {
  /** Strokes re-drawn at 3× into a trimmed transparent canvas; null when nothing is drawn. */
  exportCanvas: () => HTMLCanvasElement | null
  clear: () => void
  undo: () => void
}

interface SignaturePadProps {
  ink: string
  label: string
  placeholder: string
  onStrokeCountChange: (count: number) => void
  ref?: Ref<SignaturePadHandle>
}

type Point = { x: number; y: number }

const LINE_WIDTH_CSS = 2.6
const PAD_HEIGHT_CSS = 180

/** Smooth stroke through the midpoints of consecutive samples (quadratic curves). */
function traceStrokes(ctx: CanvasRenderingContext2D, strokes: Point[][], scale: number, ink: string) {
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.lineWidth = LINE_WIDTH_CSS * scale
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const stroke of strokes) {
    if (stroke.length === 0) continue
    const pts = stroke.map((p) => ({ x: p.x * scale, y: p.y * scale }))
    if (pts.length === 1) {
      ctx.beginPath()
      ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < pts.length - 1; i += 1) {
      const mx = (pts[i].x + pts[i + 1].x) / 2
      const my = (pts[i].y + pts[i + 1].y) / 2
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my)
    }
    const last = pts[pts.length - 1]
    ctx.lineTo(last.x, last.y)
    ctx.stroke()
  }
}

export function SignaturePad({ ink, label, placeholder, onStrokeCountChange, ref }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const strokesRef = useRef<Point[][]>([])
  const drawingRef = useRef(false)
  const sizeRef = useRef({ width: 0, height: PAD_HEIGHT_CSS })
  const frameRef = useRef(0)
  const placeholderRef = useRef<HTMLParagraphElement | null>(null)

  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    traceStrokes(ctx, strokesRef.current, canvas.width / Math.max(1, sizeRef.current.width), ink)
    if (placeholderRef.current) placeholderRef.current.hidden = strokesRef.current.length > 0
  }, [ink])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0
      if (width <= 0) return
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      sizeRef.current = { width, height: PAD_HEIGHT_CSS }
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(PAD_HEIGHT_CSS * dpr)
      redraw()
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [redraw])

  useEffect(() => {
    redraw()
  }, [redraw])

  useEffect(() => () => cancelAnimationFrame(frameRef.current), [])

  const scheduleRedraw = () => {
    cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(redraw)
  }

  const pointFrom = (event: { clientX: number; clientY: number }): Point => {
    const rect = canvasRef.current?.getBoundingClientRect()
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) }
  }

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drawingRef.current = true
    strokesRef.current.push([pointFrom(event)])
    scheduleRedraw()
  }

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const stroke = strokesRef.current[strokesRef.current.length - 1]
    const samples = event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent]
    for (const sample of samples) stroke.push(pointFrom(sample))
    scheduleRedraw()
  }

  const endStroke = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    onStrokeCountChange(strokesRef.current.length)
  }

  useImperativeHandle(
    ref,
    () => ({
      exportCanvas: () => {
        if (strokesRef.current.length === 0) return null
        const scale = 3
        const out = document.createElement('canvas')
        out.width = Math.round(sizeRef.current.width * scale)
        out.height = Math.round(sizeRef.current.height * scale)
        const ctx = out.getContext('2d')
        if (!ctx) return null
        traceStrokes(ctx, strokesRef.current, scale, ink)
        const trimmed = trimTransparent(out)
        out.width = 0
        return trimmed
      },
      clear: () => {
        strokesRef.current = []
        onStrokeCountChange(0)
        redraw()
      },
      undo: () => {
        strokesRef.current.pop()
        onStrokeCountChange(strokesRef.current.length)
        redraw()
      },
    }),
    [ink, onStrokeCountChange, redraw],
  )

  return (
    <div
      data-theme-preserve="dark"
      className="relative overflow-hidden rounded-md border border-white/[0.10] bg-white"
    >
      <canvas
        ref={canvasRef}
        aria-label={label}
        data-testid="signature-pad"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
        className="block w-full cursor-crosshair touch-none"
        style={{ height: PAD_HEIGHT_CSS }}
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-5 bottom-10 border-b border-dashed border-[#A1A1AA]" />
      <p
        ref={placeholderRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-xs text-[#71717A]"
      >
        {placeholder}
      </p>
    </div>
  )
}

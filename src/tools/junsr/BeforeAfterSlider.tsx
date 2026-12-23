import { Columns2, MoveHorizontal, ZoomIn } from 'lucide-react'
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useT } from '../../core/preferences'

type CompareViewMode = 'split' | 'side-by-side'

interface BeforeAfterSliderProps {
  beforeUrl: string
  afterUrl: string
  beforeLabel: string
  afterLabel: string
  beforeAlt?: string
  afterAlt?: string
  hasAlpha?: boolean
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel,
  afterLabel,
  beforeAlt,
  afterAlt,
  hasAlpha = false,
}: BeforeAfterSliderProps) {
  const { pick } = useT()
  const resolvedBeforeAlt = beforeAlt ?? pick('Gambar asli sebelum upscale', 'Original image before upscale')
  const resolvedAfterAlt = afterAlt ?? pick('Gambar hasil super resolution', 'Super-resolved output image')
  const [splitPercent, setSplitPercent] = useState(50)
  const [viewMode, setViewMode] = useState<CompareViewMode>('split')
  const [zoom2x, setZoom2x] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const updateFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return
    const pct = ((clientX - rect.left) / rect.width) * 100
    setSplitPercent(Math.min(100, Math.max(0, Math.round(pct * 10) / 10)))
  }, [])

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return
    draggingRef.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    // A finger may be starting a page scroll, so the divider only follows once it moves sideways
    if (event.pointerType !== 'touch') updateFromClientX(event.clientX)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    if (event.buttons === 0) {
      draggingRef.current = false
      return
    }
    updateFromClientX(event.clientX)
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleSliderKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault()
      setSplitPercent((prev) => Math.max(0, prev - 5))
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault()
      setSplitPercent((prev) => Math.min(100, prev + 5))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setSplitPercent(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setSplitPercent(100)
    }
  }

  const surfaceBg = hasAlpha ? 'checker-preview' : 'bg-[#0A0A0C]'

  return (
    <div
      data-testid="sr-before-after"
      className="surface-panel overflow-hidden rounded-lg"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-3.5 py-2.5">
        <div className="inline-flex items-center rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
          <button
            type="button"
            id="sr-compare-mode-split"
            aria-pressed={viewMode === 'split'}
            onClick={() => setViewMode('split')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded px-3 text-xs font-medium transition-colors sm:min-h-[30px] sm:px-2.5 ${
              viewMode === 'split'
                ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                : 'text-[#71717A] hover:text-[#A1A1AA]'
            }`}
          >
            <MoveHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>{pick('Geser', 'Split Slider')}</span>
          </button>

          <button
            type="button"
            id="sr-compare-mode-side"
            aria-pressed={viewMode === 'side-by-side'}
            onClick={() => setViewMode('side-by-side')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded px-3 text-xs font-medium transition-colors sm:min-h-[30px] sm:px-2.5 ${
              viewMode === 'side-by-side'
                ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                : 'text-[#71717A] hover:text-[#A1A1AA]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>{pick('Berdampingan', 'Side-by-Side')}</span>
          </button>
        </div>

        <button
          type="button"
          id="sr-compare-zoom-btn"
          aria-pressed={zoom2x}
          onClick={() => setZoom2x((prev) => !prev)}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-3 font-mono text-[11px] font-medium transition-colors sm:min-h-[30px] sm:px-2.5 ${
            zoom2x
              ? 'border-[#38BDF8]/50 bg-[#38BDF8]/10 text-[#38BDF8]'
              : 'border-white/[0.08] bg-[#17191F] text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#F4F4F5]'
          }`}
        >
          <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>{pick('Perbesar 2×', 'Enlarge 2×')}</span>
        </button>
      </div>

      {viewMode === 'split' ? (
        <div className="p-3">
          <div
            ref={containerRef}
            data-theme-preserve="dark"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`relative mx-auto flex h-[320px] w-full select-none items-center justify-center overflow-hidden rounded-md border border-white/[0.06] touch-pan-y sm:h-[420px] ${surfaceBg}`}
          >
            {/* Each picture is clipped to its own side, so neither shows through a transparent one */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{ clipPath: `inset(0 0 0 ${splitPercent}%)` }}
            >
              <img
                src={afterUrl}
                alt={resolvedAfterAlt}
                draggable={false}
                className={`h-full w-full object-contain transition-transform duration-200 ${
                  zoom2x ? 'scale-[2]' : 'scale-100'
                }`}
              />
            </div>

            <div
              className="pointer-events-none absolute inset-0"
              style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
            >
              <img
                src={beforeUrl}
                alt={resolvedBeforeAlt}
                draggable={false}
                className={`h-full w-full object-contain transition-transform duration-200 ${
                  zoom2x ? 'scale-[2]' : 'scale-100'
                }`}
              />
            </div>

            {/* Corner labels */}
            <span className="pointer-events-none absolute top-2.5 left-2.5 rounded border border-white/[0.12] bg-[#0A0A0C]/85 px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
              {pick('Sebelum', 'Before')} · {beforeLabel}
            </span>
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 sm:top-2.5 sm:bottom-auto rounded border border-[#38BDF8]/35 bg-[#0A0A0C]/85 px-2 py-0.5 font-mono text-[10px] text-[#38BDF8]">
              {pick('Sesudah', 'After')} · {afterLabel}
            </span>

            {/* Vertical Divider & 44x44 Accessible Slider Handle */}
            <div
              role="slider"
              tabIndex={0}
              aria-label={pick(
                'Geser pembanding gambar sebelum dan sesudah',
                'Drag slider to compare before and after images',
              )}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(splitPercent)}
              onKeyDown={handleSliderKeyDown}
              style={{ left: `${splitPercent}%` }}
              className="group absolute inset-y-0 w-11 -translate-x-1/2 cursor-ew-resize focus:outline-none"
            >
              <div className="mx-auto h-full w-px bg-white/80 shadow-[0_0_8px_rgba(0,0,0,0.9)]" />
              <div className="absolute top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-[#0A0A0C]/90 text-[#F4F4F5] shadow-md transition-colors group-hover:border-[#38BDF8] group-focus-visible:outline-2 group-focus-visible:outline-[#38BDF8]">
                <MoveHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
            </div>
          </div>

          <p className="mt-2 text-center font-mono text-[11px] text-[#71717A]">
            {pick(
              `Geser garis pemisah (${Math.round(splitPercent)}%) atau tekan Perbesar 2× untuk melihat bagian tengah lebih dekat.`,
              `Drag the divider (${Math.round(splitPercent)}%) or press Enlarge 2× to look closer at the centre.`,
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2">
          <figure className="space-y-2">
            <div
              data-theme-preserve="dark"
              className={`flex h-[260px] items-center justify-center overflow-hidden rounded-md border border-white/[0.06] sm:h-[340px] ${surfaceBg}`}
            >
              <img
                src={beforeUrl}
                alt={resolvedBeforeAlt}
                className={`h-full w-full object-contain transition-transform duration-200 ${
                  zoom2x ? 'scale-[2]' : 'scale-100'
                }`}
              />
            </div>
            <figcaption className="flex items-center justify-between font-mono text-[11px] text-[#A1A1AA]">
              <span>{pick('Sebelum (Asli)', 'Before (Original)')}</span>
              <span className="text-[#71717A]">{beforeLabel}</span>
            </figcaption>
          </figure>

          <figure className="space-y-2">
            <div
              data-theme-preserve="dark"
              className={`flex h-[260px] items-center justify-center overflow-hidden rounded-md border border-[#38BDF8]/25 sm:h-[340px] ${surfaceBg}`}
            >
              <img
                src={afterUrl}
                alt={resolvedAfterAlt}
                className={`h-full w-full object-contain transition-transform duration-200 ${
                  zoom2x ? 'scale-[2]' : 'scale-100'
                }`}
              />
            </div>
            <figcaption className="flex items-center justify-between font-mono text-[11px] text-[#38BDF8]">
              <span>{pick('Sesudah (Super Resolution)', 'After (Super Resolution)')}</span>
              <span>{afterLabel}</span>
            </figcaption>
          </figure>
        </div>
      )}
    </div>
  )
}

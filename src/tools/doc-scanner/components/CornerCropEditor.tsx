import { Check, Maximize, RotateCw, Scan, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import {
  fullFrameQuad,
  orderQuadPoints,
  type DocQuad,
  type Point2D,
} from '../../../core/doc-scanner/vision'
import { useT } from '../../../core/preferences'
import type { PendingCropDraft } from '../types'

interface CornerCropEditorProps {
  draft: PendingCropDraft
  isBusy: boolean
  onAutoDetect: () => Promise<DocQuad>
  onConfirm: (quad: DocQuad, rotation: 0 | 90 | 180 | 270) => Promise<void>
  onCancel: () => void
}

const CORNER_LABELS_ID = ['Kiri Atas', 'Kanan Atas', 'Kanan Bawah', 'Kiri Bawah'] as const
const CORNER_LABELS_EN = ['Top Left', 'Top Right', 'Bottom Right', 'Bottom Left'] as const

export function CornerCropEditor({
  draft,
  isBusy,
  onAutoDetect,
  onConfirm,
  onCancel,
}: CornerCropEditorProps) {
  const { pick } = useT()
  const [quad, setQuad] = useState<DocQuad>(draft.quad)
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(draft.rotation)
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const [isDetecting, setIsDetecting] = useState(false)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef<number | null>(null)

  useEffect(() => {
    setQuad(draft.quad)
    setRotation(draft.rotation)
  }, [draft])

  const updateCornerFromPointer = useCallback((index: number, clientX: number, clientY: number) => {
    const stage = stageRef.current
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const nx = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    const ny = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))

    setQuad((prev) => {
      const copy: [Point2D, Point2D, Point2D, Point2D] = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
        { ...prev[3] },
      ]
      copy[index] = { x: nx, y: ny }
      return copy
    })
  }, [])

  const handlePointerDown = (index: number) => (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    draggingRef.current = index
    setActiveIndex(index)
    event.currentTarget.setPointerCapture(event.pointerId)
    updateCornerFromPointer(index, event.clientX, event.clientY)
  }

  const handlePointerMove = (index: number) => (event: PointerEvent<HTMLButtonElement>) => {
    if (draggingRef.current !== index) return
    event.preventDefault()
    updateCornerFromPointer(index, event.clientX, event.clientY)
  }

  const handlePointerUp = (index: number) => (event: PointerEvent<HTMLButtonElement>) => {
    if (draggingRef.current !== index) return
    draggingRef.current = null
    setActiveIndex(null)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setQuad((prev) => orderQuadPoints(prev))
  }

  const handleKeyDown = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 0.005 : 0.02
    let dx = 0
    let dy = 0
    if (event.key === 'ArrowLeft') dx = -step
    else if (event.key === 'ArrowRight') dx = step
    else if (event.key === 'ArrowUp') dy = -step
    else if (event.key === 'ArrowDown') dy = step
    else return

    event.preventDefault()
    setQuad((prev) => {
      const copy: [Point2D, Point2D, Point2D, Point2D] = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
        { ...prev[3] },
      ]
      copy[index] = {
        x: Math.min(1, Math.max(0, copy[index].x + dx)),
        y: Math.min(1, Math.max(0, copy[index].y + dy)),
      }
      return copy
    })
  }

  const handleAutoDetect = async () => {
    if (isDetecting || isBusy) return
    setIsDetecting(true)
    try {
      const detected = await onAutoDetect()
      setQuad(detected)
    } finally {
      setIsDetecting(false)
    }
  }

  const polygonPoints = quad.map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`).join(' ')

  return (
    <div
      data-testid="doc-corner-editor"
      className="surface-panel animate-enter-up overflow-hidden rounded-lg border-white/[0.12]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
            {pick('Sesuaikan 4 Sudut Dokumen', 'Adjust 4 Document Corners')}
          </h2>
          <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
            {pick(
              'Geser keempat titik sudut tepat di tepi kertas sebelum perspektif diluruskan.',
              'Drag all four corner handles onto paper edges before perspective deskewing.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            id="doc-crop-auto-btn"
            disabled={isDetecting || isBusy}
            onClick={() => void handleAutoDetect()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#38BDF8]/40 hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[34px]"
          >
            <Scan className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
            <span>{isDetecting ? pick('Mendeteksi…', 'Detecting…') : pick('Auto Deteksi', 'Auto Detect')}</span>
          </button>

          <button
            type="button"
            id="doc-crop-full-btn"
            disabled={isBusy}
            onClick={() => setQuad(fullFrameQuad())}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[34px]"
          >
            <Maximize className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            <span>{pick('Penuh', 'Full Frame')}</span>
          </button>

          <button
            type="button"
            id="doc-crop-rotate-btn"
            disabled={isBusy}
            onClick={() => setRotation((prev) => (((prev + 90) % 360) as 0 | 90 | 180 | 270))}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[34px]"
          >
            <RotateCw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            <span>{rotation}°</span>
          </button>
        </div>
      </div>

      {/* Dark-preserved crop stage locked cleanly to exact image rect */}
      <div
        data-theme-preserve="dark"
        className="flex items-center justify-center bg-[#0A0A0C] p-6 sm:p-8"
      >
        <div
          ref={stageRef}
          className="relative inline-block max-w-full select-none"
        >
          <img
            src={draft.previewUrl}
            alt={draft.sourceLabel}
            draggable={false}
            className="block max-h-[54vh] w-auto max-w-full rounded border border-white/[0.08] object-contain"
          />

          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <mask id="doc-crop-outside-mask">
                <rect x="0" y="0" width="100" height="100" fill="white" />
                <polygon points={polygonPoints} fill="black" />
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              width="100"
              height="100"
              fill="rgba(10, 10, 12, 0.55)"
              mask="url(#doc-crop-outside-mask)"
            />
            <polygon
              points={polygonPoints}
              fill="rgba(56, 189, 248, 0.08)"
              stroke="#38BDF8"
              strokeWidth="0.6"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {quad.map((pt, index) => {
            const isDragging = activeIndex === index
            const cornerName = pick(CORNER_LABELS_ID[index], CORNER_LABELS_EN[index])
            return (
              <button
                key={index}
                type="button"
                data-testid={`doc-corner-handle-${index}`}
                aria-label={`${pick('Sudut', 'Corner')} ${cornerName}`}
                onPointerDown={handlePointerDown(index)}
                onPointerMove={handlePointerMove(index)}
                onPointerUp={handlePointerUp(index)}
                onPointerCancel={handlePointerUp(index)}
                onKeyDown={handleKeyDown(index)}
                style={{
                  left: `${pt.x * 100}%`,
                  top: `${pt.y * 100}%`,
                }}
                className="group absolute z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-lg transition-transform ${
                    isDragging
                      ? 'scale-125 border-white bg-[#38BDF8]'
                      : 'border-[#38BDF8] bg-[#0A0A0C]/85 group-hover:scale-110'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isDragging ? 'bg-[#0A0A0C]' : 'bg-[#38BDF8]'
                    }`}
                  />
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] px-4 py-3">
        <button
          type="button"
          id="doc-crop-cancel-btn"
          disabled={isBusy}
          onClick={onCancel}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17191F] px-3.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40 sm:min-h-[36px]"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>{pick('Batal', 'Cancel')}</span>
        </button>

        <button
          type="button"
          id="doc-crop-confirm-btn"
          data-testid="doc-crop-confirm-btn"
          disabled={isBusy}
          onClick={() => void onConfirm(orderQuadPoints(quad), rotation)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:opacity-50 sm:min-h-[36px]"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          <span>
            {isBusy
              ? pick('Meluruskan…', 'Deskewing…')
              : pick('Terapkan & Luruskan', 'Apply & Deskew')}
          </span>
        </button>
      </div>
    </div>
  )
}

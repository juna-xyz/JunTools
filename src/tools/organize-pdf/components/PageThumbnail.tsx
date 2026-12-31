import { useEffect, useRef, useState } from 'react'
import { useT } from '../../../core/preferences'
import { getDisplayedPageSize, isAbortError, renderPdfPage, type PdfJsDocument } from '../../../core/pdf-render'

interface PageThumbnailProps {
  doc: PdfJsDocument
  pageNumber: number
  turn: number
  label: string
}

/** Pages that only fly past while scrolling are not worth drawing. */
const SETTLE_MS = 80

/**
 * A small picture of one page in a square, so that a turned page still fits. It exists only near the
 * visible part of the screen: a phone has no memory for hundreds of pages at once.
 */
export function PageThumbnail({ doc, pageNumber, turn, label }: PageThumbnailProps) {
  const { pick } = useT()
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [status, setStatus] = useState<'waiting' | 'shown' | 'failed'>('waiting')

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    let release: (() => void) | null = null

    const draw = () => {
      const controller = new AbortController()
      let canvas: HTMLCanvasElement | null = null
      const timer = window.setTimeout(async () => {
        try {
          const page = await doc.getPage(pageNumber)
          const size = getDisplayedPageSize(page)
          const edge = box.clientWidth * Math.min(2, window.devicePixelRatio || 1)
          const drawn = await renderPdfPage(page, edge / Math.max(size.width, size.height), controller.signal)
          if (controller.signal.aborted) {
            drawn.width = 0
            return
          }
          canvas = drawn
          canvas.className = 'max-h-full max-w-full rounded-[2px]'
          box.replaceChildren(canvas)
          setStatus('shown')
        } catch (err) {
          if (!controller.signal.aborted && !isAbortError(err)) setStatus('failed')
        }
      }, SETTLE_MS)
      return () => {
        window.clearTimeout(timer)
        controller.abort()
        if (canvas) {
          // Safari frees the memory of a canvas only when it has no pixels left
          canvas.width = 0
          canvas.remove()
          void doc.getPage(pageNumber).then((page) => page.cleanup(), () => undefined)
        }
        setStatus('waiting')
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const isNear = entries[entries.length - 1].isIntersecting
        if (isNear) release ??= draw()
        else {
          release?.()
          release = null
        }
      },
      { rootMargin: '300px 0px' },
    )
    observer.observe(box)
    return () => {
      observer.disconnect()
      release?.()
    }
  }, [doc, pageNumber])

  return (
    <div className="relative aspect-square w-full overflow-hidden bg-[#0A0A0C] p-2.5">
      <div
        ref={boxRef}
        role="img"
        aria-label={label}
        data-testid="page-thumbnail"
        data-status={status}
        className="flex h-full w-full items-center justify-center transition-transform duration-150 motion-reduce:transition-none"
        style={{ transform: `rotate(${turn}deg)` }}
      />
      {status === 'waiting' && (
        <div aria-hidden="true" className="absolute inset-x-[20%] inset-y-2.5 rounded-[2px] bg-[#17191F]" />
      )}
      {status === 'failed' && (
        <p className="absolute inset-0 flex items-center justify-center p-3 text-center text-[11px] text-zinc-400">
          {pick('Pratinjau halaman gagal dimuat.', 'Page preview failed to load.')}
        </p>
      )}
    </div>
  )
}

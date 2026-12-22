import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../../core/preferences'
import {
  findRenderGap,
  getDisplayedPageSize,
  isAbortError,
  renderPdfPage,
  type PdfJsDocument,
} from '../../core/pdf-render'

interface PdfPageCanvasProps {
  doc: PdfJsDocument
  pageNumber: number
  label: string
  /** Live drawing on top of the rendered page (canvas px), e.g. a watermark preview. */
  decorate?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
  /** Absolutely-positioned overlays (percent-based) such as a draggable signature. */
  children?: ReactNode
  className?: string
}

interface RenderedPage {
  doc: PdfJsDocument
  pageNumber: number
  /** `null` when the page could not be rendered. */
  bitmap: HTMLCanvasElement | null
  /** pdf.js could not show an image or font of this page. */
  incomplete: boolean
}

/**
 * Renders one PDF page at the container's width × devicePixelRatio. The page bitmap is cached,
 * so changing `decorate` only repaints — pdf.js re-renders only on resize or page change.
 */
export function PdfPageCanvas({ doc, pageNumber, label, decorate, children, className = '' }: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [aspect, setAspect] = useState<number | null>(null)
  const [cssWidth, setCssWidth] = useState(0)
  const [rendered, setRendered] = useState<RenderedPage | null>(null)
  const { pick } = useT()
  // Until the new page is ready the old one must not stand in for it
  const current = rendered && rendered.doc === doc && rendered.pageNumber === pageNumber ? rendered : null
  const bitmap = current?.bitmap ?? null

  useEffect(() => {
    const el = wrapperRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? 0)
      // Ignore sub-24px jitter (scrollbars, sticky bars) to avoid needless pdf.js re-renders
      setCssWidth((prev) => (Math.abs(prev - width) >= 24 || prev === 0 ? width : prev))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (cssWidth <= 0) return
    const controller = new AbortController()
    void (async () => {
      try {
        const page = await doc.getPage(pageNumber)
        if (controller.signal.aborted) return
        const size = getDisplayedPageSize(page)
        setAspect(size.width / size.height)
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        const nextBitmap = await renderPdfPage(page, (cssWidth * dpr) / size.width, controller.signal)
        if (controller.signal.aborted) nextBitmap.width = 0
        else setRendered({ doc, pageNumber, bitmap: nextBitmap, incomplete: findRenderGap(doc, page) !== null })
      } catch (err) {
        if (!controller.signal.aborted && !isAbortError(err)) {
          setRendered({ doc, pageNumber, bitmap: null, incomplete: false })
        }
      }
    })()
    return () => controller.abort()
  }, [cssWidth, doc, pageNumber])

  // Decoded images of a page stay in memory until told otherwise; drop them when leaving the page
  useEffect(
    () => () => {
      void doc.getPage(pageNumber).then((page) => page.cleanup(), () => undefined)
    },
    [doc, pageNumber],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!bitmap || !canvas) return
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(bitmap, 0, 0)
    decorate?.(ctx, canvas.width, canvas.height)
  }, [bitmap, decorate])

  useEffect(
    () => () => {
      if (rendered?.bitmap) rendered.bitmap.width = 0
    },
    [rendered],
  )

  return (
    <>
      <div
        ref={wrapperRef}
        data-theme-preserve="dark"
        className={`relative w-full overflow-hidden rounded-md border border-white/[0.10] bg-white ${className}`}
        style={{ aspectRatio: aspect ? String(aspect) : '0.7071' }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={label}
          className={`absolute inset-0 h-full w-full ${bitmap ? 'opacity-100 transition-opacity duration-200' : 'opacity-0'}`}
        />
        {!current && <div aria-hidden="true" className="absolute inset-0 animate-pulse bg-[#E4E4E7]" />}
        {current && !bitmap && (
          <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-[#52525B]">
            {pick('Pratinjau halaman gagal dimuat.', 'Page preview failed to load.')}
          </p>
        )}
        {children}
      </div>
      {current?.incomplete && (
        <p role="status" className="mt-2 text-center text-xs text-amber-300">
          {pick(
            'Ada gambar atau font di halaman ini yang tidak bisa ditampilkan di pratinjau.',
            'An image or font on this page can’t be shown in the preview.',
          )}
        </p>
      )}
    </>
  )
}

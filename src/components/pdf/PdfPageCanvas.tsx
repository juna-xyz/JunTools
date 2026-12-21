import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../../core/preferences'
import {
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

/**
 * Renders one PDF page at the container's width × devicePixelRatio. The page bitmap is cached,
 * so changing `decorate` only repaints — pdf.js re-renders only on resize or page change.
 */
export function PdfPageCanvas({ doc, pageNumber, label, decorate, children, className = '' }: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const cacheRef = useRef<HTMLCanvasElement | null>(null)
  const [aspect, setAspect] = useState<number | null>(null)
  const [cssWidth, setCssWidth] = useState(0)
  const [renderVersion, setRenderVersion] = useState(0)
  const [failed, setFailed] = useState(false)
  const { pick } = useT()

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
    let cancelled = false
    void doc.getPage(pageNumber).then((page) => {
      if (cancelled) return
      const size = getDisplayedPageSize(page)
      setAspect(size.width / size.height)
    })
    return () => {
      cancelled = true
    }
  }, [doc, pageNumber])

  useEffect(() => {
    if (cssWidth <= 0) return
    const controller = new AbortController()
    void (async () => {
      try {
        const page = await doc.getPage(pageNumber)
        const size = getDisplayedPageSize(page)
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        const rendered = await renderPdfPage(page, (cssWidth * dpr) / size.width, controller.signal)
        if (controller.signal.aborted) {
          rendered.width = 0
          return
        }
        if (cacheRef.current) cacheRef.current.width = 0
        cacheRef.current = rendered
        setFailed(false)
        setRenderVersion((v) => v + 1)
      } catch (err) {
        if (!isAbortError(err)) setFailed(true)
      }
    })()
    return () => controller.abort()
  }, [cssWidth, doc, pageNumber])

  useEffect(() => {
    const cached = cacheRef.current
    const canvas = canvasRef.current
    if (!cached || !canvas || renderVersion === 0) return
    canvas.width = cached.width
    canvas.height = cached.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(cached, 0, 0)
    decorate?.(ctx, canvas.width, canvas.height)
  }, [decorate, renderVersion])

  useEffect(
    () => () => {
      if (cacheRef.current) cacheRef.current.width = 0
    },
    [],
  )

  return (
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
        className={`absolute inset-0 h-full w-full transition-opacity duration-200 ${renderVersion > 0 ? 'opacity-100' : 'opacity-0'}`}
      />
      {renderVersion === 0 && !failed && (
        <div aria-hidden="true" className="absolute inset-0 animate-pulse bg-[#E4E4E7]" />
      )}
      {failed && (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-[#52525B]">
          {pick('Pratinjau halaman gagal dimuat.', 'Page preview failed to load.')}
        </p>
      )}
      {children}
    </div>
  )
}

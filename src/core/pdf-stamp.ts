import caveatLatinExtUrl from '../assets/fonts/caveat-latin-ext.woff2?url'
import caveatLatinUrl from '../assets/fonts/caveat-latin.woff2?url'
import dancingLatinExtUrl from '../assets/fonts/dancing-script-latin-ext.woff2?url'
import dancingLatinUrl from '../assets/fonts/dancing-script-latin.woff2?url'
import vibesLatinExtUrl from '../assets/fonts/great-vibes-latin-ext.woff2?url'
import vibesLatinUrl from '../assets/fonts/great-vibes-latin.woff2?url'
import { clampCanvasDimensions } from './limits'
import {
  canvasToBlob,
  loadPdfLibDocument,
  openPdfJsDocument,
  rasterizePdf,
  scaleForDpi,
  throwIfAborted,
  yieldToBrowser,
} from './pdf-render'

/**
 * Shared Canvas + PDF stamping helpers for Tanda Tangan PDF (`/sign-pdf`) and
 * Watermark KTP/Dokumen (`/watermark-doc`). Everything runs locally in the tab.
 */

// ── Geometry: on-screen page rect → PDF user space ──────────────────────────

/** Fractions (0..1) of the page *as displayed* (crop box, /Rotate applied), top-left origin. */
export interface NormalizedRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PdfBox {
  x: number
  y: number
  width: number
  height: number
}

export interface PdfImagePlacement {
  x: number
  y: number
  width: number
  height: number
  /** Counter-clockwise degrees for pdf-lib `drawImage` so the stamp looks upright to the reader. */
  rotate: 0 | 90 | 180 | 270
}

export function normalizeRotation(angle: number): 0 | 90 | 180 | 270 {
  const r = (((Math.round(angle / 90) * 90) % 360) + 360) % 360
  return r as 0 | 90 | 180 | 270
}

/**
 * Maps a rect picked on the displayed page to pdf-lib `drawImage` arguments. Pages with
 * /Rotate are shown turned clockwise, so the image is drawn counter-rotated around its
 * bottom-left corner inside the unrotated crop box.
 */
export function placementForDisplayRect(rect: NormalizedRect, box: PdfBox, rotation: number): PdfImagePlacement {
  const rot = normalizeRotation(rotation)
  const swap = rot === 90 || rot === 270
  const dispW = swap ? box.height : box.width
  const dispH = swap ? box.width : box.height
  const L = rect.x * dispW
  const T = rect.y * dispH
  const W = rect.width * dispW
  const H = rect.height * dispH
  switch (rot) {
    case 90:
      return { x: box.x + T + H, y: box.y + L, width: W, height: H, rotate: 90 }
    case 180:
      return { x: box.x + box.width - L, y: box.y + T + H, width: W, height: H, rotate: 180 }
    case 270:
      return { x: box.x + box.width - T - H, y: box.y + box.height - L, width: W, height: H, rotate: 270 }
    default:
      return { x: box.x + L, y: box.y + dispH - T - H, width: W, height: H, rotate: 0 }
  }
}

export interface PdfStamp {
  pageIndex: number
  rect: NormalizedRect
  png: Uint8Array
}

/** Embeds transparent PNG stamps on top of the original (vector) page content. */
export async function stampPngsOnPdf(pdfBytes: Uint8Array, stamps: readonly PdfStamp[]): Promise<Uint8Array> {
  const { degrees } = await import('pdf-lib')
  const doc = await loadPdfLibDocument(pdfBytes)
  const embedded = new Map<Uint8Array, Awaited<ReturnType<typeof doc.embedPng>>>()
  const pages = doc.getPages()
  for (const stamp of stamps) {
    const page = pages[stamp.pageIndex]
    if (!page) continue
    let image = embedded.get(stamp.png)
    if (!image) {
      image = await doc.embedPng(stamp.png)
      embedded.set(stamp.png, image)
    }
    const placement = placementForDisplayRect(stamp.rect, page.getCropBox(), page.getRotation().angle)
    page.drawImage(image, { ...placement, rotate: degrees(placement.rotate) })
  }
  return doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false })
}

// ── Watermark ───────────────────────────────────────────────────────────────

export type WatermarkPattern = 'diagonal' | 'center'

export interface WatermarkStyle {
  text: string
  pattern: WatermarkPattern
  /** 0.05 – 0.8 */
  opacity: number
  /** Font size as % of the page's shorter side. */
  sizePct: number
  color: string
  /** Degrees, positive tilts the text up to the right. */
  angle: number
}

const WATERMARK_FONT = "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"

/** Make sure the web font is ready before drawing to canvas (otherwise the fallback face is baked in). */
export async function ensureCanvasFont(spec: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    await document.fonts.load(spec)
  } catch {
    // Offline or blocked font: canvas falls back to the system face
  }
}

export function ensureWatermarkFont(): Promise<void> {
  return ensureCanvasFont(`700 48px ${WATERMARK_FONT}`)
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  // ASCII whitespace only: a no-break space (e.g. before "·") must keep its neighbours together
  const words = text.split(/[ \t\n]+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines.length > 0 ? lines : ['']
}

/** Draws the watermark over a page/photo of `width`×`height` px (display orientation). */
export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: WatermarkStyle,
): void {
  const text = style.text.trim()
  if (!text || width < 2 || height < 2) return
  const shortSide = Math.min(width, height)
  let fontPx = Math.max(8, (style.sizePct / 100) * shortSide)
  const rad = (-style.angle * Math.PI) / 180

  ctx.save()
  ctx.globalAlpha = Math.min(0.9, Math.max(0.03, style.opacity))
  ctx.fillStyle = style.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.translate(width / 2, height / 2)
  ctx.rotate(rad)

  if (style.pattern === 'center') {
    // Fit the rotated block inside the page: the usable length depends on the angle
    const cos = Math.abs(Math.cos(rad))
    const sin = Math.abs(Math.sin(rad))
    const maxLine = Math.min(width / Math.max(cos, 0.01), height / Math.max(sin, 0.01), Math.hypot(width, height)) * 0.86
    ctx.font = `700 ${fontPx}px ${WATERMARK_FONT}`
    let lines = wrapLines(ctx, text, maxLine)
    while (lines.length > 4 && fontPx > 10) {
      fontPx *= 0.85
      ctx.font = `700 ${fontPx}px ${WATERMARK_FONT}`
      lines = wrapLines(ctx, text, maxLine)
    }
    const lineHeight = fontPx * 1.2
    const startY = -((lines.length - 1) * lineHeight) / 2
    lines.forEach((line, i) => ctx.fillText(line, 0, startY + i * lineHeight))
  } else {
    ctx.font = `700 ${fontPx}px ${WATERMARK_FONT}`
    const textWidth = ctx.measureText(text).width
    const stepX = textWidth + fontPx * 2.2
    const stepY = fontPx * 3.4
    const reach = Math.hypot(width, height) / 2 + Math.max(stepX, stepY)
    let row = 0
    for (let y = -reach; y <= reach; y += stepY, row += 1) {
      const offset = row % 2 === 0 ? 0 : stepX / 2
      for (let x = -reach - offset; x <= reach; x += stepX) {
        ctx.fillText(text, x, y)
      }
    }
  }
  ctx.restore()
}

export interface WatermarkPdfOptions {
  /** true = bake the watermark into page pixels (can't be deleted with a PDF editor). */
  flatten: boolean
  dpi?: number
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
}

/** Long side of the transparent overlay PNG used in the vector-preserving mode. */
const OVERLAY_LONG_SIDE_PX = 1800

export async function watermarkPdf(
  pdfBytes: Uint8Array,
  style: WatermarkStyle,
  options: WatermarkPdfOptions,
): Promise<Uint8Array> {
  await ensureWatermarkFont()

  if (options.flatten) {
    const { doc, close } = await openPdfJsDocument(pdfBytes)
    try {
      return await rasterizePdf(doc, {
        scaleFor: (width, height) => scaleForDpi(width, height, options.dpi ?? 150),
        quality: 0.85,
        decorate: (ctx, w, h) => drawWatermark(ctx, w, h, style),
        signal: options.signal,
        onPage: options.onProgress,
      })
    } finally {
      close()
    }
  }

  const { degrees } = await import('pdf-lib')
  const doc = await loadPdfLibDocument(pdfBytes)
  const pages = doc.getPages()
  const overlays = new Map<string, Awaited<ReturnType<typeof doc.embedPng>>>()
  for (let i = 0; i < pages.length; i += 1) {
    throwIfAborted(options.signal)
    options.onProgress?.(i, pages.length)
    const page = pages[i]
    const box = page.getCropBox()
    const rotation = normalizeRotation(page.getRotation().angle)
    const swap = rotation === 90 || rotation === 270
    const dispW = swap ? box.height : box.width
    const dispH = swap ? box.width : box.height
    const key = `${Math.round(dispW)}x${Math.round(dispH)}`
    let overlay = overlays.get(key)
    if (!overlay) {
      const scale = OVERLAY_LONG_SIDE_PX / Math.max(dispW, dispH)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(dispW * scale))
      canvas.height = Math.max(1, Math.round(dispH * scale))
      try {
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Kanvas tidak tersedia (memori browser penuh).')
        drawWatermark(ctx, canvas.width, canvas.height, style)
        const png = await canvasToBlob(canvas, 'image/png')
        overlay = await doc.embedPng(new Uint8Array(await png.arrayBuffer()))
        overlays.set(key, overlay)
      } finally {
        canvas.width = 0
        canvas.height = 0
      }
    }
    const placement = placementForDisplayRect({ x: 0, y: 0, width: 1, height: 1 }, box, rotation)
    page.drawImage(overlay, { ...placement, rotate: degrees(placement.rotate) })
    await yieldToBrowser()
  }
  throwIfAborted(options.signal)
  options.onProgress?.(pages.length, pages.length)
  return doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false })
}

/** Renders `source` with the watermark burned in (iOS-safe canvas size). */
export async function watermarkImage(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  style: WatermarkStyle,
  mime: 'image/jpeg' | 'image/png',
): Promise<{ blob: Blob; width: number; height: number }> {
  await ensureWatermarkFont()
  const { width, height } = clampCanvasDimensions(sourceWidth, sourceHeight)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Kanvas tidak tersedia (memori browser penuh).')
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, width, height)
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, width, height)
    drawWatermark(ctx, width, height, style)
    const blob = await canvasToBlob(canvas, mime, 0.9)
    return { blob, width, height }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

// ── Signature images ────────────────────────────────────────────────────────

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const value = Number.parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** Crops a canvas to its non-transparent pixels plus padding; null when it's (almost) empty. */
export function trimTransparent(source: HTMLCanvasElement, padRatio = 0.04): HTMLCanvasElement | null {
  const ctx = source.getContext('2d', { willReadFrequently: true })
  if (!ctx || source.width === 0 || source.height === 0) return null
  const { data, width, height } = ctx.getImageData(0, 0, source.width, source.height)
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 24) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) return null
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * padRatio) + 2
  const sx = Math.max(0, minX - pad)
  const sy = Math.max(0, minY - pad)
  const sw = Math.min(width, maxX + pad + 1) - sx
  const sh = Math.min(height, maxY + pad + 1) - sy
  const out = document.createElement('canvas')
  out.width = sw
  out.height = sh
  out.getContext('2d')?.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh)
  return out
}

/**
 * Lifts pen ink off a photo of paper: luminance is normalized by a coarse local "paper white"
 * map (so phone shadows/vignetting don't turn grey), then mapped to alpha and recoloured.
 */
export function extractInkFromPhoto(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  inkHex: string,
): HTMLCanvasElement | null {
  const longSide = Math.max(sourceWidth, sourceHeight)
  const scale = Math.min(1, 1600 / longSide)
  const width = Math.max(1, Math.round(sourceWidth * scale))
  const height = Math.max(1, Math.round(sourceHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(source, 0, 0, width, height)
  const image = ctx.getImageData(0, 0, width, height)
  const px = image.data
  const n = width * height
  const lum = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    lum[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]
  }

  // Paper-white map: per-cell max, dilated 3×3 (strokes never fill a whole neighbourhood)
  const cell = Math.max(8, Math.round(Math.max(width, height) / 48))
  const gw = Math.ceil(width / cell)
  const gh = Math.ceil(height / cell)
  const cellMax = new Float32Array(gw * gh)
  for (let y = 0; y < height; y += 1) {
    const gy = Math.floor(y / cell)
    for (let x = 0; x < width; x += 1) {
      const gi = gy * gw + Math.floor(x / cell)
      const v = lum[y * width + x]
      if (v > cellMax[gi]) cellMax[gi] = v
    }
  }
  const paper = new Float32Array(gw * gh)
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      let m = 0
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const yy = gy + dy
          const xx = gx + dx
          if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) m = Math.max(m, cellMax[yy * gw + xx])
        }
      }
      paper[gy * gw + gx] = Math.max(48, m)
    }
  }

  const [ir, ig, ib] = hexToRgb(inkHex)
  const HI = 0.8 // ≥ 80% of local paper brightness → background
  const LO = 0.5 // ≤ 50% → full ink
  for (let y = 0; y < height; y += 1) {
    const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / cell - 0.5))
    const y0 = Math.floor(fy)
    const y1 = Math.min(gh - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < width; x += 1) {
      const fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / cell - 0.5))
      const x0 = Math.floor(fx)
      const x1 = Math.min(gw - 1, x0 + 1)
      const tx = fx - x0
      const bg =
        (paper[y0 * gw + x0] * (1 - tx) + paper[y0 * gw + x1] * tx) * (1 - ty) +
        (paper[y1 * gw + x0] * (1 - tx) + paper[y1 * gw + x1] * tx) * ty
      const ratio = lum[y * width + x] / bg
      const alpha = Math.min(1, Math.max(0, (HI - ratio) / (HI - LO)))
      const o = (y * width + x) * 4
      px[o] = ir
      px[o + 1] = ig
      px[o + 2] = ib
      px[o + 3] = Math.round(alpha * 255)
    }
  }
  ctx.putImageData(image, 0, 0)
  const trimmed = trimTransparent(canvas)
  canvas.width = 0
  canvas.height = 0
  return trimmed
}

export const SIGNATURE_FONTS = [
  { id: 'caveat', label: 'Santai', family: 'Caveat', weight: 600, latin: caveatLatinUrl, latinExt: caveatLatinExtUrl },
  { id: 'dancing', label: 'Rapi', family: 'Dancing Script', weight: 600, latin: dancingLatinUrl, latinExt: dancingLatinExtUrl },
  { id: 'vibes', label: 'Elegan', family: 'Great Vibes', weight: 400, latin: vibesLatinUrl, latinExt: vibesLatinExtUrl },
] as const

export type SignatureFontId = (typeof SIGNATURE_FONTS)[number]['id']

// Same subsets as the UI fonts in index.css: latin-ext only downloads when a name needs it
const LATIN_RANGE =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
const LATIN_EXT_RANGE =
  'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'

let signatureFontsRegistered = false

/** Lazily registers the self-hosted handwriting faces (SIL OFL, see assets/fonts/OFL.txt) and waits for them. */
export async function loadSignatureFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts || typeof FontFace === 'undefined') return
  if (!signatureFontsRegistered) {
    signatureFontsRegistered = true
    for (const font of SIGNATURE_FONTS) {
      const descriptors = { weight: String(font.weight), style: 'normal', display: 'swap' } as const
      document.fonts.add(new FontFace(font.family, `url("${font.latinExt}") format('woff2')`, { ...descriptors, unicodeRange: LATIN_EXT_RANGE }))
      document.fonts.add(new FontFace(font.family, `url("${font.latin}") format('woff2')`, { ...descriptors, unicodeRange: LATIN_RANGE }))
    }
  }
  await Promise.all(SIGNATURE_FONTS.map((f) => ensureCanvasFont(`${f.weight} 64px '${f.family}'`)))
}

export function renderTypedSignature(text: string, fontId: SignatureFontId, inkHex: string): HTMLCanvasElement | null {
  const value = text.trim().slice(0, 60)
  if (!value) return null
  const font = SIGNATURE_FONTS.find((f) => f.id === fontId) ?? SIGNATURE_FONTS[0]
  const sizePx = 160
  const fontSpec = `${font.weight} ${sizePx}px '${font.family}', cursive`
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.font = fontSpec
  const width = Math.ceil(ctx.measureText(value).width + sizePx)
  canvas.width = Math.min(4000, width)
  canvas.height = Math.round(sizePx * 1.8)
  ctx.font = fontSpec
  ctx.fillStyle = inkHex
  ctx.textBaseline = 'middle'
  ctx.fillText(value, sizePx / 2, canvas.height / 2, canvas.width - sizePx)
  const trimmed = trimTransparent(canvas)
  canvas.width = 0
  canvas.height = 0
  return trimmed
}

/** Final stamp: signature scaled to a crisp height plus an optional date caption, as PNG bytes. */
export async function composeSignatureStamp(
  signature: HTMLCanvasElement,
  caption: string | null,
  inkHex: string,
): Promise<{ png: Uint8Array; aspect: number }> {
  await ensureWatermarkFont()
  const sigHeight = 320
  const sigWidth = Math.max(1, Math.round((signature.width / signature.height) * sigHeight))
  const scale = Math.min(1, 1600 / sigWidth)
  const w = Math.round(sigWidth * scale)
  const h = Math.round(sigHeight * scale)
  const captionPx = caption ? Math.round(h * 0.2) : 0
  const gap = caption ? Math.round(captionPx * 0.5) : 0
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Kanvas tidak tersedia (memori browser penuh).')
  if (caption) ctx.font = `500 ${captionPx}px ${WATERMARK_FONT}`
  const captionWidth = caption ? Math.ceil(ctx.measureText(caption).width) : 0
  canvas.width = Math.max(w, captionWidth)
  canvas.height = h + gap + captionPx + (caption ? Math.round(captionPx * 0.3) : 0)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(signature, Math.round((canvas.width - w) / 2), 0, w, h)
  if (caption) {
    ctx.font = `500 ${captionPx}px ${WATERMARK_FONT}`
    ctx.fillStyle = inkHex
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(caption, canvas.width / 2, h + gap)
  }
  try {
    const blob = await canvasToBlob(canvas, 'image/png')
    return { png: new Uint8Array(await blob.arrayBuffer()), aspect: canvas.width / canvas.height }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

/**
 * Print-exact layouts for Pas Foto & KTP sheets (`/id-photo-sheet`) plus a light, model-free
 * plain-background replacer. Physical sizes are in millimetres; pixels at `PRINT_DPI`.
 */
export type PaperId = 'a4' | 'f4' | '4r'
export type PhotoSizeId = '2x3' | '3x4' | '4x6'

export interface SizeMm {
  widthMm: number
  heightMm: number
}

export const PAPER_SIZES: Record<PaperId, SizeMm & { label: string }> = {
  a4: { widthMm: 210, heightMm: 297, label: 'A4' },
  f4: { widthMm: 215, heightMm: 330, label: 'F4 / Folio' },
  '4r': { widthMm: 101.6, heightMm: 152.4, label: '4R (4×6")' },
}

export const PHOTO_SIZES: Record<PhotoSizeId, SizeMm & { label: string }> = {
  '2x3': { widthMm: 20, heightMm: 30, label: '2×3 cm' },
  '3x4': { widthMm: 30, heightMm: 40, label: '3×4 cm' },
  '4x6': { widthMm: 40, heightMm: 60, label: '4×6 cm' },
}

/** ISO/IEC 7810 ID-1 (e-KTP), landscape. */
export const KTP_SIZE: SizeMm = { widthMm: 85.6, heightMm: 53.98 }
const KTP_CORNER_MM = 3.18

export const PRINT_DPI = 300
export const PT_PER_MM = 72 / 25.4

export const BACKGROUND_COLORS = {
  red: '#DB1514',
  blue: '#0090FF',
  white: '#FFFFFF',
} as const
export type BackgroundColorId = keyof typeof BACKGROUND_COLORS

export function mmToPx(mm: number, dpi = PRINT_DPI): number {
  return Math.round((mm / 25.4) * dpi)
}

export interface SheetSlot {
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
}

export interface SheetLayout {
  paperWidthMm: number
  paperHeightMm: number
  slots: SheetSlot[]
  /** Max photos that fit (photo mode). */
  capacity: number
}

const PRINTER_MARGIN_MM = 5
const CUT_GAP_MM = 2

function gridFit(pageW: number, pageH: number, cell: SizeMm): { cols: number; rows: number } {
  const usableW = pageW - PRINTER_MARGIN_MM * 2
  const usableH = pageH - PRINTER_MARGIN_MM * 2
  return {
    cols: Math.max(0, Math.floor((usableW + CUT_GAP_MM) / (cell.widthMm + CUT_GAP_MM))),
    rows: Math.max(0, Math.floor((usableH + CUT_GAP_MM) / (cell.heightMm + CUT_GAP_MM))),
  }
}

/**
 * Packs identical photos on the paper (orientation picked for the most copies, portrait on ties),
 * centred, filled row by row from the top so leftover paper stays in one piece.
 */
export function layoutPhotoSheet(paperId: PaperId, photoId: PhotoSizeId, count?: number): SheetLayout {
  const paper = PAPER_SIZES[paperId]
  const photo = PHOTO_SIZES[photoId]
  const portrait = gridFit(paper.widthMm, paper.heightMm, photo)
  const landscape = gridFit(paper.heightMm, paper.widthMm, photo)
  const useLandscape = landscape.cols * landscape.rows > portrait.cols * portrait.rows
  const pageW = useLandscape ? paper.heightMm : paper.widthMm
  const pageH = useLandscape ? paper.widthMm : paper.heightMm
  const { cols, rows } = useLandscape ? landscape : portrait
  const capacity = cols * rows
  const total = Math.max(0, Math.min(capacity, Math.floor(count ?? capacity)))
  const gridW = cols * photo.widthMm + Math.max(0, cols - 1) * CUT_GAP_MM
  const gridH = rows * photo.heightMm + Math.max(0, rows - 1) * CUT_GAP_MM
  const originX = (pageW - gridW) / 2
  const originY = (pageH - gridH) / 2
  const slots: SheetSlot[] = []
  for (let i = 0; i < total; i += 1) {
    const col = i % cols
    const row = Math.floor(i / cols)
    slots.push({
      xMm: originX + col * (photo.widthMm + CUT_GAP_MM),
      yMm: originY + row * (photo.heightMm + CUT_GAP_MM),
      widthMm: photo.widthMm,
      heightMm: photo.heightMm,
    })
  }
  return { paperWidthMm: pageW, paperHeightMm: pageH, slots, capacity }
}

/** Front above back, centred horizontally, in the upper part of a portrait A4/F4 sheet. */
export function layoutKtpSheet(paperId: 'a4' | 'f4'): SheetLayout {
  const paper = PAPER_SIZES[paperId]
  const x = (paper.widthMm - KTP_SIZE.widthMm) / 2
  const top = 30
  const gap = 12
  const slots: SheetSlot[] = [
    { xMm: x, yMm: top, ...KTP_SIZE },
    { xMm: x, yMm: top + KTP_SIZE.heightMm + gap, ...KTP_SIZE },
  ]
  return { paperWidthMm: paper.widthMm, paperHeightMm: paper.heightMm, slots, capacity: 2 }
}

export interface SheetRenderOptions {
  /** One image per slot; a single image is repeated in every slot. */
  images: readonly CanvasImageSource[]
  cutLines: boolean
  roundedCorners?: boolean
  dpi?: number
}

/** Renders the sheet at print resolution on white paper. The caller frees the canvas. */
export function renderSheet(layout: SheetLayout, options: SheetRenderOptions): HTMLCanvasElement {
  const dpi = options.dpi ?? PRINT_DPI
  const canvas = document.createElement('canvas')
  canvas.width = mmToPx(layout.paperWidthMm, dpi)
  canvas.height = mmToPx(layout.paperHeightMm, dpi)
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Kanvas tidak tersedia (memori browser penuh).')
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  const px = (mm: number) => (mm / 25.4) * dpi
  const radius = options.roundedCorners ? px(KTP_CORNER_MM) : 0

  layout.slots.forEach((slot, i) => {
    const image = options.images[Math.min(i, options.images.length - 1)]
    if (!image) return
    const x = px(slot.xMm)
    const y = px(slot.yMm)
    const w = px(slot.widthMm)
    const h = px(slot.heightMm)
    ctx.save()
    if (radius > 0 && typeof ctx.roundRect === 'function') {
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, radius)
      ctx.clip()
    }
    ctx.drawImage(image, x, y, w, h)
    ctx.restore()

    if (options.cutLines) {
      ctx.save()
      ctx.strokeStyle = '#9CA3AF'
      ctx.lineWidth = Math.max(1, dpi / 200)
      ctx.setLineDash([px(1.5), px(1)])
      const inset = -ctx.lineWidth / 2 - px(0.25)
      ctx.beginPath()
      if (radius > 0 && typeof ctx.roundRect === 'function') {
        ctx.roundRect(x + inset, y + inset, w - inset * 2, h - inset * 2, radius - inset)
      } else {
        ctx.rect(x + inset, y + inset, w - inset * 2, h - inset * 2)
      }
      ctx.stroke()
      ctx.restore()
    }
  })
  return canvas
}

/** One-page PDF at the exact paper size, so "Actual size / 100%" printing is 1:1. */
export async function sheetToPdf(jpeg: Blob, layout: SheetLayout): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  doc.setProducer('JunTools')
  doc.setCreator('JunTools')
  const image = await doc.embedJpg(new Uint8Array(await jpeg.arrayBuffer()))
  const width = layout.paperWidthMm * PT_PER_MM
  const height = layout.paperHeightMm * PT_PER_MM
  doc.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height })
  return doc.save({ useObjectStreams: true })
}

// ── Plain background replacement (flood fill + colour key, no AI model) ─────

const SRGB_TO_LINEAR = new Float32Array(256)
for (let i = 0; i < 256; i += 1) {
  const c = i / 255
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116
}

function toLab(r: number, g: number, b: number, out: Float32Array, o: number): void {
  const lr = SRGB_TO_LINEAR[r]
  const lg = SRGB_TO_LINEAR[g]
  const lb = SRGB_TO_LINEAR[b]
  const x = labF((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047)
  const y = labF(0.2126 * lr + 0.7152 * lg + 0.0722 * lb)
  const z = labF((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883)
  out[o] = 116 * y - 16
  out[o + 1] = 500 * (x - y)
  out[o + 2] = 200 * (y - z)
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

function boxBlurInPlace(data: Float32Array, width: number, height: number, radius: number): void {
  if (radius < 1) return
  const tmp = new Float32Array(data.length)
  const span = radius * 2 + 1
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    for (let x = 0; x < width; x += 1) {
      let sum = 0
      for (let k = -radius; k <= radius; k += 1) sum += data[row + Math.min(width - 1, Math.max(0, x + k))]
      tmp[row + x] = sum / span
    }
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0
      for (let k = -radius; k <= radius; k += 1) sum += tmp[Math.min(height - 1, Math.max(0, y + k)) * width + x]
      data[y * width + x] = sum / span
    }
  }
}

export interface BackgroundReplaceResult {
  /** Share of pixels recognised as background (0..1): too low = not a plain backdrop, too high = leaked. */
  coverage: number
}

/**
 * Replaces a plain backdrop in-place: seeds from the top and side edges (not the bottom, where
 * shoulders/clothes are), grows through pixels close to the backdrop colour — following gentle
 * lighting gradients — then feathers the mask and removes the old colour's spill at hair edges.
 * `tolerance` is a CIE76 ΔE (≈ 8 strict … 45 loose).
 */
export function replacePlainBackground(
  canvas: HTMLCanvasElement,
  colorHex: string,
  tolerance: number,
): BackgroundReplaceResult {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const { width, height } = canvas
  if (!ctx || width < 8 || height < 8) return { coverage: 0 }
  const image = ctx.getImageData(0, 0, width, height)
  const px = image.data
  const n = width * height
  const lab = new Float32Array(n * 3)
  for (let i = 0; i < n; i += 1) toLab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2], lab, i * 3)

  // Backdrop colour: median of the top edge and the upper 60% of both side edges
  const seeds: number[] = []
  for (let x = 0; x < width; x += 1) seeds.push(x)
  const sideRows = Math.floor(height * 0.6)
  for (let y = 1; y < sideRows; y += 1) seeds.push(y * width, y * width + width - 1)
  const bgR = median(seeds.map((i) => px[i * 4]))
  const bgG = median(seeds.map((i) => px[i * 4 + 1]))
  const bgB = median(seeds.map((i) => px[i * 4 + 2]))
  const bgLab = new Float32Array(3)
  toLab(bgR, bgG, bgB, bgLab, 0)

  const distBg = (i: number) =>
    Math.hypot(lab[i * 3] - bgLab[0], lab[i * 3 + 1] - bgLab[1], lab[i * 3 + 2] - bgLab[2])
  const distPair = (i: number, j: number) =>
    Math.hypot(lab[i * 3] - lab[j * 3], lab[i * 3 + 1] - lab[j * 3 + 1], lab[i * 3 + 2] - lab[j * 3 + 2])

  const tol = Math.min(60, Math.max(4, tolerance))
  const mask = new Uint8Array(n)
  const queue = new Int32Array(n)
  let head = 0
  let tail = 0
  for (const i of seeds) {
    if (mask[i] === 0 && distBg(i) < tol) {
      mask[i] = 1
      queue[tail++] = i
    }
  }
  while (head < tail) {
    const i = queue[head++]
    const x = i % width
    const y = (i - x) / width
    const neighbours = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1]
    for (const j of neighbours) {
      if (j < 0 || mask[j] !== 0) continue
      const d = distBg(j)
      // Close to the backdrop, or a smooth step from an accepted pixel (lighting falloff)
      if (d < tol || (d < tol * 1.7 && distPair(i, j) < tol * 0.3)) {
        mask[j] = 1
        queue[tail++] = j
      }
    }
  }

  const coverage = tail / n
  if (tail === 0) return { coverage: 0 }

  const alpha = new Float32Array(n)
  for (let i = 0; i < n; i += 1) alpha[i] = mask[i]
  boxBlurInPlace(alpha, width, height, Math.max(1, Math.round(Math.min(width, height) / 240)))

  const clean = colorHex.replace('#', '')
  const value = Number.parseInt(clean, 16)
  const nr = (value >> 16) & 255
  const ng = (value >> 8) & 255
  const nb = value & 255
  for (let i = 0; i < n; i += 1) {
    const a = alpha[i]
    if (a <= 0.002) continue
    const o = i * 4
    if (a >= 0.995) {
      px[o] = nr
      px[o + 1] = ng
      px[o + 2] = nb
    } else {
      // Edge pixels are part backdrop: swap only that share of the old colour for the new one
      px[o] = Math.min(255, Math.max(0, Math.round(px[o] + a * (nr - bgR))))
      px[o + 1] = Math.min(255, Math.max(0, Math.round(px[o + 1] + a * (ng - bgG))))
      px[o + 2] = Math.min(255, Math.max(0, Math.round(px[o + 2] + a * (nb - bgB))))
    }
  }
  ctx.putImageData(image, 0, 0)
  return { coverage }
}

import { tr } from '../locale'
import { formatBatchFilename, sanitizeFilename, sanitizeFilenameBase } from '../filename'
import { createZipBlob, type ZipEntryInput } from '../zip'
import { DOC_PAPER_SIZES } from './vision'
import type { ScannedDocPage } from '../../tools/doc-scanner/types'
import { SITE_HOST } from '../site'

export type DocExportFormat = 'jpg' | 'png' | 'webp'

export interface DocExportOptions {
  includeTimestamp?: boolean
  timestampDate?: Date
}

export interface DocExportOutput {
  blob: Blob
  fileName: string
}

function defaultScanName(): string {
  return tr('scan-dokumen', 'scanned-document')
}

function formatToMime(format: DocExportFormat): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (format === 'png') return 'image/png'
  if (format === 'webp') return 'image/webp'
  return 'image/jpeg'
}

export async function canvasToImageBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/jpeg' | 'image/png' | 'image/webp',
  quality: number = 0.88,
): Promise<Blob> {
  const encode = (type: string, typeQuality: number | undefined) =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error(tr('Halaman gagal disimpan sebagai gambar, mungkin memori browser penuh.', 'The page could not be saved as an image, browser memory may be full.')))
            return
          }
          resolve(blob)
        },
        type,
        typeQuality,
      )
    })
  const blob = await encode(mime, mime === 'image/png' ? undefined : quality)
  // Safari cannot encode WebP and silently returns a (much larger) PNG: use JPEG instead
  if (mime === 'image/webp' && blob.type !== 'image/webp') {
    return encode('image/jpeg', quality)
  }
  return blob
}

/** The extension that matches what the browser actually encoded (WebP may have become JPEG). */
function encodedFormat(blob: Blob, requested: DocExportFormat): DocExportFormat {
  return requested === 'webp' && blob.type !== 'image/webp' ? 'jpg' : requested
}

async function decodeBlobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob)
    let canvas: HTMLCanvasElement | null = null
    try {
      canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error(tr('Memori browser tidak cukup.', 'Not enough browser memory.'))
      }
      ctx.drawImage(bitmap, 0, 0)
      const ready = canvas
      canvas = null
      return ready
    } finally {
      if (canvas) {
        canvas.width = 0
        canvas.height = 0
      }
      bitmap.close()
    }
  }

  const url = URL.createObjectURL(blob)
  let canvas: HTMLCanvasElement | null = null
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error(tr('Halaman scan gagal dibaca.', 'A scanned page could not be read.')))
      el.src = url
    })
    canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error(tr('Memori browser tidak cukup.', 'Not enough browser memory.'))
    }
    ctx.drawImage(img, 0, 0)
    const ready = canvas
    canvas = null
    return ready
  } finally {
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
    URL.revokeObjectURL(url)
  }
}

async function encodePageBlobAsFormat(
  page: ScannedDocPage,
  format: DocExportFormat,
): Promise<Blob> {
  const targetMime = formatToMime(format)
  if (page.renderedBlob.type === targetMime) {
    return page.renderedBlob
  }
  const canvas = await decodeBlobToCanvas(page.renderedBlob)
  try {
    return await canvasToImageBlob(canvas, targetMime, 0.88)
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

export async function exportDocPagesAsPdf(
  pages: readonly ScannedDocPage[],
  baseName: string,
  options?: DocExportOptions,
): Promise<DocExportOutput> {
  if (pages.length === 0) {
    throw new Error(tr('Belum ada halaman untuk diekspor.', 'There are no pages to export yet.'))
  }

  const { PDFDocument } = await import('pdf-lib')
  const pdfDoc = await PDFDocument.create()
  pdfDoc.setCreator(`JunTools (${SITE_HOST})`)
  pdfDoc.setProducer('JunTools Client-Side Document Scanner')
  pdfDoc.setCreationDate(new Date())

  for (const page of pages) {
    let embedBlob = page.renderedBlob
    if (embedBlob.type !== 'image/jpeg' && embedBlob.type !== 'image/png') {
      embedBlob = await encodePageBlobAsFormat(page, 'jpg')
    }

    const bytes = new Uint8Array(await embedBlob.arrayBuffer())
    const embedded =
      embedBlob.type === 'image/png'
        ? await pdfDoc.embedPng(bytes)
        : await pdfDoc.embedJpg(bytes)

    const imgW = embedded.width
    const imgH = embedded.height
    const landscape = imgW > imgH
    const explicitPreset =
      page.paperSize && page.paperSize !== 'auto' && page.paperSize !== 'free'
        ? page.paperSize
        : null
    const matchedSpecId = explicitPreset ?? page.detectedPaperSize ?? null
    let basePageWidth = landscape ? 841.89 : 595.28
    let basePageHeight = (basePageWidth * imgH) / imgW

    if (matchedSpecId) {
      const [pw, ph] = DOC_PAPER_SIZES[matchedSpecId].pdfPortraitPts
      const targetW = landscape ? ph : pw
      const targetH = landscape ? pw : ph
      const targetRatio = targetW / targetH
      const imgRatio = imgW / imgH
      if (Math.abs(targetRatio - imgRatio) / targetRatio <= 0.08) {
        basePageWidth = targetW
        basePageHeight = targetH
      }
    }

    const pdfPage = pdfDoc.addPage([basePageWidth, basePageHeight])
    pdfPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: basePageWidth,
      height: basePageHeight,
    })
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true })
  const safeBuffer = new ArrayBuffer(pdfBytes.byteLength)
  new Uint8Array(safeBuffer).set(pdfBytes)

  return {
    blob: new Blob([safeBuffer], { type: 'application/pdf' }),
    fileName: sanitizeFilename(baseName || defaultScanName(), 'pdf', {
      fallbackBase: defaultScanName(),
      includeTimestamp: options?.includeTimestamp,
      timestampDate: options?.timestampDate,
    }),
  }
}

export async function exportDocPageAsImage(
  page: ScannedDocPage,
  format: DocExportFormat,
  baseName: string,
  pageNumber?: number,
  pageCount: number = pageNumber ?? 1,
  options?: DocExportOptions,
): Promise<DocExportOutput> {
  const blob = await encodePageBlobAsFormat(page, format)
  const extension = encodedFormat(blob, format)
  const fileName =
    pageNumber !== undefined
      ? formatBatchFilename(
          baseName || defaultScanName(),
          pageNumber,
          pageCount,
          extension,
          {
            fallbackBase: defaultScanName(),
            suffixLabel: tr('halaman', 'page'),
            includeTimestamp: options?.includeTimestamp,
            timestampDate: options?.timestampDate,
          },
        )
      : sanitizeFilename(baseName || defaultScanName(), extension, {
          fallbackBase: defaultScanName(),
          includeTimestamp: options?.includeTimestamp,
          timestampDate: options?.timestampDate,
        })

  return {
    blob,
    fileName,
  }
}

export async function exportDocPagesAsZip(
  pages: readonly ScannedDocPage[],
  format: DocExportFormat,
  baseName: string,
  options?: DocExportOptions,
): Promise<DocExportOutput> {
  if (pages.length === 0) {
    throw new Error(tr('Belum ada halaman untuk diekspor.', 'There are no pages to export yet.'))
  }

  const safeBase = sanitizeFilenameBase(baseName || defaultScanName(), {
    fallbackBase: defaultScanName(),
  })
  const entries: ZipEntryInput[] = []
  for (let i = 0; i < pages.length; i += 1) {
    const imgBlob = await encodePageBlobAsFormat(pages[i], format)
    const raw = new Uint8Array(await imgBlob.arrayBuffer())
    entries.push({
      name: formatBatchFilename(safeBase, i + 1, pages.length, encodedFormat(imgBlob, format), {
        fallbackBase: defaultScanName(),
        suffixLabel: tr('halaman', 'page'),
        includeTimestamp: options?.includeTimestamp,
        timestampDate: options?.timestampDate,
      }),
      data: raw,
    })
  }

  const zipBlob = await createZipBlob(entries, format === 'png' ? 6 : 0)
  return {
    blob: zipBlob,
    fileName: sanitizeFilename(baseName || defaultScanName(), 'zip', {
      fallbackBase: defaultScanName(),
      includeTimestamp: options?.includeTimestamp,
      timestampDate: options?.timestampDate,
    }),
  }
}

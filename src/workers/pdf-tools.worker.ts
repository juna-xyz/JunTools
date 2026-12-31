import { MAX_PAGE_RANGE_SELECTION } from '../core/limits'
import { getActiveLocale, setWorkerLocale, tr } from '../core/locale'
import { copyPagesOnly, isolatePages, LayerCollector, turnPages } from '../core/pdf-copy-pages'
import type {
  MergePdfInputItem,
  PdfToolsWorkerRequest,
  PdfToolsWorkerResponse,
  SplitPageOutput,
} from './pdf-tools.types'
import { SITE_HOST } from '../core/site'

interface WorkerGlobal {
  postMessage(message: PdfToolsWorkerResponse, transfer?: Transferable[]): void
  onmessage: ((event: MessageEvent<PdfToolsWorkerRequest>) => void) | null
}

const workerScope = self as unknown as WorkerGlobal

const BROKEN = () =>
  tr('File PDF ini rusak atau tidak bisa dibaca.', 'This PDF is damaged or cannot be read.')

const cancelledJobIds = new Set<string>()

function isCancelled(jobId: string): boolean {
  return cancelledJobIds.has(jobId)
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

class PageRangeError extends Error {}

function formatPdfError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    if (/encrypt|password/i.test(err.message)) {
      return tr(
        'PDF ini dikunci (kata sandi atau izin pemiliknya), jadi halamannya tidak bisa disalin. Minta versi tanpa kunci.',
        'This PDF is locked (by a password or its owner’s permissions), so its pages cannot be copied. Ask for an unlocked copy.',
      )
    }
    if (err instanceof PageRangeError) return err.message
  }
  return fallback
}

async function handleInspect(jobId: string, file: File): Promise<void> {
  const { PDFDocument } = await import('pdf-lib')
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }
  const raw = await file.arrayBuffer()
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }
  const doc = await PDFDocument.load(raw)
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }
  const pageCount = doc.getPageCount()
  if (pageCount <= 0) {
    throw new Error('no pages')
  }
  workerScope.postMessage({
    type: 'inspect-result',
    jobId,
    pageCount,
  })
}

async function handleMerge(jobId: string, items: MergePdfInputItem[]): Promise<void> {
  const total = items.length
  if (total === 0) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: tr('Tambahkan minimal satu dokumen PDF.', 'Add at least one PDF document.'),
    })
    return
  }

  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: 0,
    total,
    label: tr('Menyiapkan mesin PDF lokal…', 'Preparing the local PDF engine…'),
  })

  const { PDFDocument } = await import('pdf-lib')
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const merged = await PDFDocument.create()
  merged.setCreator(`JunTools (${SITE_HOST})`)
  merged.setProducer('JunTools Client-Side PDF Engine')
  merged.setCreationDate(new Date())

  let totalPages = 0
  const layers = new LayerCollector()

  for (let i = 0; i < total; i += 1) {
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    const item = items[i]
    workerScope.postMessage({
      type: 'progress',
      jobId,
      current: i + 1,
      total,
      label: tr(
        `Menggabungkan ${i + 1} dari ${total}: ${item.fileName}`,
        `Merging ${i + 1} of ${total}: ${item.fileName}`,
      ),
    })

    const raw = await item.file.arrayBuffer()
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    const source = await PDFDocument.load(raw)
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    await isolatePages(source)
    copyPagesOnly(source, merged, source.getPageIndices(), layers)
    totalPages += source.getPageCount()
  }

  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: total,
    total,
    label: tr(`Menyusun dokumen akhir (${totalPages} halaman)…`, `Building the final document (${totalPages} pages)…`),
  })

  layers.apply(merged)
  const saved = await merged.save({ useObjectStreams: true })
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const buffer = toArrayBuffer(saved)

  workerScope.postMessage(
    {
      type: 'merge-complete',
      jobId,
      pdfBytes: buffer,
      pageCount: totalPages,
    },
    [buffer],
  )
}

async function handleSplitRange(jobId: string, file: File, pages: number[], turns: number[] = []): Promise<void> {
  if (pages.length === 0) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: tr('Rentang halaman tidak valid atau kosong.', 'The page range is empty or invalid.'),
    })
    return
  }
  if (pages.length > MAX_PAGE_RANGE_SELECTION) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: tr(
        `Maksimal ${MAX_PAGE_RANGE_SELECTION.toLocaleString(getActiveLocale())} halaman per operasi.`,
        `At most ${MAX_PAGE_RANGE_SELECTION.toLocaleString(getActiveLocale())} pages at a time.`,
      ),
    })
    return
  }

  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: 0,
    total: pages.length,
    label: tr('Membaca dokumen PDF…', 'Reading the PDF…'),
  })

  const { PDFDocument } = await import('pdf-lib')
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const raw = await file.arrayBuffer()
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const source = await PDFDocument.load(raw)
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const sourceCount = source.getPageCount()

  const zeroBasedIndices: number[] = []
  for (const pageNum of pages) {
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > sourceCount) {
      throw new PageRangeError(
        tr(
          `Halaman ${pageNum} di luar batas dokumen (1–${sourceCount}).`,
          `Page ${pageNum} is outside the document (1–${sourceCount}).`,
        ),
      )
    }
    zeroBasedIndices.push(pageNum - 1)
  }

  const output = await PDFDocument.create()
  output.setCreator(`JunTools (${SITE_HOST})`)
  output.setProducer('JunTools Client-Side PDF Engine')
  output.setCreationDate(new Date())

  await isolatePages(source)
  const layers = new LayerCollector()
  copyPagesOnly(source, output, zeroBasedIndices, layers)
  turnPages(output, turns)
  layers.apply(output)

  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const saved = await output.save({ useObjectStreams: true })
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const buffer = toArrayBuffer(saved)

  workerScope.postMessage(
    {
      type: 'split-range-complete',
      jobId,
      pdfBytes: buffer,
      pageCount: zeroBasedIndices.length,
    },
    [buffer],
  )
}

async function handleSplitAll(jobId: string, file: File): Promise<void> {
  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: 0,
    total: 1,
    label: tr('Membaca dokumen PDF…', 'Reading the PDF…'),
  })

  const { PDFDocument } = await import('pdf-lib')
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const raw = await file.arrayBuffer()
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const source = await PDFDocument.load(raw)
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const totalPages = source.getPageCount()
  if (totalPages <= 0) {
    throw new Error('no pages')
  }
  await isolatePages(source)

  const outputs: SplitPageOutput[] = []
  const transfers: Transferable[] = []

  for (let idx = 0; idx < totalPages; idx += 1) {
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    const pageNum = idx + 1
    workerScope.postMessage({
      type: 'progress',
      jobId,
      current: pageNum,
      total: totalPages,
      label: tr(`Memisahkan halaman ${pageNum} dari ${totalPages}…`, `Splitting page ${pageNum} of ${totalPages}…`),
    })

    const singleDoc = await PDFDocument.create()
    singleDoc.setCreator(`JunTools (${SITE_HOST})`)
    singleDoc.setProducer('JunTools Client-Side PDF Engine')
    singleDoc.setCreationDate(new Date())

    const layers = new LayerCollector()
    copyPagesOnly(source, singleDoc, [idx], layers)
    layers.apply(singleDoc)

    const saved = await singleDoc.save({ useObjectStreams: true })
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }
    const buffer = toArrayBuffer(saved)
    transfers.push(buffer)

    outputs.push({ pageNumber: pageNum, bytes: buffer })
  }

  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  workerScope.postMessage(
    {
      type: 'split-all-complete',
      jobId,
      pages: outputs,
    },
    transfers,
  )
}

workerScope.onmessage = (event: MessageEvent<PdfToolsWorkerRequest>) => {
  const msg = event.data

  if (msg.type === 'cancel') {
    cancelledJobIds.add(msg.jobId)
    return
  }

  cancelledJobIds.delete(msg.jobId)
  setWorkerLocale(msg.locale)

  const run = async () => {
    if (msg.type === 'inspect') {
      await handleInspect(msg.jobId, msg.file)
    } else if (msg.type === 'merge') {
      await handleMerge(msg.jobId, msg.items)
    } else if (msg.type === 'split-range') {
      await handleSplitRange(msg.jobId, msg.file, msg.pages, msg.turns)
    } else if (msg.type === 'split-all') {
      await handleSplitAll(msg.jobId, msg.file)
    }
  }

  run()
    .catch((err: unknown) => {
      if (isCancelled(msg.jobId)) {
        workerScope.postMessage({ type: 'cancelled', jobId: msg.jobId })
        return
      }
      workerScope.postMessage({
        type: 'error',
        jobId: msg.jobId,
        message: formatPdfError(err, BROKEN()),
      })
    })
    .finally(() => {
      cancelledJobIds.delete(msg.jobId)
    })
}

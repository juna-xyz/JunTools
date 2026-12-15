import { sanitizeFileStem } from '../core/download'
import { MAX_PAGE_RANGE_SELECTION } from '../core/limits'
import type {
  MergePdfInputItem,
  PdfToolsWorkerRequest,
  PdfToolsWorkerResponse,
  SplitPageOutput,
} from './pdf-tools.types'

interface WorkerGlobal {
  postMessage(message: PdfToolsWorkerResponse, transfer?: Transferable[]): void
  onmessage: ((event: MessageEvent<PdfToolsWorkerRequest>) => void) | null
}

const workerScope = self as unknown as WorkerGlobal

const cancelledJobIds = new Set<string>()

function isCancelled(jobId: string): boolean {
  return cancelledJobIds.has(jobId)
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

function formatPdfError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    if (/encrypt|password/i.test(err.message)) {
      return 'File PDF diproteksi kata sandi (terenkripsi) sehingga tidak dapat dibuka secara lokal.'
    }
    if (err.message) return err.message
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
    throw new Error('Dokumen PDF tidak memiliki halaman.')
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
      message: 'Tambahkan minimal satu dokumen PDF untuk digabungkan.',
    })
    return
  }

  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: 0,
    total,
    label: 'Menyiapkan mesin PDF lokal…',
  })

  const { PDFDocument } = await import('pdf-lib')
  if (isCancelled(jobId)) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const merged = await PDFDocument.create()
  merged.setCreator('JunTools (tools.junspace.dev)')
  merged.setProducer('JunTools Client-Side PDF Engine')
  merged.setCreationDate(new Date())

  let totalPages = 0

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
      label: `Menggabungkan ${i + 1} dari ${total}: ${item.fileName}`,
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

    const indices = source.getPageIndices()
    const copiedPages = await merged.copyPages(source, indices)
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }

    for (const page of copiedPages) {
      merged.addPage(page)
      totalPages += 1
    }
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
    label: `Menyusun dokumen akhir (${totalPages} halaman)…`,
  })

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

async function handleSplitRange(jobId: string, file: File, pages: number[]): Promise<void> {
  if (pages.length === 0) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: 'Rentang halaman tidak valid atau kosong.',
    })
    return
  }
  if (pages.length > MAX_PAGE_RANGE_SELECTION) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: `Maksimal ${MAX_PAGE_RANGE_SELECTION.toLocaleString('id-ID')} halaman per operasi.`,
    })
    return
  }

  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: 0,
    total: pages.length,
    label: 'Membaca dokumen PDF…',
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
      throw new Error(`Halaman ${pageNum} di luar batas dokumen (1–${sourceCount}).`)
    }
    zeroBasedIndices.push(pageNum - 1)
  }

  const output = await PDFDocument.create()
  output.setCreator('JunTools (tools.junspace.dev)')
  output.setProducer('JunTools Client-Side PDF Engine')
  output.setCreationDate(new Date())

  const copied = await output.copyPages(source, zeroBasedIndices)
  for (let i = 0; i < copied.length; i += 1) {
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }
    output.addPage(copied[i])
    workerScope.postMessage({
      type: 'progress',
      jobId,
      current: i + 1,
      total: copied.length,
      label: `Mengekstrak halaman ${i + 1} dari ${copied.length}…`,
    })
  }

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
      pageCount: copied.length,
    },
    [buffer],
  )
}

async function handleSplitAll(jobId: string, file: File, baseName: string): Promise<void> {
  workerScope.postMessage({
    type: 'progress',
    jobId,
    current: 0,
    total: 1,
    label: 'Membaca dokumen PDF…',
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
    throw new Error('Dokumen PDF tidak memiliki halaman untuk dipisahkan.')
  }
  const padWidth = Math.max(2, String(totalPages).length)
  const cleanStem = sanitizeFileStem(baseName.replace(/\.pdf$/i, ''), 'document')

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
      label: `Memisahkan halaman ${pageNum} dari ${totalPages}…`,
    })

    const singleDoc = await PDFDocument.create()
    singleDoc.setCreator('JunTools (tools.junspace.dev)')
    singleDoc.setProducer('JunTools Client-Side PDF Engine')
    singleDoc.setCreationDate(new Date())

    const [copiedPage] = await singleDoc.copyPages(source, [idx])
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }
    singleDoc.addPage(copiedPage)

    const saved = await singleDoc.save({ useObjectStreams: true })
    if (isCancelled(jobId)) {
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }
    const buffer = toArrayBuffer(saved)
    transfers.push(buffer)

    const padded = String(pageNum).padStart(padWidth, '0')
    outputs.push({
      fileName: `${cleanStem}-halaman-${padded}.pdf`,
      pageNumber: pageNum,
      bytes: buffer,
    })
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

  const run = async () => {
    if (msg.type === 'inspect') {
      await handleInspect(msg.jobId, msg.file)
    } else if (msg.type === 'merge') {
      await handleMerge(msg.jobId, msg.items)
    } else if (msg.type === 'split-range') {
      await handleSplitRange(msg.jobId, msg.file, msg.pages)
    } else if (msg.type === 'split-all') {
      await handleSplitAll(msg.jobId, msg.file, msg.baseName)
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
        message: formatPdfError(err, 'Gagal memproses file PDF.'),
      })
    })
    .finally(() => {
      cancelledJobIds.delete(msg.jobId)
    })
}

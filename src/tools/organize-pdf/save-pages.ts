import { getActiveLocale, tr } from '../../core/locale'
import type { ArrangedPage } from '../../core/page-arrangement'
import type { PdfToolsWorkerRequest, PdfToolsWorkerResponse } from '../../workers/pdf-tools.types'

/** Writes a new PDF with these pages in this order. Aborting stops the worker right away. */
export function savePages(file: File, pages: readonly ArrangedPage[], signal: AbortSignal): Promise<Blob> {
  const worker = new Worker(new URL('../../workers/pdf-tools.worker.ts', import.meta.url), { type: 'module' })
  return new Promise<Blob>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    worker.addEventListener('error', () =>
      reject(
        new Error(
          tr(
            'PDF tidak bisa diproses. Muat ulang halaman lalu coba lagi.',
            'The PDF could not be processed. Reload the page and try again.',
          ),
        ),
      ),
    )
    worker.addEventListener('message', ({ data }: MessageEvent<PdfToolsWorkerResponse>) => {
      if (data.type === 'split-range-complete') resolve(new Blob([data.pdfBytes], { type: 'application/pdf' }))
      else if (data.type === 'error') reject(new Error(data.message))
    })
    const request: PdfToolsWorkerRequest = {
      type: 'split-range',
      jobId: 'organize',
      locale: getActiveLocale(),
      file,
      pages: pages.map((page) => page.id),
      turns: pages.map((page) => page.turn),
    }
    worker.postMessage(request)
  }).finally(() => worker.terminate())
}

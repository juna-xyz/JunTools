import { deduplicateZipPath } from '../core/zip'
import type {
  ZipCompressionPreset,
  ZipSkippedFileReport,
  ZipWorkerInputItem,
  ZipWorkerRequest,
  ZipWorkerResponse,
} from './zip-archive.types'

interface WorkerGlobal {
  postMessage(message: ZipWorkerResponse, transfer?: Transferable[]): void
  onmessage: ((event: MessageEvent<ZipWorkerRequest>) => void) | null
}

const workerScope = self as unknown as WorkerGlobal

let cancelledJobId: string | null = null

/** Chunk size (2 MiB) for streaming large files into fflate without exhausting mobile RAM. */
const STREAM_CHUNK_BYTES = 2 * 1024 * 1024

/**
 * Formats that are already heavily compressed at the codec/container level.
 * In `smart` mode, storing them at level 0 avoids wasted CPU cycles and prevents ZIP bloat.
 */
const PRECOMPRESSED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'heic',
  'heif',
  'avif',
  'gif',
  'mp4',
  'mov',
  'm4v',
  'webm',
  'mkv',
  'avi',
  'mp3',
  'aac',
  'm4a',
  'ogg',
  'opus',
  'flac',
  'zip',
  '7z',
  'rar',
  'gz',
  'bz2',
  'xz',
  'zst',
  'br',
  'woff',
  'woff2',
])

function extractExtension(path: string): string {
  const base = path.split('/').pop() ?? ''
  const dotIdx = base.lastIndexOf('.')
  if (dotIdx <= 0 || dotIdx === base.length - 1) return ''
  return base.slice(dotIdx + 1).toLowerCase()
}

function resolveCompressionLevel(
  preset: ZipCompressionPreset,
  entryPath: string,
): 0 | 1 | 6 | 9 {
  if (preset === 'fast') return 1
  if (preset === 'max') return 9
  const ext = extractExtension(entryPath)
  return PRECOMPRESSED_EXTENSIONS.has(ext) ? 0 : 6
}

function concatChunks(chunks: readonly Uint8Array[], totalLength: number): ArrayBuffer {
  const merged = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged.buffer
}

function formatReadError(err: unknown): string {
  if (err instanceof Error && err.message) {
    return `File tidak dapat dibaca (${err.message}).`
  }
  return 'File tidak dapat dibaca atau sudah dipindahkan dari perangkat.'
}

async function handleCompress(
  jobId: string,
  items: ZipWorkerInputItem[],
  preset: ZipCompressionPreset,
): Promise<void> {
  const totalFiles = items.length
  if (totalFiles === 0) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: 'Tambahkan minimal satu file untuk dikompresi ke ZIP.',
    })
    return
  }

  // Dynamically import fflate streaming classes inside our dedicated Worker so UI stays 60fps
  // and fflate never spawns nested blob Workers (100% Safari/WebKit & strict CSP compatible).
  const { Zip, ZipDeflate, ZipPassThrough } = await import('fflate')

  if (cancelledJobId === jobId) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const totalInputBytes = items.reduce((sum, item) => sum + Math.max(0, item.file.size), 0)
  const outputChunks: Uint8Array[] = []
  let outputTotalBytes = 0
  let zipStreamError: Error | null = null
  let resolveFinished: (() => void) | null = null
  let rejectFinished: ((err: Error) => void) | null = null

  const finishedPromise = new Promise<void>((resolve, reject) => {
    resolveFinished = resolve
    rejectFinished = reject
  })

  const archive = new Zip((err, chunk, final) => {
    if (err) {
      zipStreamError = err
      rejectFinished?.(err)
      return
    }
    if (chunk && chunk.byteLength > 0) {
      outputChunks.push(chunk)
      outputTotalBytes += chunk.byteLength
    }
    if (final) {
      resolveFinished?.()
    }
  })

  const usedPaths = new Set<string>()
  const entryNames: string[] = []
  const skippedFiles: ZipSkippedFileReport[] = []
  let includedCount = 0
  let includedOriginalBytes = 0
  let processedBytes = 0

  const emitProgress = (
    stage: 'reading' | 'compressing' | 'finalizing',
    current: number,
    fileName: string,
  ) => {
    const byteRatio =
      totalInputBytes > 0 ? processedBytes / totalInputBytes : current / Math.max(1, totalFiles)
    const percent =
      stage === 'finalizing'
        ? 99
        : Math.min(98, Math.max(1, Math.round(byteRatio * 96)))
    workerScope.postMessage({
      type: 'progress',
      jobId,
      stage,
      current,
      total: totalFiles,
      percent,
      fileName,
    })
  }

  for (let i = 0; i < totalFiles; i += 1) {
    if (cancelledJobId === jobId) {
      archive.terminate()
      workerScope.postMessage({ type: 'cancelled', jobId })
      return
    }
    if (zipStreamError) {
      throw zipStreamError
    }

    const item = items[i]
    const safePath = deduplicateZipPath(item.relativePath || item.file.name, usedPaths, true)

    emitProgress('reading', i + 1, safePath)

    // Probe readability BEFORE adding the entry to the ZIP stream so unreadable files
    // are cleanly skipped without ever corrupting the archive.
    let firstChunkBytes: Uint8Array
    const fileSize = Math.max(0, item.file.size)
    const firstChunkEnd = Math.min(fileSize, STREAM_CHUNK_BYTES)

    try {
      if (fileSize === 0) {
        firstChunkBytes = new Uint8Array(0)
      } else {
        const buf = await item.file.slice(0, firstChunkEnd).arrayBuffer()
        firstChunkBytes = new Uint8Array(buf)
      }
    } catch (err) {
      skippedFiles.push({
        fileName: safePath,
        reason: formatReadError(err),
      })
      continue
    }

    const level = resolveCompressionLevel(preset, safePath)
    const entryStream =
      level === 0 || fileSize === 0
        ? new ZipPassThrough(safePath)
        : new ZipDeflate(safePath, { level })

    if (typeof item.file.lastModified === 'number' && Number.isFinite(item.file.lastModified)) {
      entryStream.mtime = new Date(item.file.lastModified)
    }

    emitProgress('compressing', i + 1, safePath)
    archive.add(entryStream)

    if (firstChunkEnd >= fileSize) {
      entryStream.push(firstChunkBytes, true)
      processedBytes += firstChunkBytes.byteLength
    } else {
      entryStream.push(firstChunkBytes, false)
      processedBytes += firstChunkBytes.byteLength
      let offset = firstChunkEnd
      while (offset < fileSize) {
        if (cancelledJobId === jobId) {
          archive.terminate()
          workerScope.postMessage({ type: 'cancelled', jobId })
          return
        }
        const nextEnd = Math.min(fileSize, offset + STREAM_CHUNK_BYTES)
        const buf = await item.file.slice(offset, nextEnd).arrayBuffer()
        const chunk = new Uint8Array(buf)
        const isLast = nextEnd >= fileSize
        entryStream.push(chunk, isLast)
        processedBytes += chunk.byteLength
        offset = nextEnd
        if (!isLast) {
          emitProgress('compressing', i + 1, safePath)
        }
      }
    }

    includedCount += 1
    includedOriginalBytes += fileSize
    entryNames.push(safePath)
  }

  if (cancelledJobId === jobId) {
    archive.terminate()
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  if (includedCount === 0) {
    archive.terminate()
    workerScope.postMessage({
      type: 'error',
      jobId,
      message:
        'Tidak ada file yang berhasil dibaca untuk dimasukkan ke arsip ZIP. Periksa izin file lalu coba lagi.',
    })
    return
  }

  emitProgress('finalizing', totalFiles, 'Menyusun direktori arsip ZIP…')
  archive.end()
  await finishedPromise

  if (cancelledJobId === jobId) {
    workerScope.postMessage({ type: 'cancelled', jobId })
    return
  }

  const zipBuffer = concatChunks(outputChunks, outputTotalBytes)

  workerScope.postMessage(
    {
      type: 'complete',
      jobId,
      zipBuffer,
      includedCount,
      originalBytes: includedOriginalBytes,
      zipBytes: zipBuffer.byteLength,
      skippedFiles,
      entryNames,
    },
    [zipBuffer],
  )
}

workerScope.onmessage = (event: MessageEvent<ZipWorkerRequest>) => {
  const message = event.data

  if (message.type === 'cancel') {
    cancelledJobId = message.jobId
    return
  }

  if (message.type === 'compress') {
    cancelledJobId = null
    void handleCompress(message.jobId, message.items, message.preset).catch((err: unknown) => {
      const text =
        err instanceof Error && err.message
          ? err.message
          : 'Terjadi kesalahan saat membuat arsip ZIP.'
      workerScope.postMessage({
        type: 'error',
        jobId: message.jobId,
        message: text,
      })
    })
  }
}

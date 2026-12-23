import { setWorkerLocale, tr } from '../core/locale'
import {
  clampZipTime,
  deduplicateZipPath,
  reserveZipFolderPath,
  sanitizeZipRelativePath,
} from '../core/zip'
import {
  ZIP_MAX_ENTRIES,
  ZIP_MAX_TOTAL_BYTES,
  type ZipCompressionPreset,
  type ZipWorkerInputItem,
  type ZipWorkerRequest,
  type ZipWorkerResponse,
} from './zip-archive.types'

interface WorkerGlobal {
  postMessage(message: ZipWorkerResponse): void
  onmessage: ((event: MessageEvent<ZipWorkerRequest>) => void) | null
}

const workerScope = self as unknown as WorkerGlobal

const cancelledJobIds = new Set<string>()
let activeJobId: string | null = null

/** Chunk size (2 MiB) for streaming large files into fflate without exhausting mobile RAM. */
const STREAM_CHUNK_BYTES = 2 * 1024 * 1024
/** Finished output moves into a Blob in parts this big, so the archive is never held twice. */
const OUTPUT_PART_BYTES = 32 * 1024 * 1024
/** A message per file would bury the page under thousands of updates. */
const PROGRESS_INTERVAL_MS = 80
const DOS_DIRECTORY_ATTRIBUTE = 0x10

/** An error whose message is already written for the user. */
class ZipJobError extends Error {}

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
  if (preset === 'max') return 9
  if (PRECOMPRESSED_EXTENSIONS.has(extractExtension(entryPath))) return 0
  return preset === 'fast' ? 1 : 6
}

async function readChunk(file: File, start: number, end: number): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.slice(start, end).arrayBuffer())
  // Firefox returns what is left of a file that shrank after it was picked, without an error
  if (bytes.byteLength !== end - start) {
    throw new Error('File changed after it was picked')
  }
  return bytes
}

async function handleCompress(
  jobId: string,
  items: ZipWorkerInputItem[],
  preset: ZipCompressionPreset,
): Promise<void> {
  const isCancelled = () => cancelledJobIds.has(jobId) || activeJobId !== jobId
  const throwIfCancelled = () => {
    if (isCancelled()) {
      throw new DOMException('Cancelled', 'AbortError')
    }
  }

  const totalFiles = items.filter((item) => item.file !== null).length
  const totalInputBytes = items.reduce((sum, item) => sum + item.size, 0)
  if (items.length === 0) {
    throw new ZipJobError(
      tr(
        'Tambahkan minimal satu file untuk dikompresi ke ZIP.',
        'Add at least one file to compress into a ZIP.',
      ),
    )
  }
  if (items.length > ZIP_MAX_ENTRIES || totalInputBytes > ZIP_MAX_TOTAL_BYTES) {
    throw new ZipJobError(
      tr(
        `Batas arsip ZIP terlampaui (maks. ${ZIP_MAX_ENTRIES.toLocaleString('id')} file & ±4 GB total). Bagi file ke beberapa arsip ZIP terpisah.`,
        `This is more than one ZIP can hold (max ${ZIP_MAX_ENTRIES.toLocaleString('en')} files and about 4 GB in total). Split the files into several archives.`,
      ),
    )
  }

  // Dynamically import fflate streaming classes inside our dedicated Worker so UI stays 60fps
  // and fflate never spawns nested blob Workers (100% Safari/WebKit & strict CSP compatible).
  const { Zip, ZipDeflate } = await import('fflate')

  const outputParts: Blob[] = []
  let pendingChunks: Uint8Array[] = []
  let pendingBytes = 0
  let isFinished = false
  let streamError: Error | null = null

  const archive = new Zip((err, chunk, final) => {
    if (err) {
      streamError = err
      return
    }
    pendingChunks.push(chunk)
    pendingBytes += chunk.byteLength
    if (final || pendingBytes >= OUTPUT_PART_BYTES) {
      outputParts.push(new Blob(pendingChunks as Uint8Array<ArrayBuffer>[]))
      pendingChunks = []
      pendingBytes = 0
    }
    isFinished = final
  })
  const throwIfStreamFailed = () => {
    if (streamError) throw streamError
  }

  const addEntry = (path: string, level: 0 | 1 | 6 | 9, modifiedAt: number, attrs?: number) => {
    // Level 0 rather than fflate's stored entries: a streamed ZIP writes each size after the data,
    // and Java-based apps (many Android file managers) only accept that on DEFLATE entries
    const entry = new ZipDeflate(path, { level })
    entry.mtime = clampZipTime(modifiedAt)
    entry.attrs = attrs
    archive.add(entry)
    throwIfStreamFailed()
    return entry
  }

  const usedPaths = new Set<string>()
  const folderPaths = new Set<string>()
  const skippedFiles: string[] = []
  let startedFiles = 0
  let includedCount = 0
  let includedOriginalBytes = 0
  let processedBytes = 0
  let lastProgressAt = 0

  const emitProgress = (stage: 'compressing' | 'finalizing', fileName: string) => {
    const now = performance.now()
    if (stage !== 'finalizing' && now - lastProgressAt < PROGRESS_INTERVAL_MS) {
      return
    }
    lastProgressAt = now
    const ratio =
      totalInputBytes > 0 ? processedBytes / totalInputBytes : startedFiles / Math.max(1, totalFiles)
    workerScope.postMessage({
      type: 'progress',
      jobId,
      stage,
      current: startedFiles,
      total: totalFiles,
      percent: stage === 'finalizing' ? 99 : Math.min(98, Math.max(1, Math.round(ratio * 96))),
      fileName,
    })
  }

  for (const item of items) {
    throwIfCancelled()

    if (item.file === null) {
      const folderPath = reserveZipFolderPath(item.relativePath, usedPaths)
      if (folderPath && !folderPaths.has(folderPath)) {
        folderPaths.add(folderPath)
        addEntry(folderPath, 6, Date.now(), DOS_DIRECTORY_ATTRIBUTE).push(new Uint8Array(0), true)
      }
      continue
    }

    const label = sanitizeZipRelativePath(item.relativePath)
    startedFiles += 1
    emitProgress('compressing', label)

    // Read the start BEFORE adding the entry to the ZIP stream so unreadable files are cleanly
    // skipped without ever corrupting the archive or using up a name.
    let chunk: Uint8Array
    try {
      chunk = await readChunk(item.file, 0, Math.min(item.size, STREAM_CHUNK_BYTES))
    } catch {
      skippedFiles.push(label)
      processedBytes += item.size
      continue
    }
    throwIfCancelled()

    const path = deduplicateZipPath(item.relativePath, usedPaths)
    const entry = addEntry(path, resolveCompressionLevel(preset, path), item.file.lastModified)
    let offset = chunk.byteLength
    entry.push(chunk, offset >= item.size)
    processedBytes += chunk.byteLength

    while (offset < item.size) {
      emitProgress('compressing', label)
      try {
        chunk = await readChunk(item.file, offset, Math.min(item.size, offset + STREAM_CHUNK_BYTES))
      } catch {
        // Half of the file is in the stream already, so it can no longer be left out
        throwIfCancelled()
        throw new ZipJobError(
          tr(
            `"${label}" berubah atau terputus saat dibaca. Hapus dari antrean atau tambahkan ulang, lalu coba lagi.`,
            `"${label}" changed or became unavailable while it was being read. Remove it or add it again, then retry.`,
          ),
        )
      }
      throwIfCancelled()
      offset += chunk.byteLength
      entry.push(chunk, offset >= item.size)
      processedBytes += chunk.byteLength
    }

    includedCount += 1
    includedOriginalBytes += item.size
  }

  if (includedCount + folderPaths.size === 0) {
    throw new ZipJobError(
      tr(
        'Tidak ada file yang bisa dibaca untuk dimasukkan ke arsip ZIP. File mungkin sudah dipindah, dihapus, atau berubah. Tambahkan ulang lalu coba lagi.',
        'None of the files could be read into the ZIP. They may have been moved, deleted or changed. Add them again and retry.',
      ),
    )
  }

  emitProgress('finalizing', '')
  archive.end()
  throwIfStreamFailed()
  if (!isFinished) {
    throw new Error('ZIP stream ended early')
  }

  workerScope.postMessage({
    type: 'complete',
    jobId,
    zipBlob: new Blob(outputParts, { type: 'application/zip' }),
    includedCount,
    folderCount: folderPaths.size,
    originalBytes: includedOriginalBytes,
    skippedFiles,
  })
}

workerScope.onmessage = (event: MessageEvent<ZipWorkerRequest>) => {
  const message = event.data

  if (message.type === 'cancel') {
    cancelledJobIds.add(message.jobId)
    if (activeJobId === message.jobId) {
      activeJobId = null
    }
    return
  }

  if (message.type === 'compress') {
    activeJobId = message.jobId
    cancelledJobIds.delete(message.jobId)
    setWorkerLocale(message.locale)
    void handleCompress(message.jobId, message.items, message.preset)
      .catch((err: unknown) => {
        if (cancelledJobIds.has(message.jobId)) {
          workerScope.postMessage({ type: 'cancelled', jobId: message.jobId })
          return
        }
        workerScope.postMessage({
          type: 'error',
          jobId: message.jobId,
          message:
            err instanceof ZipJobError
              ? err.message
              : tr(
                  'Gagal membuat arsip ZIP. Kemungkinan memori browser tidak cukup, coba bagi menjadi beberapa arsip yang lebih kecil.',
                  'The ZIP could not be created. The browser may have run out of memory, so try several smaller archives.',
                ),
        })
      })
      .finally(() => {
        cancelledJobIds.delete(message.jobId)
      })
  }
}
